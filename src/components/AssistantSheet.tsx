import { useEffect, useRef, useState } from 'react';
import { assistantClient, type AssistantProposal } from '../utils/assistantClient';
import { ReportBackfillSheet } from './ReportBackfillSheet';
import { canUseVoiceInput, listenForArabicSpeech, SPEECH_ERROR_AR, SpeechError, stopListening } from '../utils/speech';
import { pullAfterServerWrite } from '../utils/serverWriteSync';

interface Msg {
  role: 'user' | 'assistant';
  text: string;
  proposals?: AssistantProposal[];
}

interface Props {
  /** when opened from a student profile, that student is the assistant's default */
  studentId?: string;
  studentName?: string;
  /** called after a server-side change has been pulled into the phone */
  onDataChanged?: () => void;
}

export function AssistantSheet({ studentId, studentName, onDataChanged }: Props) {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState('');
  const [threadId, setThreadId] = useState<string | undefined>(undefined);
  const [sending, setSending] = useState(false);
  const [decisions, setDecisions] = useState<Record<string, string>>({});
  const [listening, setListening] = useState(false);
  const [voiceNote, setVoiceNote] = useState<string>('');
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (open) endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [open, messages, sending]);

  const send = async () => {
    const text = input.trim();
    if (!text || sending) return;
    setInput('');
    setMessages((m) => [...m, { role: 'user', text }]);
    setSending(true);
    try {
      const res = await assistantClient.chat(text, threadId, studentId);
      if (res.threadId) setThreadId(res.threadId);
      setMessages((m) => [...m, { role: 'assistant', text: res.reply, proposals: res.proposals }]);
    } catch {
      setMessages((m) => [
        ...m,
        { role: 'assistant', text: 'المساعد مش متاح دلوقتي. لازم نسخة السيرفر اللي فيها المساعد تتنشر الأول.' },
      ]);
    } finally {
      setSending(false);
    }
  };

  const startVoice = async () => {
    if (listening) {
      await stopListening();
      setListening(false);
      return;
    }
    if (!canUseVoiceInput()) {
      setVoiceNote(SPEECH_ERROR_AR.unavailable);
      return;
    }
    setVoiceNote('');
    setListening(true);
    try {
      const heard = await listenForArabicSpeech();
      setInput((current) => (current.trim() ? `${current.trim()} ${heard}` : heard));
      setVoiceNote('اتكتب اللي قلته. عدّله لو محتاج وبعدين ابعت.');
    } catch (err) {
      const code = err instanceof SpeechError ? err.code : 'failed';
      setVoiceNote(SPEECH_ERROR_AR[code]);
    } finally {
      setListening(false);
    }
  };

  const decide = async (actionId: string, decision: 'apply' | 'reject') => {
    setDecisions((d) => ({ ...d, [actionId]: decision === 'apply' ? 'جارٍ التنفيذ...' : 'اتلغى' }));
    if (decision === 'reject') return;
    try {
      await assistantClient.apply(actionId, 'apply');
      // Server-side write: pull it into the phone before reporting success.
      const pull = await pullAfterServerWrite();
      setDecisions((d) => ({
        ...d,
        [actionId]: pull.ok ? 'اتسجل' : 'اتسجل على السيرفر، اعمل مزامنة',
      }));
      if (pull.ok) onDataChanged?.();
    } catch {
      setDecisions((d) => ({ ...d, [actionId]: 'مقدرتش أسجله' }));
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="fixed bottom-24 left-4 z-40 h-12 w-12 rounded-full bg-navy text-white shadow-lg flex items-center justify-center"
        aria-label="المساعد"
      >
        <span className="text-xl leading-none">✦</span>
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex items-end bg-black/40" onClick={() => setOpen(false)}>
          <div
            className="w-full max-h-[85vh] rounded-t-3xl bg-white flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between p-4 border-b border-line">
              <div className="text-right">
                <div className="font-semibold text-navy">المساعد</div>
                {studentName && <div className="text-xs text-slate">{studentName}</div>}
              </div>
              <div className="flex items-center gap-2">
                <ReportBackfillSheet
                  studentId={studentId}
                  studentName={studentName}
                  variant="chip"
                  onApplied={onDataChanged}
                />
                <button type="button" onClick={() => setOpen(false)} className="text-slate px-2">إغلاق</button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {messages.length === 0 && (
                <div className="text-sm text-slate text-right leading-6">
                  اسألني عن أي حاجة: مين عنده حصص بكرة، مين فاضي يوم الثلاثاء، رصيد طالب، أو قولي سجّل حصة وأنا أعرضها عليك قبل ما تتسجل.
                </div>
              )}
              {messages.map((m, i) => (
                <div key={i} className={m.role === 'user' ? 'text-left' : 'text-right'}>
                  <div
                    className={
                      m.role === 'user'
                        ? 'inline-block max-w-[85%] rounded-2xl bg-navy text-white px-3 py-2 text-sm'
                        : 'inline-block max-w-[85%] rounded-2xl bg-page border border-line px-3 py-2 text-sm whitespace-pre-wrap'
                    }
                  >
                    {m.text}
                  </div>
                  {m.proposals && m.proposals.length > 0 && (
                    <div className="mt-2 space-y-2">
                      {m.proposals.map((p) => (
                        <div key={p.actionId} className="rounded-2xl border border-line bg-page p-3 text-right">
                          <div className="text-sm">{p.summaryAr}</div>
                          <div className="mt-2 flex items-center gap-2">
                            {decisions[p.actionId] ? (
                              <span className="text-xs text-slate">{decisions[p.actionId]}</span>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  onClick={() => decide(p.actionId, 'apply')}
                                  className="rounded-xl bg-navy px-3 py-1.5 text-xs text-white"
                                >
                                  تأكيد
                                </button>
                                <button
                                  type="button"
                                  onClick={() => decide(p.actionId, 'reject')}
                                  className="rounded-xl border border-line px-3 py-1.5 text-xs"
                                >
                                  إلغاء
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
              {sending && <div className="text-xs text-slate text-right">بيفكر...</div>}
              <div ref={endRef} />
            </div>

            {voiceNote && <div className="px-3 pb-1 text-[11px] text-slate text-right leading-5">{voiceNote}</div>}

            <div className="p-3 border-t border-line flex items-center gap-2">
              <button
                type="button"
                onClick={() => void startVoice()}
                disabled={sending}
                aria-label={listening ? 'إيقاف التسجيل' : 'قول بصوتك'}
                className={
                  listening
                    ? 'h-10 w-10 shrink-0 rounded-xl bg-red-500 text-white flex items-center justify-center animate-pulse'
                    : 'h-10 w-10 shrink-0 rounded-xl border border-line text-navy flex items-center justify-center disabled:opacity-50'
                }
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3z" />
                  <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
                  <line x1="12" y1="19" x2="12" y2="22" />
                </svg>
              </button>
              <input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void send();
                }}
                placeholder="اكتب سؤالك..."
                className="classy-input flex-1"
              />
              <button
                type="button"
                onClick={() => void send()}
                disabled={sending}
                className="rounded-xl bg-navy px-4 py-2 text-sm text-white disabled:opacity-50"
              >
                إرسال
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
