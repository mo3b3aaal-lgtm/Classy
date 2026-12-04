import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Student,
  StudentReminder,
  StudentReminderScheduleMode,
} from '../types';
import { db } from '../utils/storage';
import { AppIcon } from './ui/AppIcon';
import {
  cairoDateTimeToDate,
  findNextUpcomingLessonForStudent,
  formatCairoDateTimeLabel,
  getCairoDateTimeParts,
  resolveStudentReminder,
  ResolvedStudentReminder,
} from '../utils/studentReminders';
import {
  getPermissionStatusSync,
  OsPermissionState,
  refreshPermissionStatus,
  requestPlatformNotificationPermission,
  resetPermissionAlertDismissal,
  subscribeToNotifications,
} from '../utils/notificationCenter';
import { triggerLightHaptic, triggerSelectionHaptic, triggerSuccessHaptic } from '../utils/haptics';

interface StudentRemindersSectionProps {
  student: Student | null;
  isEn: boolean;
  onDataChanged?: () => void;
}

function getDefaultFixedCairoDateTime(): { dateStr: string; timeStr: string } {
  // Default to +1 hour in Cairo timezone so new fixed reminders start in the future
  const nextHour = new Date(Date.now() + 60 * 60 * 1000);
  const parts = getCairoDateTimeParts(nextHour);
  return {
    dateStr: parts.dateStr,
    timeStr: `${String(parts.hour).padStart(2, '0')}:00`,
  };
}

