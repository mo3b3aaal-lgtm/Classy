import {
  Attendance,
  HomeworkAssignment,
  Session,
  StudentAvatarId,
  StudentBehaviorLog,
  StudentProgressionLevel,
} from '../types';
import { db } from './storage';
import {
  avatarIdToTier,
  avatarTierFromXp,
  normalizeManualAvatarId,
  ORDERED_STUDENT_AVATARS,
  STUDENT_AVATAR_DEFINITIONS,
  type StudentAvatarDefinition,
} from './studentAvatars';

export type StudentBehaviorStanding = 'exemplary' | 'positive' | 'steady' | 'needs_attention';

export type LevelFrameDefinition = StudentAvatarDefinition;

export const LEVEL_FRAME_DEFINITIONS: Record<StudentProgressionLevel, StudentAvatarDefinition> =
  STUDENT_AVATAR_DEFINITIONS;

export const ORDERED_LEVEL_DEFINITIONS: StudentAvatarDefinition[] = ORDERED_STUDENT_AVATARS;

export const BEHAVIOR_STANDING_LABELS: Record<
  StudentBehaviorStanding,
  { ar: string; en: string }
> = {
  exemplary: { ar: 'سلوك متميز', en: 'Exemplary' },
  positive: { ar: 'متفاعل بإيجابية', en: 'Positive' },
  steady: { ar: 'منتظم', en: 'Steady' },
  needs_attention: { ar: 'يحتاج متابعة', en: 'Needs Follow-up' },
};

export interface StudentProgressionSummary {
  studentId: string;
  level: StudentProgressionLevel;
  frameId: StudentAvatarId;
  frameDef: StudentAvatarDefinition;
  isMaxLevel: boolean;
  totalXp: number;
  attendanceXp: number;
  behaviorXp: number;
  homeworkXp: number;
  bonusXp: number;
  currentLevelMinXp: number;
  nextLevelMinXp: number | null;
  xpInCurrentLevel: number;
  xpNeededForNextLevel: number;
  xpRemainingToNextLevel: number;
  progressPercent: number;
  behaviorStanding: StudentBehaviorStanding;
  behaviorStandingAr: string;
  behaviorStandingEn: string;
  presentOrLateCount: number;
  chargedAbsentCount: number;
  positiveBehaviorCount: number;
  negativeBehaviorCount: number;
  completedHomeworkCount: number;
}

export function levelFromXp(xp: number): StudentProgressionLevel {
  return avatarTierFromXp(xp);
}

export function frameIdToLevel(avatarId: StudentAvatarId): StudentProgressionLevel {
  return avatarIdToTier(avatarId);
}

export function normalizeManualOrLegacyFrame(
  rawAvatar?: StudentAvatarId | string | null
): StudentAvatarId | null {
  return normalizeManualAvatarId(rawAvatar);
}

export function getLevelDefinitionByFrame(
  avatarId?: StudentAvatarId | string | null
): StudentAvatarDefinition {
  const manual = normalizeManualAvatarId(avatarId);
  if (manual) {
    return STUDENT_AVATAR_DEFINITIONS[avatarIdToTier(manual)];
  }
  return STUDENT_AVATAR_DEFINITIONS[1];
}

