import type { Env } from '../types';
import { buildSystemPrompt } from './prompt';
import { runTool, toolListForPrompt, type ProposedOp, type ToolContext } from './tools';
import { LIST_TOOLS, MONEY_TOOLS, renderListBlock, renderMoneyBlock } from './render';

const AR_DAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];

export interface AssistantProposal {
  actionId: string;
  tool: string;
  summaryAr: string;
  opCount: number;
}

export interface AssistantReply {
  reply: string;
  proposals: AssistantProposal[];
  model: string;
  steps: number;
}

/**
 * Arabic write intent. A proposal is only allowed when the teacher actually asked
 * to record or change something; a question ("مين عنده حصص بكرة") must never turn
 * into a proposal card.
 */
const WRITE_VERB =
  /(?:^|\s)[وف]?(?:ال|لل)?(?:[أتاين]?سجل|تسجيل|ضيف|[أت]?ضف|احجز|[أا]?حجز|عدل|عدّل|تعديل|[أا]?لغي|إلغاء|الغاء|احذف|[أا]?مسح|حذف|تأكيد|[أا]?كد|غيّر|غير)(?=\s|$|[.,!؟?:؛])/;

function normalizeArabic(text: string): string {
  return String(text || '').replace(/[\u064B-\u0652]/g, '').trim();
}

function hasWriteIntent(text: string): boolean {
  return WRITE_VERB.test(normalizeArabic(text));
}

interface ModelOutput {
  text: string;
  toolCall: { tool: string; args: any } | null;
}

function cairoToday(): { iso: string; weekdayAr: string } {
  const fmt = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit', weekday: 'short' });
  const parts = fmt.formatToParts(new Date());
  const get = (t: string) => parts.find((p) => p.type === t)?.value || '';
  const iso = `${get('year')}-${get('month')}-${get('day')}`;
  const wd = new Date(`${iso}T12:00:00Z`).getUTCDay();
  return { iso, weekdayAr: AR_DAYS[wd] };
}

/**
 * Walk the text and pull out every balanced JSON object. The tool calls the model
 * writes carry nested args, so a non-greedy /\{...\}/ match stops at the first
 * inner brace and never parses.
 */
function jsonObjects(text: string): Array<{ value: any; start: number; end: number }> {
  const found: Array<{ value: any; start: number; end: number }> = [];
  for (let i = 0; i < text.length; i += 1) {
    if (text[i] !== '{') continue;
    let depth = 0;
    let inString = false;
    let escaped = false;
    for (let j = i; j < text.length; j += 1) {
      const ch = text[j];
      if (inString) {
        if (escaped) escaped = false;
        else if (ch === '\\') escaped = true;
        else if (ch === '"') inString = false;
        continue;
      }
      if (ch === '"') inString = true;
      else if (ch === '{') depth += 1;
      else if (ch === '}') {
        depth -= 1;
        if (depth === 0) {
          try {
            found.push({ value: JSON.parse(text.slice(i, j + 1)), start: i, end: j + 1 });
          } catch {
            /* not JSON, keep scanning */
          }
          i = j;
          break;
        }
      }
    }
  }
  return found;
}

function extractToolCall(text: string): { tool: string; args: any } | null {
  const objects = jsonObjects(text);
  for (const item of objects.reverse()) {
    const parsed = item.value;
    if (parsed && typeof parsed.tool === 'string') {
      return { tool: parsed.tool, args: parsed.args && typeof parsed.args === 'object' ? parsed.args : {} };
    }
  }
  return null;
}

/** Drop tool-call JSON from the prose so the user never sees the raw call. */
function stripToolJson(text: string): string {
  const calls = jsonObjects(text).filter((o) => o.value && typeof o.value.tool === 'string');
  if (!calls.length) return text.trim();
  let out = '';
  let cursor = 0;
  for (const call of calls) {
    out += text.slice(cursor, call.start);
    cursor = call.end;
  }
  out += text.slice(cursor);
  return out.replace(/\s{2,}/g, ' ').trim();
}

