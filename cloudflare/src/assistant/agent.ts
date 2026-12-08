import type { Env } from '../types';
import { buildSystemPrompt } from './prompt';
import { runTool, toolListForPrompt, type ProposedOp, type ToolContext } from './tools';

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

  while (steps < maxSteps) {
    steps += 1;
    const output = await runModel(env, model, messages);
    lastText = output.text;
    const call = output.toolCall;
    if (!call) break;

    const outcome = await runTool(ctx, call.tool, call.args);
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

  const cleaned = stripToolJson(lastText);
  // Never hand the client a non-string or the old coerced placeholder.
  const safeText = cleaned && cleaned !== '[object Object]' ? cleaned : '';
  const reply = safeText || (proposals.length ? proposals.map((p) => p.summaryAr).join('\n') : 'مش فاهم الطلب، قولي تاني بشكل أبسط.');
  return { reply, proposals, model, steps };
}
