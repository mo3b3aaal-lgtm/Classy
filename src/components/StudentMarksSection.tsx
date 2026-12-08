import type { Session } from '../types';

interface Props {
  sessions: Session[];
  isEn?: boolean;
}

/** The student's grades: one line per lesson that has a mark, newest first. */
export function StudentMarksSection({ sessions, isEn }: Props) {
  const marked = sessions
    .filter((s) => s.mark && typeof s.mark.score === 'number')
    .sort((a, b) => (a.date < b.date ? 1 : -1));
  if (!marked.length) return null;

  const last5 = marked.slice(0, 5);
  const average = last5.reduce((sum, s) => sum + (s.mark ? s.mark.score : 0), 0) / last5.length;

  return (
    <div className="p-3.5 rounded-2xl bg-page border border-line space-y-2 shadow-2xs">
      <div className="flex items-center justify-between">
        <span className="field-label">{isEn ? 'Grades' : 'الدرجات'}</span>
        <span className="text-xs text-muted">
          {isEn ? 'average of last 5: ' : 'متوسط آخر 5: '}
          <b className="text-navy">{average.toFixed(1)}</b> / 20
        </span>
      </div>
      <div className="space-y-1">
        {marked.slice(0, 10).map((s) => (
          <div key={s.id} className="flex items-center justify-between text-sm">
            <span className="text-muted">{s.date}</span>
            <span className="truncate mx-2 flex-1 text-right">{s.title}</span>
            <span className="font-semibold text-navy">{s.mark ? s.mark.score : 0} / 20</span>
          </div>
        ))}
      </div>
    </div>
  );
}