export const StudentRemindersSection: React.FC<StudentRemindersSectionProps> = ({
  student,
  isEn,
  onDataChanged,
}) => {
  const [refreshTick, setRefreshTick] = useState(0);
  const [permissionState, setPermissionState] = useState<OsPermissionState>(() =>
    getPermissionStatusSync()
  );
  const [isRequestingPerm, setIsRequestingPerm] = useState(false);

  // Inline create/edit state (explicitly NOT inside a nested <form>)
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [editingReminderId, setEditingReminderId] = useState<string | null>(null);
  const [titleInput, setTitleInput] = useState('');
  const [notesInput, setNotesInput] = useState('');
  const [scheduleMode, setScheduleMode] = useState<StudentReminderScheduleMode>('next_lesson');
  const [targetDate, setTargetDate] = useState(() => getDefaultFixedCairoDateTime().dateStr);
  const [targetTime, setTargetTime] = useState(() => getDefaultFixedCairoDateTime().timeStr);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [showCompletedHistory, setShowCompletedHistory] = useState(true);

  useEffect(() => {
    const unsub = subscribeToNotifications(() => {
      setRefreshTick((n) => n + 1);
      setPermissionState(getPermissionStatusSync());
    });
    refreshPermissionStatus()
      .then((perm) => setPermissionState(perm))
      .catch(() => {});
    return unsub;
  }, []);

  // Reset draft editor whenever switching to a different student
  useEffect(() => {
    setIsEditorOpen(false);
    setEditingReminderId(null);
    setTitleInput('');
    setNotesInput('');
    setValidationError(null);
    setConfirmDeleteId(null);
  }, [student?.id]);

  const scheduleContext = useMemo(() => {
    void refreshTick;
    return {
      groups: db.getGroups(),
      enrollments: db.getEnrollments(),
      sessions: db.getSessions(),
      privateLessons: db.getPrivateLessons(),
    };
  }, [refreshTick, student?.id]);

  const nextUpcomingLesson = useMemo(() => {
    if (!student) return null;
    return findNextUpcomingLessonForStudent({
      student,
      groups: scheduleContext.groups,
      enrollments: scheduleContext.enrollments,
      sessions: scheduleContext.sessions,
      privateLessons: scheduleContext.privateLessons,
    });
  }, [student, scheduleContext]);

  const resolvedReminders = useMemo<ResolvedStudentReminder[]>(() => {
    if (!student) return [];
    void refreshTick;
    const rawList = db.getRemindersForStudent(student.id);
    const now = new Date();
    return rawList.map((rem) =>
      resolveStudentReminder(rem, {
        student,
        groups: scheduleContext.groups,
        enrollments: scheduleContext.enrollments,
        sessions: scheduleContext.sessions,
        privateLessons: scheduleContext.privateLessons,
        now,
      })
    );
  }, [student, refreshTick, scheduleContext]);

  const activeReminders = useMemo(() => {
    const pending = resolvedReminders.filter((r) => r.displayStatus !== 'completed');
    pending.sort((a, b) => {
      // Overdue first, then pending sorted ascending by scheduled time, then unscheduled
      if (a.displayStatus !== b.displayStatus) {
        return a.displayStatus === 'overdue' ? -1 : 1;
      }
      const msA = a.triggerDate ? a.triggerDate.getTime() : Number.MAX_SAFE_INTEGER;
      const msB = b.triggerDate ? b.triggerDate.getTime() : Number.MAX_SAFE_INTEGER;
      if (msA !== msB) return msA - msB;
      return (b.reminder.createdAt || '').localeCompare(a.reminder.createdAt || '');
    });
    return pending;
  }, [resolvedReminders]);

  const completedReminders = useMemo(() => {
    const done = resolvedReminders.filter((r) => r.displayStatus === 'completed');
    done.sort((a, b) =>
      (b.reminder.completedAt || b.reminder.updatedAt || '').localeCompare(
        a.reminder.completedAt || a.reminder.updatedAt || ''
      )
    );
    return done;
  }, [resolvedReminders]);

  const openCreateEditor = useCallback(() => {
    triggerLightHaptic();
    const def = getDefaultFixedCairoDateTime();
    setEditingReminderId(null);
    setTitleInput('');
    setNotesInput('');
    setScheduleMode('next_lesson');
    setTargetDate(def.dateStr);
    setTargetTime(def.timeStr);
    setValidationError(null);
    setIsEditorOpen(true);
  }, []);

  const openEditEditor = useCallback((rem: StudentReminder) => {
    triggerLightHaptic();
    const def = getDefaultFixedCairoDateTime();
    setEditingReminderId(rem.id);
    setTitleInput(rem.title);
    setNotesInput(rem.notes || '');
    // Strictly preserve existing scheduleMode — never convert between modes automatically
    setScheduleMode(rem.scheduleMode);
    setTargetDate(rem.targetDate || def.dateStr);
    setTargetTime(rem.targetTime || def.timeStr);
    setValidationError(null);
    setIsEditorOpen(true);
  }, []);

  const handleCancelEditor = useCallback(() => {
    triggerLightHaptic();
    setIsEditorOpen(false);
    setEditingReminderId(null);
    setValidationError(null);
  }, []);

  const handleRequestPermission = useCallback(async () => {
    triggerLightHaptic();
    setIsRequestingPerm(true);
    try {
      const nextPerm = await requestPlatformNotificationPermission();
      setPermissionState(nextPerm);
      if (nextPerm === 'granted') {
        resetPermissionAlertDismissal();
        triggerSuccessHaptic();
      }
    } finally {
      setIsRequestingPerm(false);
    }
  }, []);

  const handleSaveReminder = useCallback(async () => {
    if (!student || isSaving) return;

    const cleanTitle = titleInput.trim();
    if (!cleanTitle) {
      setValidationError(
        isEn ? 'Please enter a reminder description.' : 'يرجى إدخال عنوان أو وصف التنبيه.'
      );
      return;
    }

    let resolvedScheduledAt: string | null = null;
    if (scheduleMode === 'fixed') {
      if (!targetDate || !targetTime) {
        setValidationError(
          isEn
            ? 'Please select both date and time for this reminder.'
            : 'يرجى تحديد التاريخ والوقت للتنبيه.'
        );
        return;
      }
      const parsedCairoDate = cairoDateTimeToDate(targetDate, targetTime);
      if (!parsedCairoDate) {
        setValidationError(
          isEn ? 'Invalid date or time selected.' : 'صيغة التاريخ أو الوقت غير صالحة.'
        );
        return;
      }
      resolvedScheduledAt = parsedCairoDate.toISOString();
    } else if (nextUpcomingLesson) {
      resolvedScheduledAt = nextUpcomingLesson.triggerAtIso;
    }

    setValidationError(null);
    setIsSaving(true);
    try {
      await db.saveStudentReminderAsync({
        id: editingReminderId || undefined,
        studentId: student.id,
        title: cleanTitle,
        notes: notesInput.trim() || undefined,
        scheduleMode,
        targetDate: scheduleMode === 'fixed' ? targetDate : null,
        targetTime: scheduleMode === 'fixed' ? targetTime : null,
        scheduledAt: resolvedScheduledAt,
        lastResolvedLessonDate:
          scheduleMode === 'next_lesson' ? nextUpcomingLesson?.dateStr || null : null,
        lastResolvedLessonTime:
          scheduleMode === 'next_lesson' ? nextUpcomingLesson?.timeStr || null : null,
        lastResolvedLessonGroupId:
          scheduleMode === 'next_lesson' ? nextUpcomingLesson?.groupId || null : null,
        lastResolvedIsPrivate:
          scheduleMode === 'next_lesson' ? nextUpcomingLesson?.isPrivate : undefined,
        status: 'pending',
        notifiedAt: null,
        completedAt: null,
      });

      triggerSuccessHaptic();
      setIsEditorOpen(false);
      setEditingReminderId(null);
      setTitleInput('');
      setNotesInput('');
      setRefreshTick((n) => n + 1);
      onDataChanged?.();
    } catch (err) {
      console.error('[StudentRemindersSection] Failed to save reminder:', err);
      setValidationError(
        isEn ? 'Failed to save reminder to device.' : 'تعذر حفظ التنبيه في ذاكرة الجهاز.'
      );
    } finally {
      setIsSaving(false);
    }
  }, [
    student,
    isSaving,
    titleInput,
    notesInput,
    scheduleMode,
    targetDate,
    targetTime,
    nextUpcomingLesson,
    editingReminderId,
    isEn,
    onDataChanged,
  ]);

  const handleToggleComplete = useCallback(
    async (rem: StudentReminder) => {
      triggerSelectionHaptic();
      try {
        if (rem.status === 'completed') {
          await db.reopenStudentReminderAsync(rem.id);
        } else {
          await db.completeStudentReminderAsync(rem.id);
          triggerSuccessHaptic();
        }
        setRefreshTick((n) => n + 1);
        onDataChanged?.();
      } catch (err) {
        console.error('[StudentRemindersSection] Failed to toggle reminder status:', err);
      }
    },
    [onDataChanged]
  );

  const handleDeleteReminder = useCallback(
    async (id: string) => {
      triggerLightHaptic();
      try {
        await db.deleteStudentReminderAsync(id);
        setConfirmDeleteId(null);
        if (editingReminderId === id) {
          setIsEditorOpen(false);
          setEditingReminderId(null);
        }
        setRefreshTick((n) => n + 1);
        onDataChanged?.();
      } catch (err) {
        console.error('[StudentRemindersSection] Failed to delete reminder:', err);
      }
    },
    [editingReminderId, onDataChanged]
  );

  if (!student) return null;

  const overdueCount = activeReminders.filter((r) => r.displayStatus === 'overdue').length;

  return (
    <section
      aria-label={isEn ? 'Student Reminders' : 'تنبيهات الطالب'}
      className="pt-3 border-t border-line space-y-3 text-start"
    >
      {/* Section Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-8 h-8 rounded-2xl bg-mint-soft text-navy flex items-center justify-center shrink-0">
            <AppIcon name="bell" size={16} />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <h4 className="font-black text-xs text-navy">
                {isEn ? 'Student Reminders' : 'تنبيهات الطالب'}
              </h4>
              {activeReminders.length > 0 && (
                <span
                  className={`text-[10px] font-black px-2 py-0.5 rounded-full ${
                    overdueCount > 0
                      ? 'bg-rose-100 text-rose-700'
                      : 'bg-mint-soft text-navy'
                  }`}
                >
                  {activeReminders.length}
                </span>
              )}
            </div>
            <p className="text-[10px] text-slate truncate">
              {isEn
                ? `Personal reminders for ${student.name}`
                : `تنبيهات شخصية خاصة بالطالب ${student.name}`}
            </p>
          </div>
        </div>

        {!isEditorOpen && (
          <button
            type="button"
            onClick={openCreateEditor}
            className="btn-secondary !py-1.5 !px-3 !text-[11px] font-black flex items-center gap-1 shrink-0"
          >
            <AppIcon name="plus" size={13} />
            <span>{isEn ? 'Add Reminder' : 'إضافة تنبيه'}</span>
          </button>
        )}
      </div>

      {/* Notification Permission Prompt Banner when not yet granted */}
      {(permissionState === 'denied' || permissionState === 'prompt') && (
        <div className="p-3 rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-between gap-2.5">
          <div className="flex items-start gap-2 min-w-0">
            <AppIcon name="shieldWarning" size={16} className="text-amber-700 shrink-0 mt-0.5" />
            <p className="text-[11px] font-bold text-amber-900 leading-snug">
              {permissionState === 'denied'
                ? isEn
                  ? 'Notification permission is disabled. Enable it so reminders alert your device on time.'
                  : 'صلاحية الإشعارات متوقفة على هذا الجهاز. فعّلها لاستلام تنبيهات الطالب في موعدها.'
                : isEn
                ? 'Allow notifications so scheduled student reminders ring on your device.'
                : 'اسمح بالإشعارات لتصلك تنبيهات الطالب تلقائيًا في موعدها.'}
            </p>
          </div>
          <button
            type="button"
            disabled={isRequestingPerm}
            onClick={handleRequestPermission}
            className="px-2.5 py-1.5 rounded-xl bg-amber-600 text-white text-[10px] font-black shrink-0 hover:bg-amber-700 transition-colors disabled:opacity-60"
          >
            {isRequestingPerm
              ? '...'
              : isEn
              ? 'Enable'
              : 'تفعيل'}
          </button>
        </div>
      )}

      {/* Inline Create / Edit Editor */}
      {isEditorOpen && (
        <div className="p-3.5 rounded-3xl bg-mist border border-line space-y-3">
          <div className="flex items-center justify-between border-b border-line pb-2">
            <span className="font-black text-xs text-navy">
              {editingReminderId
                ? isEn
                  ? 'Edit Student Reminder'
                  : 'تعديل تنبيه الطالب'
                : isEn
                ? 'New Student Reminder'
                : 'تنبيه جديد للطالب'}
            </span>
            <button
              type="button"
              onClick={handleCancelEditor}
              className="text-slate hover:text-navy p-1 rounded-lg"
              aria-label={isEn ? 'Close' : 'إغلاق'}
            >
              <AppIcon name="close" size={14} />
            </button>
          </div>

          <div className="space-y-1">
            <label className="field-label">
              {isEn ? 'Reminder Title / Description *' : 'عنوان / وصف التنبيه *'}
            </label>
            <input
              type="text"
              value={titleInput}
              onChange={(e) => {
                setTitleInput(e.target.value);
                if (validationError) setValidationError(null);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  e.stopPropagation();
                  handleSaveReminder();
                }
              }}
              placeholder={
                isEn
                  ? 'e.g. Give quiz to student next session'
                  : 'مثال: اعمل امتحان للطالب في الحصة الجاية'
              }
              maxLength={200}
              className="classy-input"
            />
          </div>

          <div className="space-y-1">
            <label className="field-label">
              {isEn ? 'Additional Notes (Optional)' : 'ملاحظات إضافية (اختياري)'}
            </label>
            <textarea
              value={notesInput}
              onChange={(e) => setNotesInput(e.target.value)}
              placeholder={
                isEn
                  ? 'Chapters to cover, homework follow-up...'
                  : 'تفاصيل إضافية مثل: مراجعة الواجب أو تحديد أجزاء الاختبار...'
              }
              rows={2}
              maxLength={1000}
              className="classy-textarea"
            />
          </div>

          {/* Two Scheduling Modes */}
          <div className="space-y-1.5">
            <label className="field-label">
              {isEn ? 'Scheduling Mode:' : 'موعد التنبيه:'}
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  triggerSelectionHaptic();
                  setScheduleMode('next_lesson');
                  setValidationError(null);
                }}
                className={`p-2.5 rounded-2xl border text-start transition-all flex items-center gap-2 ${
                  scheduleMode === 'next_lesson'
                    ? 'bg-navy text-white border-navy shadow-xs'
                    : 'bg-page text-navy border-line hover:bg-white'
                }`}
              >
                <AppIcon name="calendarCheck" size={16} className="shrink-0" />
                <span className="text-[11px] font-black leading-tight">
                  {isEn ? 'Remind me on next lesson' : 'ذكّرني يوم الحصة القادمة'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  triggerSelectionHaptic();
                  setScheduleMode('fixed');
                  setValidationError(null);
                }}
                className={`p-2.5 rounded-2xl border text-start transition-all flex items-center gap-2 ${
                  scheduleMode === 'fixed'
                    ? 'bg-navy text-white border-navy shadow-xs'
                    : 'bg-page text-navy border-line hover:bg-white'
                }`}
              >
                <AppIcon name="clock" size={16} className="shrink-0" />
                <span className="text-[11px] font-black leading-tight">
                  {isEn ? 'Specific date & time' : 'تاريخ ووقت محدد'}
                </span>
              </button>
            </div>
          </div>

          {/* Mode A: Fixed Date & Time */}
          {scheduleMode === 'fixed' && (
            <div className="p-3 rounded-2xl bg-page border border-line space-y-2">
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-slate block">
                    {isEn ? 'Date' : 'التاريخ'}
                  </label>
                  <input
                    type="date"
                    value={targetDate}
                    onChange={(e) => {
                      setTargetDate(e.target.value);
                      if (validationError) setValidationError(null);
                    }}
                    className="classy-input !py-1.5 text-xs font-bold"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-slate block">
                    {isEn ? 'Time (Cairo)' : 'الوقت'}
                  </label>
                  <input
                    type="time"
                    value={targetTime}
                    onChange={(e) => {
                      setTargetTime(e.target.value);
                      if (validationError) setValidationError(null);
                    }}
                    className="classy-input !py-1.5 text-xs font-bold"
                  />
                </div>
              </div>
              {targetDate && targetTime && (
                <p className="text-[10px] font-bold text-navy flex items-center gap-1">
                  <AppIcon name="clock" size={12} />
                  <span>{formatCairoDateTimeLabel(targetDate, targetTime, isEn)}</span>
                </p>
              )}
            </div>
          )}

          {/* Mode B: Next Scheduled Lesson Preview */}
          {scheduleMode === 'next_lesson' && (
            <div
              className={`p-3 rounded-2xl border space-y-1 ${
                nextUpcomingLesson
                  ? 'bg-mint-soft/70 border-navy/20'
                  : 'bg-amber-50 border-amber-200'
              }`}
            >
              {nextUpcomingLesson ? (
                <>
                  <div className="flex items-center gap-1.5 text-[11px] font-black text-navy">
                    <AppIcon name="calendarCheck" size={14} />
                    <span>
                      {isEn ? 'Scheduled for next lesson:' : 'سيتم التذكير تلقائيًا في موعد الحصة القادمة:'}
                    </span>
                  </div>
                  <p className="text-xs font-black text-navy">
                    {formatCairoDateTimeLabel(
                      nextUpcomingLesson.dateStr,
                      nextUpcomingLesson.timeStr,
                      isEn
                    )}
                  </p>
                  <p className="text-[10px] font-bold text-slate">
                    {nextUpcomingLesson.isPrivate
                      ? isEn
                        ? 'Private Lesson'
                        : 'حصة خاصة بالطالب'
                      : `${isEn ? 'Group' : 'مجموعة'}: ${nextUpcomingLesson.groupName || ''}`}
                  </p>
                </>
              ) : (
                <div className="flex items-start gap-2 text-amber-900">
                  <AppIcon name="warning" size={15} className="shrink-0 mt-0.5 text-amber-700" />
                  <p className="text-[11px] font-bold leading-snug">
                    {isEn
                      ? 'No upcoming lesson is currently scheduled for this student. Please schedule a lesson first or choose a specific date and time (saved reminders will auto-activate once a lesson is scheduled).'
                      : 'لا توجد حصة قادمة مجدولة لهذا الطالب حاليًا. يرجى جدولة حصة أولاً أو اختيار تاريخ ووقت محدد (وإذا تم الحفظ فسيتم تفعيله تلقائيًا فور جدولة حصة للطالب).'}
                  </p>
                </div>
              )}
            </div>
          )}

          {validationError && (
            <p className="text-[11px] font-bold text-rose-600 bg-rose-50 border border-rose-200 rounded-xl px-3 py-1.5">
              {validationError}
            </p>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={handleCancelEditor}
              className="btn-secondary !py-2 !px-3.5 !text-xs font-bold"
            >
              {isEn ? 'Cancel' : 'إلغاء'}
            </button>
            <button
              type="button"
              disabled={isSaving}
              onClick={handleSaveReminder}
              className="btn-orange !py-2 !px-4 !text-xs font-black disabled:opacity-60"
            >
              {isSaving
                ? isEn
                  ? 'Saving...'
                  : 'جاري الحفظ...'
                : editingReminderId
                ? isEn
                  ? 'Update Reminder'
                  : 'حفظ التعديل'
                : isEn
                ? 'Save Reminder'
                : 'حفظ التنبيه'}
            </button>
          </div>
        </div>
      )}

      {/* Active / Overdue Reminders List */}
      {activeReminders.length === 0 && !isEditorOpen && completedReminders.length === 0 && (
        <div className="p-3 rounded-2xl bg-page border border-dashed border-line text-center">
          <p className="text-[11px] font-bold text-slate">
            {isEn
              ? 'No reminders yet for this student.'
              : 'لا توجد تنبيهات مسجلة لهذا الطالب حاليًا.'}
          </p>
        </div>
      )}

      {activeReminders.length > 0 && (
        <div className="space-y-2">
          {activeReminders.map((resolved) => {
            const { reminder, displayStatus, targetDateStr, targetTimeStr, resolvedLesson, missingLesson } =
              resolved;
            const isOverdue = displayStatus === 'overdue';
            const dateLabel = targetDateStr
              ? formatCairoDateTimeLabel(targetDateStr, targetTimeStr, isEn)
              : null;

            return (
              <div
                key={reminder.id}
                className={`p-3 rounded-2xl border transition-all space-y-2 ${
                  isOverdue
                    ? 'bg-rose-50/70 border-rose-200'
                    : 'bg-page border-line'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="space-y-1 min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span
                        className={`text-[10px] font-black px-2 py-0.5 rounded-full ${
                          isOverdue
                            ? 'bg-rose-600 text-white'
                            : 'bg-navy text-white'
                        }`}
                      >
                        {isOverdue
                          ? isEn
                            ? 'Due / Overdue'
                            : 'مستحق الآن'
                          : isEn
                          ? 'Pending'
                          : 'قيد الانتظار'}
                      </span>

                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-mist text-navy border border-line">
                        {reminder.scheduleMode === 'next_lesson'
                          ? isEn
                            ? 'Next Lesson'
                            : 'الحصة القادمة'
                          : isEn
                          ? 'Fixed Date'
                          : 'موعد محدد'}
                      </span>
                    </div>

                    <p className="text-xs font-black text-navy break-words">
                      {reminder.title}
                    </p>
                    {reminder.notes && (
                      <p className="text-[11px] text-slate break-words leading-snug">
                        {reminder.notes}
                      </p>
                    )}

                    {dateLabel ? (
                      <p className="text-[10px] font-bold text-navy/80 flex items-center gap-1 flex-wrap">
                        <AppIcon name="clock" size={12} />
                        <span>{dateLabel}</span>
                        {resolvedLesson && !resolvedLesson.isPrivate && resolvedLesson.groupName && (
                          <span className="text-slate">({resolvedLesson.groupName})</span>
                        )}
                      </p>
                    ) : missingLesson ? (
                      <p className="text-[10px] font-bold text-amber-800 flex items-center gap-1">
                        <AppIcon name="warning" size={12} />
                        <span>
                          {isEn
                            ? 'No upcoming lesson scheduled yet'
                            : 'بانتظار جدولة حصة قادمة لهذا الطالب'}
                        </span>
                      </p>
                    ) : null}
                  </div>

                  {/* Action Buttons */}
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleToggleComplete(reminder)}
                      title={isEn ? 'Mark as completed' : 'تحديد كمكتمل'}
                      className="p-1.5 rounded-xl bg-mint-soft text-navy hover:bg-navy hover:text-white transition-colors"
                    >
                      <AppIcon name="check" size={14} />
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditEditor(reminder)}
                      title={isEn ? 'Edit reminder' : 'تعديل التنبيه'}
                      className="p-1.5 rounded-xl bg-mist text-navy hover:bg-navy hover:text-white transition-colors"
                    >
                      <AppIcon name="edit" size={14} />
                    </button>
                    {confirmDeleteId === reminder.id ? (
                      <button
                        type="button"
                        onClick={() => handleDeleteReminder(reminder.id)}
                        className="px-2 py-1 rounded-xl bg-rose-600 text-white text-[10px] font-black"
                      >
                        {isEn ? 'Confirm' : 'حذف'}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(reminder.id)}
                        title={isEn ? 'Delete reminder' : 'حذف التنبيه'}
                        className="p-1.5 rounded-xl bg-rose-50 text-rose-600 hover:bg-rose-600 hover:text-white transition-colors"
                      >
                        <AppIcon name="trash" size={14} />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Completed Reminders History (Always Preserved & Visible) */}
      {completedReminders.length > 0 && (
        <div className="space-y-1.5 pt-1">
          <button
            type="button"
            onClick={() => setShowCompletedHistory((v) => !v)}
            className="flex items-center justify-between w-full text-[11px] font-black text-slate hover:text-navy py-1"
          >
            <span className="flex items-center gap-1.5">
              <AppIcon name="checkCircle" size={13} />
              <span>
                {isEn
                  ? `Completed Reminders (${completedReminders.length})`
                  : `التنبيهات المكتملة (${completedReminders.length})`}
              </span>
            </span>
            <AppIcon
              name={showCompletedHistory ? 'chevronUp' : 'chevronDown'}
              size={13}
            />
          </button>

          {showCompletedHistory && (
            <div className="space-y-1.5">
              {completedReminders.map((resolved) => {
                const { reminder } = resolved;
                const completedParts = reminder.completedAt
                  ? getCairoDateTimeParts(reminder.completedAt)
                  : null;
                return (
                  <div
                    key={reminder.id}
                    className="p-2.5 rounded-2xl bg-page/70 border border-line/80 flex items-start justify-between gap-2 opacity-85"
                  >
                    <div className="space-y-0.5 min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-[9px] font-black px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                          {isEn ? 'Completed' : 'مكتمل'}
                        </span>
                        {completedParts && (
                          <span className="text-[10px] text-slate font-bold">
                            {formatCairoDateTimeLabel(
                              completedParts.dateStr,
                              completedParts.timeStr,
                              isEn
                            )}
                          </span>
                        )}
                      </div>
                      <p className="text-xs font-bold text-navy line-through decoration-slate/60 break-words">
                        {reminder.title}
                      </p>
                      {reminder.notes && (
                        <p className="text-[10px] text-slate break-words">{reminder.notes}</p>
                      )}
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleToggleComplete(reminder)}
                        title={isEn ? 'Reopen reminder' : 'إعادة التفعيل'}
                        className="p-1.5 rounded-xl bg-mist text-navy hover:bg-navy hover:text-white transition-colors"
                      >
                        <AppIcon name="refresh" size={13} />
                      </button>
                      {confirmDeleteId === reminder.id ? (
                        <button
                          type="button"
                          onClick={() => handleDeleteReminder(reminder.id)}
                          className="px-2 py-1 rounded-xl bg-rose-600 text-white text-[10px] font-black"
                        >
                          {isEn ? 'Confirm' : 'حذف'}
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(reminder.id)}
                          title={isEn ? 'Delete reminder' : 'حذف التنبيه'}
                          className="p-1.5 rounded-xl bg-rose-50 text-rose-600 hover:bg-rose-600 hover:text-white transition-colors"
                        >
                          <AppIcon name="trash" size={13} />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </section>
  );
};
