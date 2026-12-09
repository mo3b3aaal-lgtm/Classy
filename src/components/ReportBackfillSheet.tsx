import { useRef, useState } from 'react';
import {
  assistantClient,
  type BackfillApplyResponse,
  type BackfillPreviewResponse,
  type BackfillRequestPayload,
} from '../utils/assistantClient';
import { extractReportText, isPdfFile, ReportReadError } from '../utils/reportTextExtract';
import { pullAfterServerWrite } from '../utils/serverWriteSync';
import { parseFollowUpReport, type ParsedReport } from '../utils/reportBackfillParser';
import { AppIcon } from './ui/AppIcon';

interface Props {
  /** Opened from a student profile: that student receives the lessons, no picker. */
  studentId?: string;
  studentName?: string;
  /** 'chip' sits in the assistant header, 'card' is a row inside the profile. */
  variant?: 'chip' | 'card';
  label?: string;
  onApplied?: () => void;
}

type Stage = 'idle' | 'reading' | 'preview' | 'saving' | 'done' | 'error';

const STATUS_AR: Record<string, string> = {
  present: 'حاضر',
  excused: 'معتذر',
  absent: 'غايب',
  unknown: 'مش واضح',
};

const READ_ERROR_AR: Record<string, string> = {
  image: 'الصور مش مدعومة لسه. ارفع التقرير PDF من التطبيق نفسه، وسيبه يقرا الحصص لوحده.',
  empty: 'الملف ده مفيش فيه نص مقروء. لو التقرير مصور صورة، ارفع الـ PDF الأصلي.',
  broken: 'الملف تالف أو مش PDF سليم. جرّب تفتحه على الموبايل الأول.',
  password: 'الملف محمي بكلمة سر. شيل الحماية وارفع تاني.',
};

/** Stable key for one report, so re-running the same file is recognisable. */
function reportKeyFor(text: string): string {
  const normalized = text.replace(/\s+/g, ' ').trim();
  let a = 0x811c9dc5;
  let b = 0x01000193;
  for (let i = 0; i < normalized.length; i += 1) {
    const code = normalized.charCodeAt(i);
    a = ((a ^ code) * 0x01000193) >>> 0;
    b = ((b + code) * 0x85ebca6b) >>> 0;
  }
  return `rep_${a.toString(16).padStart(8, '0')}${b.toString(16).padStart(8, '0')}`;
}