/**
 * Workers AI returns `response` as a string for plain prose, but when the model
 * answers with a tool call it hands back the parsed object instead. Coercing that
 * with String() produced the literal "[object Object]", which hid the call from
 * extractToolCall and became the chat reply the app rendered.
 */
function normalizeModelOutput(res: any): ModelOutput {
  const raw = res?.response;
  if (raw && typeof raw === 'object' && typeof (raw as any).tool === 'string') {
    const args = (raw as any).args;
    return { text: '', toolCall: { tool: raw.tool, args: args && typeof args === 'object' ? args : {} } };
  }
  if (typeof raw === 'string') {
    const text = raw.trim();
    return { text, toolCall: extractToolCall(text) };
  }
  const choice = res?.choices?.[0]?.message;
  if (typeof choice?.content === 'string' && choice.content.trim()) {
    const text = choice.content.trim();
    return { text, toolCall: extractToolCall(text) };
  }
  const fn = Array.isArray(choice?.tool_calls) ? choice.tool_calls[0]?.function : null;
  if (fn && typeof fn.name === 'string') {
    let args: any = {};
    try {
      args = fn.arguments ? JSON.parse(fn.arguments) : {};
    } catch {
      args = {};
    }
    return { text: '', toolCall: { tool: fn.name, args: args && typeof args === 'object' ? args : {} } };
  }
  return { text: '', toolCall: null };
}

async function runModel(env: Env, model: string, messages: Array<{ role: string; content: string }>): Promise<ModelOutput> {
  const res: any = await (env.AI as any).run(model, {
    messages,
    max_tokens: 700,
    temperature: 0.2,
  });
  return normalizeModelOutput(res);
}