export function computeProgressionSummaryFromRecords(
  studentId: string,
  attendanceRecords: Attendance[],
  behaviorLogs: StudentBehaviorLog[],
  homeworkAssignments: HomeworkAssignment[],
  cancelledSessionIds: Set<string>,
  bonusPoints: number = 0
): StudentProgressionSummary {
  let attendanceXp = 0;
  let behaviorXp = 0;
  let homeworkXp = 0;

  let presentOrLateCount = 0;
  let chargedAbsentCount = 0;
  let positiveBehaviorCount = 0;
  let negativeBehaviorCount = 0;
  let completedHomeworkCount = 0;

  for (let i = 0; i < attendanceRecords.length; i++) {
    const att = attendanceRecords[i];
    if (cancelledSessionIds.has(att.sessionId)) continue;

    const unitScale = Math.min(2, Math.max(1, Number(att.sessionUnits) || 1));

    if (att.status === 'present') {
      attendanceXp += Math.round(15 * unitScale);
      presentOrLateCount++;
    } else if (att.status === 'late') {
      attendanceXp += Math.round(8 * unitScale);
      presentOrLateCount++;
    } else if (
      att.status === 'absent_charged' ||
      (att.status === 'absent' && att.isCharged !== false)
    ) {
      attendanceXp -= 10;
      chargedAbsentCount++;
    }

    if (att.behaviorRating === 'excellent') {
      behaviorXp += 15;
      positiveBehaviorCount++;
    } else if (att.behaviorRating === 'very_good') {
      behaviorXp += 10;
      positiveBehaviorCount++;
    } else if (att.behaviorRating === 'good') {
      behaviorXp += 5;
    } else if (att.behaviorRating === 'needs_improvement') {
      behaviorXp -= 8;
      negativeBehaviorCount++;
    }

    if (att.homeworkRating === 'completed') {
      homeworkXp += 12;
      completedHomeworkCount++;
    } else if (att.homeworkRating === 'partially_completed') {
      homeworkXp += 6;
    } else if (att.homeworkRating === 'incomplete') {
      homeworkXp -= 5;
    } else if (att.homeworkRating === 'not_submitted') {
      homeworkXp -= 8;
    } else if (
      att.homeworkDone !== undefined &&
      (att.status === 'present' || att.status === 'late')
    ) {
      if (att.homeworkDone) {
        homeworkXp += 6;
        completedHomeworkCount++;
      } else {
        homeworkXp -= 4;
      }
    }
  }

  for (let i = 0; i < behaviorLogs.length; i++) {
    const log = behaviorLogs[i];
    const rawPts =
      log.points !== undefined && log.points !== null
        ? Number(log.points)
        : log.category === 'positive'
        ? 8
        : log.category === 'needs_improvement'
        ? -5
        : 0;

    behaviorXp += Math.round((isNaN(rawPts) ? 0 : rawPts) * 1.5);

    if (log.category === 'positive') {
      positiveBehaviorCount++;
    } else if (log.category === 'needs_improvement') {
      negativeBehaviorCount++;
    }
  }

  for (let i = 0; i < homeworkAssignments.length; i++) {
    const hw = homeworkAssignments[i];
    if (hw.status === 'COMPLETED') {
      const pct = Number(hw.percentage ?? hw.scorePercentage ?? 0);
      homeworkXp += 15 + (pct >= 85 ? 8 : 0);
      completedHomeworkCount++;
    } else if (hw.status === 'EXPIRED') {
      homeworkXp -= 6;
    }
  }

  const bonusXp = Math.round(Number(bonusPoints) || 0);
  const totalXp = Math.max(0, attendanceXp + behaviorXp + homeworkXp + bonusXp);
  const level = levelFromXp(totalXp);
  const frameDef = STUDENT_AVATAR_DEFINITIONS[level];

  const currentLevelMinXp = frameDef.minXp;
  const nextLevelMinXp = frameDef.nextLevelXp;
  const xpInCurrentLevel = Math.max(0, totalXp - currentLevelMinXp);
  const xpNeededForNextLevel =
    nextLevelMinXp !== null ? Math.max(1, nextLevelMinXp - currentLevelMinXp) : 0;
  const xpRemainingToNextLevel =
    nextLevelMinXp !== null ? Math.max(0, nextLevelMinXp - totalXp) : 0;
  const progressPercent =
    nextLevelMinXp !== null
      ? Math.min(100, Math.max(0, Math.round((xpInCurrentLevel / xpNeededForNextLevel) * 100)))
      : 100;

  const totalSessionsTracked = presentOrLateCount + chargedAbsentCount;
  const attendanceRate =
    totalSessionsTracked > 0 ? (presentOrLateCount / totalSessionsTracked) * 100 : 100;
  const netBehaviorSignals = positiveBehaviorCount - negativeBehaviorCount;

  let behaviorStanding: StudentBehaviorStanding = 'steady';
  if (
    (negativeBehaviorCount >= 2 && negativeBehaviorCount > positiveBehaviorCount) ||
    (chargedAbsentCount >= 3 && attendanceRate < 60)
  ) {
    behaviorStanding = 'needs_attention';
  } else if (
    (netBehaviorSignals >= 3 && negativeBehaviorCount === 0) ||
    (behaviorXp >= 45 && negativeBehaviorCount <= 1)
  ) {
    behaviorStanding = 'exemplary';
  } else if (
    netBehaviorSignals >= 1 ||
    (presentOrLateCount >= 2 && attendanceRate >= 85 && negativeBehaviorCount === 0)
  ) {
    behaviorStanding = 'positive';
  }

  return {
    studentId,
    level,
    frameId: frameDef.id,
    frameDef,
    isMaxLevel: frameDef.isMax,
    totalXp,
    attendanceXp,
    behaviorXp,
    homeworkXp,
    bonusXp,
    currentLevelMinXp,
    nextLevelMinXp,
    xpInCurrentLevel,
    xpNeededForNextLevel,
    xpRemainingToNextLevel,
    progressPercent,
    behaviorStanding,
    behaviorStandingAr: BEHAVIOR_STANDING_LABELS[behaviorStanding].ar,
    behaviorStandingEn: BEHAVIOR_STANDING_LABELS[behaviorStanding].en,
    presentOrLateCount,
    chargedAbsentCount,
    positiveBehaviorCount,
    negativeBehaviorCount,
    completedHomeworkCount,
  };
}