export function ReportBackfillSheet({ studentId, studentName, variant = 'card', label, onApplied }: Props) {
  const [open, setOpen] = useState(false);
  const [stage, setStage] = useState<Stage>('idle');
  const [errorAr, setErrorAr] = useState<string>('');
  const [parsed, setParsed] = useState<ParsedReport | null>(null);
  const [preview, setPreview] = useState<BackfillPreviewResponse | null>(null);
  const [result, setResult] = useState<BackfillApplyResponse | null>(null);
  const [payload, setPayload] = useState<BackfillRequestPayload | null>(null);
  const [fileName, setFileName] = useState<string>('');
  const [pullFailed, setPullFailed] = useState(false);
  const [savingNote, setSavingNote] = useState('');
  /** Which student the rows land on: the profile this was opened from, an existing
   *  student he picked, or null meaning "create a new one". */
  const [targetStudentId, setTargetStudentId] = useState<string | null>(studentId || null);
  const [duplicateChoice, setDuplicateChoice] = useState<'existing' | 'new' | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const reset = () => {
    setStage('idle');
    setErrorAr('');
    setParsed(null);
    setPreview(null);
    setResult(null);
    setPayload(null);
    setFileName('');
    setPullFailed(false);
    setSavingNote('');
    setTargetStudentId(studentId || null);
    setDuplicateChoice(null);
    if (inputRef.current) inputRef.current.value = '';
  };

  const close = () => {
    setOpen(false);
    reset();
  };

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    setFileName(file.name || '');
    setErrorAr('');
    setPreview(null);
    setParsed(null);
    setResult(null);
    setPayload(null);

    if (!isPdfFile(file)) {
      setStage('error');
      setErrorAr(READ_ERROR_AR.image);
      return;
    }

    setStage('reading');
    try {
      const text = await extractReportText(file);
      const report = parseFollowUpReport(text);
      if (!report.lessons.length) {
        setStage('error');
        setErrorAr('مقدرتش أطلع أي حصة من التقرير ده. اتأكد إنه تقرير متابعة حصص من التطبيق.');
        return;
      }
      const request: BackfillRequestPayload = {
        reportKey: reportKeyFor(text),
        studentId: studentId || null,
        header: {
          name: studentName || report.studentName || '',
          gradeLevel: report.gradeLevel,
          parentName: report.parent?.name || null,
          parentPhone: report.parent?.phone || null,
        },
        lessons: report.lessons.map((lesson) => ({
          date: lesson.date,
          time: lesson.time,
          status: lesson.status,
          serviceAr: lesson.serviceAr,
          rawAr: lesson.rawAr,
          units: lesson.units,
        })),
      };
      setParsed(report);
      setPayload(request);
      const response = await assistantClient.backfillPreview(request);
      setPreview(response);
      setStage('preview');
    } catch (err) {
      setStage('error');
      if (err instanceof ReportReadError) {
        setErrorAr(READ_ERROR_AR[err.code] || 'مقدرتش أقرا التقرير.');
      } else {
        setErrorAr(describeFailure(err));
      }
    }
  };

  const lessonCount = payload?.lessons.length || 0;
  const needsReviewCount = payload ? payload.lessons.filter((lesson) => !lesson.time).length : 0;
  const readyCount = Math.max(lessonCount - needsReviewCount, 0);
  const totalUnits = payload
    ? payload.lessons.reduce((sum, lesson) => sum + (Number(lesson.units) || 1), 0)
    : 0;

  const duplicate = preview?.possibleDuplicate || null;
  /** A same-name student exists and he has not said which one these rows belong to. */
  const duplicateNeedsChoice = Boolean(duplicate && !studentId && !duplicateChoice);

  const confirm = async () => {
    if (!payload) return;
    if (duplicateNeedsChoice) return;
    setStage('saving');
    setSavingNote('بسجل الحصص على السيرفر...');
    setPullFailed(false);
    try {
      const response = await assistantClient.backfillApply({
        ...payload,
        studentId: targetStudentId,
      });
      setResult(response);
      // The write is server-side. Pull before saying it is done, otherwise the
      // lessons stay invisible on this phone until the next daily sync.
      setSavingNote('بجيب الحصص للموبايل...');
      const pull = await pullAfterServerWrite();
      setPullFailed(!pull.ok);
      onApplied?.();
      setStage('done');
    } catch (err) {
      setStage('error');
      setErrorAr(describeFailure(err));
    } finally {
      setSavingNote('');
    }
  };

  const trigger =
    variant === 'chip' ? (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="rounded-xl border border-line bg-page px-2.5 py-1 text-[11px] font-bold text-navy"
      >
        {label || 'ارفع تقرير قديم'}
      </button>
    ) : (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="classy-card p-3 flex items-center gap-2.5 w-full text-start"
      >
        <div className="w-8 h-8 rounded-full bg-mint-soft flex items-center justify-center text-navy shrink-0">
          <AppIcon name="upload" size={16} />
        </div>
        <div className="min-w-0">
          <span className="text-xs font-bold text-navy block truncate">{label || 'ارفع تقرير قديم'}</span>
          <span className="text-[10px] text-slate block truncate">PDF من التقارير القديمة، وأنا أسجل الحصص</span>
        </div>
      </button>
    );

  return (
    <>
      {trigger}

      {open && (
        <div className="fixed inset-0 z-50 flex items-end bg-black/40" onClick={close}>
          <div
            className="w-full max-h-[88vh] rounded-t-3xl bg-white flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between p-4 border-b border-line">
              <div className="text-right">
                <div className="font-semibold text-navy">تسجيل من تقرير قديم</div>
                <div className="text-xs text-slate">
                  {studentName ? studentName : 'الطالب هيتعرف من التقرير نفسه'}
                </div>
              </div>
              <button type="button" onClick={close} className="text-slate px-2">
                إغلاق
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-3 text-sm text-right">
              {stage === 'idle' && (
                <div className="space-y-3">
                  <p className="text-xs text-slate leading-6">
                    اختار تقرير متابعة الحصص (PDF) اللي التطبيق طلعه قبل كده. هقرا الحصص اللي فيه وأوريك
                    القايمة قبل ما أسجل أي حاجة.
                  </p>
                  <button
                    type="button"
                    onClick={() => inputRef.current?.click()}
                    className="w-full rounded-2xl border border-dashed border-line bg-page p-6 flex flex-col items-center gap-2"
                  >
                    <AppIcon name="upload" size={22} className="text-navy" />
                    <span className="text-xs font-bold text-navy">اختار ملف التقرير</span>
                    <span className="text-[10px] text-slate">PDF</span>
                  </button>
                </div>
              )}

              {stage === 'reading' && (
                <div className="text-xs text-slate text-center py-8">بقرا التقرير...</div>
              )}

              {stage === 'saving' && (
                <div className="text-xs text-slate text-center py-8">{savingNote || 'بسجل الحصص...'}</div>
              )}

              {stage === 'error' && (
                <div className="space-y-3">
                  <div className="rounded-2xl border border-line bg-page p-3 text-xs leading-6 text-navy">
                    {errorAr}
                  </div>
                  <button
                    type="button"
                    onClick={reset}
                    className="w-full rounded-xl bg-navy px-4 py-2 text-xs text-white"
                  >
                    جرّب ملف تاني
                  </button>
                </div>
              )}

              {stage === 'preview' && preview && (
                <div className="space-y-3">
                  <div className="rounded-2xl border border-line bg-page p-3 space-y-1">
                    <div className="text-xs font-bold text-navy">
                      {preview.rows.length} حصة في التقرير
                      {fileName ? ` · ${fileName}` : ''}
                    </div>
                    <div className="text-[11px] text-slate">
                      {readyCount} صف جاهز للتسجيل · الإجمالي {formatUnits(totalUnits)} حصة
                      {needsReviewCount > 0 ? ` · ${needsReviewCount} محتاج مراجعة` : ''}
                    </div>
                    {duplicate && !studentId && (
                      <div className="mt-2 rounded-xl border border-amber-300 bg-amber-50 p-2.5 space-y-2">
                        <div className="text-[11px] font-bold text-navy">
                          فيه طالب مسجل بنفس الاسم: {duplicate.name}
                        </div>
                        <div className="text-[10px] text-slate leading-5">
                          اختار الحصص تتسجل على مين. مش هعمل طالب جديد من غير ما تقول.
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setDuplicateChoice('existing');
                              setTargetStudentId(duplicate.id);
                            }}
                            className={`flex-1 rounded-lg border px-2 py-1.5 text-[11px] font-bold ${
                              duplicateChoice === 'existing'
                                ? 'bg-navy text-white border-navy'
                                : 'bg-white text-navy border-line'
                            }`}
                          >
                            سجّل على {duplicate.name}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setDuplicateChoice('new');
                              setTargetStudentId(null);
                            }}
                            className={`flex-1 rounded-lg border px-2 py-1.5 text-[11px] font-bold ${
                              duplicateChoice === 'new'
                                ? 'bg-navy text-white border-navy'
                                : 'bg-white text-navy border-line'
                            }`}
                          >
                            ده طالب جديد
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    {preview.rows.map((row, index) => {
                      const missingTime = !payload?.lessons[index]?.time;
                      const units = Number(payload?.lessons[index]?.units) || 1;
                      const unitsKnown = parsed?.lessons[index]?.unitsKnown !== false;
                      return (
                        <div
                          key={`${row.date}-${row.time || 'x'}-${index}`}
                          className="rounded-xl border border-line px-3 py-2 flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0 text-right">
                            <div className="text-xs font-bold text-navy">
                              {row.date} {row.time || ''}
                            </div>
                            <div className="text-[10px] text-slate truncate">
                              {STATUS_AR[row.status] || row.status}
                              {row.serviceAr ? ` · ${row.serviceAr}` : ''}
                              {unitsKnown ? '' : ' · المدة مش مقروءة'}
                            </div>
                          </div>
                          <div className="flex flex-col items-end gap-0.5 shrink-0">
                            <span className="text-[11px] font-bold text-navy">{formatUnits(units)} حصة</span>
                            <span
                              className={`text-[10px] font-bold ${
                                missingTime ? 'text-amber-600' : 'text-slate'
                              }`}
                            >
                              {missingTime
                                ? 'وقت مش مقروء'
                                : row.matched && row.groupName
                                ? row.groupName
                                : 'درس خاص'}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {parsed && parsed.reviewNotesAr.length > 0 && (
                    <div className="rounded-2xl border border-line bg-page p-3 space-y-1">
                      {parsed.reviewNotesAr.map((note) => (
                        <div key={note} className="text-[11px] text-slate">
                          · {note}
                        </div>
                      ))}
                    </div>
                  )}

                  {duplicateNeedsChoice && (
                    <div className="text-[11px] text-amber-600 pt-1">
                      اختار الأول: الطالب الموجود ولا طالب جديد.
                    </div>
                  )}
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => void confirm()}
                      disabled={duplicateNeedsChoice}
                      className="flex-1 rounded-xl bg-navy px-4 py-2 text-xs text-white disabled:opacity-50"
                    >
                      تأكيد وتسجيل
                    </button>
                    <button
                      type="button"
                      onClick={reset}
                      className="rounded-xl border border-line px-4 py-2 text-xs"
                    >
                      ملف تاني
                    </button>
                  </div>
                </div>
              )}

              {stage === 'done' && result && (
                <div className="space-y-3">
                  <div className="rounded-2xl border border-line bg-page p-3 space-y-1">
                    <div className="text-xs font-bold text-navy">
                      اتسجل {result.written} حصة
                      {result.studentCreated ? ' · والطالب اتضاف' : ''}
                    </div>
                    {result.alreadyRecorded > 0 && (
                      <div className="text-[11px] text-slate">
                        {result.alreadyRecorded} حصة كانت متسجلة قبل كده، مسيبتها زي ما هي.
                      </div>
                    )}
                    {result.skippedNoTime > 0 && (
                      <div className="text-[11px] text-slate">
                        {result.skippedNoTime} حصة من غير وقت مقروء، مسجلتهاش.
                      </div>
                    )}
                    {result.written === 0 && result.unmatched.length > 0 && (
                      <div className="text-[11px] text-slate">
                        مفيش حصص اتسجلت. التقرير اتقرا صح، بس التسجيل على السيرفر مرجعش حاجة. جرّب تاني، ولو
                        فضلت زي ما هي قولي.
                      </div>
                    )}
                  </div>
                  {pullFailed ? (
                    <div className="rounded-2xl border border-amber-300 bg-amber-50 p-3 text-[11px] leading-6 text-navy">
                      اتسجلت على السيرفر بس لسه مش وصلت للموبايل، اعمل مزامنة.
                    </div>
                  ) : (
                    <p className="text-[11px] text-slate leading-6">
                      الحصص نزلت على الموبايل وظاهرة في الحضور.
                    </p>
                  )}
                  <button
                    type="button"
                    onClick={close}
                    className="w-full rounded-xl bg-navy px-4 py-2 text-xs text-white"
                  >
                    تمام
                  </button>
                </div>
              )}
            </div>

            <input
              ref={inputRef}
              type="file"
              accept="application/pdf,.pdf"
              className="hidden"
              onChange={(e) => void handleFile(e.target.files?.[0])}
            />
          </div>
        </div>
      )}
    </>
  );
}

function formatUnits(units: number): string {
  return Number.isInteger(units) ? String(units) : units.toFixed(1);
}

function describeFailure(err: unknown): string {
  const message = String((err as { message?: string })?.message || '');
  if (!message || /^HTTP \d+$/.test(message) || /Network|fetch|Failed to fetch/i.test(message)) {
    return 'مقدرتش أوصل للسيرفر. اتأكد من النت وجرّب تاني.';
  }
  return message;
}