export async function runAssistantTurn(
  env: Env,
  teacherId: string,
  history: Array<{ role: 'user' | 'assistant' | 'tool'; content: string }>,
  userText: string,
  teacherProfile: { name: string; subject: string; center: string },
  persistProposal: (tool: string, args: any, summaryAr: string, ops: ProposedOp[]) => Promise<string>,
  currentStudent?: { id: string; name: string; gradeLevel: string } | null
): Promise<AssistantReply> {
  const today = cairoToday();
  const ctx: ToolContext = { env, teacherId, today: today.iso, studentId: currentStudent?.id };
  const model = env.ASSISTANT_MODEL || '@cf/meta/llama-3.3-70b-instruct-fp8-fast';
  const maxSteps = Math.max(1, Math.min(6, Number(env.ASSISTANT_MAX_STEPS || 5)));

  const messages: Array<{ role: string; content: string }> = [
    {
      role: 'system',
      content: buildSystemPrompt({
        teacherName: teacherProfile.name,
        teacherSubject: teacherProfile.subject,
        centerName: teacherProfile.center,
        todayCairo: today.iso,
        weekdayAr: today.weekdayAr,
        toolList: toolListForPrompt(),
        currentStudent: currentStudent || null,
      }),
    },
    ...history.slice(-8).map((m) => ({ role: m.role === 'tool' ? 'assistant' : m.role, content: m.content })),
    { role: 'user', content: userText },
  ];

  const proposals: AssistantProposal[] = [];
  let steps = 0;
  let lastText = '';
  // Lists and money are rendered from the tool result, never from the model's prose.
  const blocks: string[] = [];
  let hadMoney = false;
  let aiFailed = false;
  const collect = (tool: string, data: any) => {
    if (!data) return;
    if (MONEY_TOOLS.has(tool)) {
      const b = renderMoneyBlock(tool, data);
      if (b) {
        blocks.push(b);
        hadMoney = true;
      }
      return;
    }
    if (LIST_TOOLS.has(tool)) {
      const b = renderListBlock(tool, data, userText);
      if (b) blocks.push(b);
    }
  };

  while (steps < maxSteps) {
    steps += 1;
    let output: ModelOutput;
    try {
      output = await runModel(env, model, messages);
    } catch (e) {
      // The model can be unavailable (daily free allocation used up, upstream 5xx).
      // Never surface that as a 500 to the app: answer with what we already have.
      console.error('MODEL_FAILED', String((e as any)?.message ?? e));
      aiFailed = true;
      break;
    }
    lastText = output.text;
    const call = output.toolCall;
    if (!call) break;

    // "سجل حضور" must not come back as a session-recording card.
    if (/حضور|غياب/.test(normalizeArabic(userText)) && call.tool === 'propose_private_session') {
      messages.push({ role: 'assistant', content: output.text || JSON.stringify({ tool: call.tool, args: call.args }) });
      messages.push({
        role: 'user',
        content: 'TOOL_RESULT system {"note":"المعلم طلب تسجيل حضور، مش حصة جديدة. استخدم propose_attendance لو عنده sessionId، وإلا اسأله: حضور أنهي حصة؟"}',
      });
      continue;
    }

    // A question must never turn into a write proposal: send the model back to the
    // read tools instead of creating a card the teacher never asked for.
    if (call.tool.startsWith('propose_') && !hasWriteIntent(userText)) {
      messages.push({
        role: 'assistant',
        content: output.text || JSON.stringify({ tool: call.tool, args: call.args }),
      });
      messages.push({
        role: 'user',
        content: `TOOL_RESULT ${call.tool} {"error":"المعلم بيسأل سؤال ومش طالب تسجيل. ممنوع تقترح تسجيل. استخدم أداة قراءة زي day_schedule أو weekday_schedule وجاوب بالنص."}`,
      });
      continue;
    }

    const outcome = await runTool(ctx, call.tool, call.args);
    collect(call.tool, outcome.data);
    if (outcome.proposal) {
      const actionId = await persistProposal(outcome.proposal.tool, call.args, outcome.proposal.summaryAr, outcome.proposal.ops);
      proposals.push({ actionId, tool: outcome.proposal.tool, summaryAr: outcome.proposal.summaryAr, opCount: outcome.proposal.ops.length });
    }
    messages.push({
      role: 'assistant',
      content: output.text || JSON.stringify({ tool: call.tool, args: call.args }),
    });
    messages.push({
      role: 'user',
      content: `TOOL_RESULT ${call.tool} ${JSON.stringify(outcome.error ? { error: outcome.error } : outcome.data ?? { proposal: outcome.proposal?.summaryAr })}`,
    });
  }

  // Repair pass: the model sometimes writes "جاهز أسجل..." as prose instead of calling
  // the propose tool, or answers a read question with an offer to record. One bounded
  // retry with an explicit correction, then fall back to whatever we have.
  const offerProse = /جاهز\s*[أا]?(?:سجل|ضيف)/;
  const wantsWrite = hasWriteIntent(userText);
  const needsRepair =
    (wantsWrite && proposals.length === 0) ||
    (!wantsWrite && offerProse.test(stripToolJson(lastText)));

  if (needsRepair && steps < maxSteps) {
    messages.push({ role: 'assistant', content: lastText || '' });
    messages.push({
      role: 'user',
      content: wantsWrite
        ? 'TOOL_RESULT system {"note":"المعلم طلب التسجيل صراحةً. نادي أداة propose_* المناسبة دلوقتي بنفس البيانات اللي في الطلب، وبعدها اكتب سطر تأكيد قصير."}'
        : 'TOOL_RESULT system {"note":"ده سؤال قراءة. اكتب الإجابة بالبيانات نفسها في جملة واحدة قصيرة، بدون أي عرض للتسجيل وبدون كلمة جاهز أسجل."}',
    });
    for (let extra = 0; extra < 2 && steps < maxSteps; extra += 1) {
      steps += 1;
      let out: ModelOutput;
      try {
        out = await runModel(env, model, messages);
      } catch (e) {
        console.error('MODEL_FAILED_REPAIR', String((e as any)?.message ?? e));
        aiFailed = true;
        break;
      }
      lastText = out.text;
      const call = out.toolCall;
      if (!call) break;
      if (call.tool.startsWith('propose_') && !wantsWrite) break;
      if (/حضور|غياب/.test(normalizeArabic(userText)) && call.tool === 'propose_private_session') {
        messages.push({ role: 'assistant', content: out.text || JSON.stringify({ tool: call.tool, args: call.args }) });
        messages.push({ role: 'user', content: 'TOOL_RESULT system {"note":"المعلم طلب حضور، مش حصة جديدة. اسأله: حضور أنهي حصة؟"}' });
        continue;
      }
      const outcome = await runTool(ctx, call.tool, call.args);
      collect(call.tool, outcome.data);
      if (outcome.proposal) {
        const actionId = await persistProposal(outcome.proposal.tool, call.args, outcome.proposal.summaryAr, outcome.proposal.ops);
        proposals.push({ actionId, tool: outcome.proposal.tool, summaryAr: outcome.proposal.summaryAr, opCount: outcome.proposal.ops.length });
      }
      messages.push({ role: 'assistant', content: out.text || JSON.stringify({ tool: call.tool, args: call.args }) });
      messages.push({
        role: 'user',
        content: `TOOL_RESULT ${call.tool} ${JSON.stringify(outcome.error ? { error: outcome.error } : outcome.data ?? { proposal: outcome.proposal?.summaryAr })}`,
      });
    }
  }

  const cleaned = stripToolJson(lastText);
  const safeText = cleaned && cleaned !== '[object Object]' ? cleaned : '';

  // Every list in the answer comes from the tool result. The model may add one short
  // sentence that carries no numbers; if it disagrees with the block, the block stands.
  const uniqueBlocks = blocks.filter((b, i) => Boolean(b) && blocks.indexOf(b) === i);
  let reply: string;
  if (uniqueBlocks.length) {
    const first = uniqueBlocks[0] || '';
    const intro = hadMoney || /^مفيش/.test(first) ? '' : introSentence(safeText);
    reply = intro ? `${intro}\n${uniqueBlocks.join('\n')}` : uniqueBlocks.join('\n');
  } else {
    reply = safeText || (proposals.length ? proposals.map((p) => p.summaryAr).join('\n') : 'مش فاهم الطلب، قولي تاني بشكل أبسط.');
  }

  // "حصص امبارح" asked about sessions, not about a student.
  if (!uniqueBlocks.length && !wantsWrite && /حصص|lessons/.test(userText) && /امبارح|امس|أمس/.test(normalizeArabic(userText)) && /مفيش طالب/.test(reply)) {
    reply = 'مفيش حصص مسجلة امبارح.';
  }
  if (wantsWrite && proposals.length === 0 && /مفيش طالب|مش فاهم الطلب|مفيش مجموعات|مفيش طلاب/.test(reply)) {
    reply = 'أسجل حصة لمين وامتى؟ اكتب اسم الطالب والميعاد وأنا أجهزها للتأكيد.';
  }
  // No money tool ran in this turn, so no sentence may claim a money fact.
  const capabilityQuestion = /بتساعدني|بتعمل ايه|تقدر تعمل|امكانيات|بتعرف تعمل/.test(normalizeArabic(userText));
  if (!hadMoney && !capabilityQuestion && proposals.length === 0 && /جنيه|فلوس|متأخر|مدفوع|دفع|رصيد/.test(reply)) {
    const kept = reply
      .split(/(?<=[.؟!])\s+|\n+/)
      .map((x) => x.trim())
      .filter(Boolean)
      .filter((x) => !/جنيه|فلوس|متأخر|مدفوع|دفع|رصيد/.test(x));
    reply = kept.length ? kept.join(' ') : 'مش لاقي بيانات الفلوس دي. اسألني عن الفلوس في سؤال لوحده وأنا أجيبها من بياناتك.';
  }
  if (aiFailed && !blocks.length && !proposals.length) {
    reply = 'مش قادر أوصل للموديل دلوقتي. جرب تاني بعد شوية.';
  }
  return { reply, proposals, model, steps };
}

/** The model's first sentence, only when it carries no number at all. */
function introSentence(text: string): string {
  const first = String(text || '')
    .split(/(?<=[.؟!\n])/)
    .map((x) => x.trim())
    .filter(Boolean)[0] || '';
  if (!first || first.length > 120 || /\d/.test(first)) return '';
  return first;
}