let cachedCacheToken = '';
let cachedProgressionMap = new Map<string, StudentProgressionSummary>();

function ensureProgressionCache(): Map<string, StudentProgressionSummary> {
  const rev = db.getDomainRevision();
  const students = db.getStudents();
  const userScope = students[0]?.userId || 'default';
  const token = `${rev}:${students.length}:${userScope}`;

  if (cachedCacheToken === token) {
    return cachedProgressionMap;
  }

  const allSessions: Session[] = db.getSessions();
  const cancelledSessionIds = new Set<string>();
  for (let i = 0; i < allSessions.length; i++) {
    if (allSessions[i].status === 'cancelled') {
      cancelledSessionIds.add(allSessions[i].id);
    }
  }

  const allAttendance = db.getAttendance();
  const attByStudent = new Map<string, Attendance[]>();
  for (let i = 0; i < allAttendance.length; i++) {
    const a = allAttendance[i];
    const arr = attByStudent.get(a.studentId);
    if (arr) arr.push(a);
    else attByStudent.set(a.studentId, [a]);
  }

  const allBehavior = db.getBehaviorLogs();
  const behByStudent = new Map<string, StudentBehaviorLog[]>();
  for (let i = 0; i < allBehavior.length; i++) {
    const b = allBehavior[i];
    const arr = behByStudent.get(b.studentId);
    if (arr) arr.push(b);
    else behByStudent.set(b.studentId, [b]);
  }

  const allHw = db.getHomeworkAssignments();
  const hwByStudent = new Map<string, HomeworkAssignment[]>();
  for (let i = 0; i < allHw.length; i++) {
    const h = allHw[i];
    const arr = hwByStudent.get(h.studentId);
    if (arr) arr.push(h);
    else hwByStudent.set(h.studentId, [h]);
  }

  const nextMap = new Map<string, StudentProgressionSummary>();
  for (let i = 0; i < students.length; i++) {
    const st = students[i];
    nextMap.set(
      st.id,
      computeProgressionSummaryFromRecords(
        st.id,
        attByStudent.get(st.id) || [],
        behByStudent.get(st.id) || [],
        hwByStudent.get(st.id) || [],
        cancelledSessionIds,
        st.levelBonusPoints || 0
      )
    );
  }

  cachedCacheToken = token;
  cachedProgressionMap = nextMap;
  return nextMap;
}

const DEFAULT_STARTER_PROGRESSION: StudentProgressionSummary =
  computeProgressionSummaryFromRecords('temp', [], [], [], new Set(), 0);

export function getStudentProgression(
  studentOrId?: { id?: string; levelBonusPoints?: number } | string | null
): StudentProgressionSummary {
  if (!studentOrId) return DEFAULT_STARTER_PROGRESSION;
  const id = typeof studentOrId === 'string' ? studentOrId : studentOrId.id;
  if (!id || id === 'temp') return DEFAULT_STARTER_PROGRESSION;

  const map = ensureProgressionCache();
  return map.get(id) || DEFAULT_STARTER_PROGRESSION;
}

