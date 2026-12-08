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

function cairoToday(): { iso: string; weekdayAr: string } {
  const fmt = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit', weekday: 'short' });
  const parts = fmt.formatToParts(new Date());
  const get = (t: string) => parts.find((p) => p.type === t)?.value || '';
  const iso = `${get('year')}-${get('month')}-${get('day')}`;
  const wd = new Date(`${iso}T12:00:00Z`).getUTCDay();
  return { iso, weekdayAr: AR_DAYS[wd] };
}

function extractToolCall(text: string): { tool: string; args: any } | null {
  const matches = text.match(/\{[\s\S]*?\}/g) || [];
  for (const raw of matches.reverse()) {
    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed.tool === 'string') {
        return { tool: parsed.tool, args: parsed.args && typeof parsed.args === 'object' ? parsed.args : {} };
      }
    } catch {
      /* not the tool line */
    }
  }
  return null;
}

async function runModel(env: Env, model: string, messages: Array<{ role: string; content: string }>): Promise<string> {
  const res: any = await (env.AI as any).run(model, {
    messages,
    max_tokens: 700,
    temperature: 0.2,
  });
  return String(res?.response || '').trim();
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
    lastText = await runModel(env, model, messages);
    const call = extractToolCall(lastText);
    if (!call) break;

    const outcome = await runTool(ctx, call.tool, call.args);
    if (outcome.proposal) {
      const actionId = await persistProposal(outcome.proposal.tool, call.args, outcome.proposal.summaryAr, outcome.proposal.ops);
      proposals.push({ actionId, tool: outcome.proposal.tool, summaryAr: outcome.proposal.summaryAr, opCount: outcome.proposal.ops.length });
    }
    messages.push({ role: 'assistant', content: lastText });
    messages.push({
      role: 'user',
      content: `TOOL_RESULT ${call.tool} ${JSON.stringify(outcome.error ? { error: outcome.error } : outcome.data ?? { proposal: outcome.proposal?.summaryAr })}`,
    });
  }

  const cleaned = lastText.replace(/\{[\s\S]*?"tool"[\s\S]*?\}/g, '').trim();
  const reply = cleaned || (proposals.length ? proposals.map((p) => p.summaryAr).join('\n') : 'مش فاهم الطلب، قولي تاني بشكل أبسط.');
  return { reply, proposals, model, steps };
}