export function resolveStudentLevelFrame(
  student?: {
    id?: string;
    avatarId?: 'auto' | StudentAvatarId | null;
    avatarMode?: 'auto' | 'manual';
    levelBonusPoints?: number;
  } | null,
  explicitAvatarProp?: 'auto' | StudentAvatarId | string | null
): StudentAvatarId {
  if (explicitAvatarProp && explicitAvatarProp !== 'auto') {
    const normalizedProp = normalizeManualAvatarId(explicitAvatarProp);
    if (normalizedProp) return normalizedProp;
  }

  if (student && student.avatarMode !== 'auto') {
    const manualStored = normalizeManualAvatarId(student.avatarId);
    if (manualStored) return manualStored;
  }

  return getStudentProgression(student).frameId;
}

export interface ResolvableAvatarStudent {
  id?: string;
  avatarId?: 'auto' | StudentAvatarId | null;
  avatarMode?: 'auto' | 'manual';
  levelBonusPoints?: number;
}

/**
 * Resolves the exact new StudentAvatarDefinition (1..12) for a student.
 * Manual selection overrides when avatarMode !== 'auto'; otherwise uses live XP progression (1..12).
 * Legacy old frame values are never carried over and resolve cleanly via live progression.
 */
export function resolveStudentAvatar(
  student?: ResolvableAvatarStudent | null,
  explicitAvatarProp?: 'auto' | StudentAvatarId | string | null
): StudentAvatarDefinition {
  if (
    explicitAvatarProp !== undefined &&
    explicitAvatarProp !== null &&
    explicitAvatarProp !== 'auto'
  ) {
    const manualFromProp = normalizeManualAvatarId(explicitAvatarProp);
    if (manualFromProp) {
      return STUDENT_AVATAR_DEFINITIONS[avatarIdToTier(manualFromProp)];
    }
  }

  if (student && student.avatarMode !== 'auto') {
    const manualStored = normalizeManualAvatarId(student.avatarId);
    if (manualStored) {
      return STUDENT_AVATAR_DEFINITIONS[avatarIdToTier(manualStored)];
    }
  }

  const prog = getStudentProgression(student);
  return STUDENT_AVATAR_DEFINITIONS[prog.level];
}

export function previewBehaviorPointsImpact(
  studentOrId: { id?: string } | string | null | undefined,
  rawPoints: number
): {
  xpDelta: number;
  projectedXp: number;
  currentLevel: StudentProgressionLevel;
  projectedLevel: StudentProgressionLevel;
  leveledUp: boolean;
  leveledDown: boolean;
  projectedFrameDef: StudentAvatarDefinition;
} {
  const current = getStudentProgression(studentOrId);
  const xpDelta = Math.round((Number(rawPoints) || 0) * 1.5);
  const projectedXp = Math.max(0, current.totalXp + xpDelta);
  const projectedLevel = levelFromXp(projectedXp);

  return {
    xpDelta,
    projectedXp,
    currentLevel: current.level,
    projectedLevel,
    leveledUp: projectedLevel > current.level,
    leveledDown: projectedLevel < current.level,
    projectedFrameDef: STUDENT_AVATAR_DEFINITIONS[projectedLevel],
  };
}

const PROGRESS_WIDTH_CLASSES: readonly string[] = [
  'w-0',
  'w-[5%]',
  'w-[10%]',
  'w-[15%]',
  'w-[20%]',
  'w-[25%]',
  'w-[30%]',
  'w-[35%]',
  'w-[40%]',
  'w-[45%]',
  'w-1/2',
  'w-[55%]',
  'w-[60%]',
  'w-[65%]',
  'w-[70%]',
  'w-3/4',
  'w-[80%]',
  'w-[85%]',
  'w-[90%]',
  'w-[95%]',
  'w-full',
];

export function getProgressWidthClass(percent: number): string {
  const clamped = Math.min(100, Math.max(0, Number(percent) || 0));
  if (clamped > 0 && clamped < 5) return 'w-[5%]';
  const bucket = Math.round(clamped / 5);
  return PROGRESS_WIDTH_CLASSES[bucket] || 'w-0';
}
