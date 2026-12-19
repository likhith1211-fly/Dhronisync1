import { doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { db, OperationType, handleFirestoreError } from '../firebase';
import {
  DoubtItem,
  ExamGoal,
  TimetableSlot,
  TopicProgress,
  UserProfile,
} from '../types';
import {
  getStoredDoubts,
  getStoredExamGoals,
  getStoredProfile,
  getStoredProgress,
  getStoredTimetable,
  getStreak,
  saveStoredDoubts,
  saveStoredExamGoals,
  saveStoredProfile,
  saveStoredProgress,
  saveStoredTimetable,
  StreakData,
} from './storage';
import { cleanId, loadAllAcademicRecords, saveAcademicRecord } from '../services/firestoreService';

const BACKUP_LOCAL_KEY = 'dhronisync4_backup_v1';
const MIGRATION_FLAG_PREFIX = 'dhronisync4_migrated_';

export interface LocalInventory {
  profile: UserProfile;
  progress: Record<string, TopicProgress>;
  doubts: DoubtItem[];
  examGoals: ExamGoal[];
  timetable: TimetableSlot[];
  streak: StreakData;
  completedTopicsCount: number;
  inProgressTopicsCount: number;
  notesCount: number;
  fingerprint: string;
}

function computeFingerprint(inv: Omit<LocalInventory, 'fingerprint'>): string {
  const raw = JSON.stringify({
    p: Object.keys(inv.progress).sort(),
    d: inv.doubts.length,
    e: inv.examGoals.length,
    t: inv.timetable.length,
    s: inv.streak.loggedDates?.length || 0,
    n: inv.profile.name,
    b: inv.profile.branch,
  });
  let hash = 0;
  for (let i = 0; i < raw.length; i++) {
    hash = (hash * 31 + raw.charCodeAt(i)) >>> 0;
  }
  return `mig_${hash.toString(16)}`;
}

export function inspectLocalStudyData(): LocalInventory {
  const profile = getStoredProfile();
  const progress = getStoredProgress();
  const doubts = getStoredDoubts();
  const examGoals = getStoredExamGoals();
  const timetable = getStoredTimetable(profile.branch);
  const streak = getStreak();

  const values = Object.values(progress);
  const completedTopicsCount = values.filter((v) => v.status === 'completed').length;
  const inProgressTopicsCount = values.filter((v) => v.status === 'in_progress').length;
  const notesCount = values.filter((v) => Boolean(v.notes && v.notes.trim())).length;

  const base = {
    profile,
    progress,
    doubts,
    examGoals,
    timetable,
    streak,
    completedTopicsCount,
    inProgressTopicsCount,
    notesCount,
  };

  return {
    ...base,
    fingerprint: computeFingerprint(base),
  };
}

export function hasPendingLocalMigration(uid: string): boolean {
  const inv = inspectLocalStudyData();
  const hasMeaningfulData =
    inv.completedTopicsCount > 0 ||
    inv.inProgressTopicsCount > 0 ||
    inv.notesCount > 0 ||
    inv.doubts.length > 2 ||
    Boolean(inv.profile.name.trim()) ||
    inv.streak.currentStreak > 0;

  if (!hasMeaningfulData) return false;
  const doneFingerprint = localStorage.getItem(`${MIGRATION_FLAG_PREFIX}${cleanId(uid)}`);
  return doneFingerprint !== inv.fingerprint;
}

export function createLocalRecoveryBackup(inv: LocalInventory): void {
  try {
    localStorage.setItem(
      BACKUP_LOCAL_KEY,
      JSON.stringify({
        createdAt: new Date().toISOString(),
        snapshot: inv,
      })
    );
  } catch (err) {
    console.warn('Could not save local pre-migration backup:', err);
  }
}

export function restoreLocalRecoveryBackup(): boolean {
  try {
    const raw = localStorage.getItem(BACKUP_LOCAL_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw) as { snapshot?: LocalInventory };
    if (!parsed.snapshot) return false;
    const s = parsed.snapshot;
    saveStoredProfile(s.profile);
    saveStoredProgress(s.progress);
    saveStoredDoubts(s.doubts);
    saveStoredExamGoals(s.examGoals);
    saveStoredTimetable(s.timetable);
    localStorage.setItem('vtu_tracker_streak_v3', JSON.stringify(s.streak));
    return true;
  } catch {
    return false;
  }
}

function mergeProgressMaps(
  localMap: Record<string, TopicProgress>,
  cloudMap: Record<string, TopicProgress>
): Record<string, TopicProgress> {
  const merged: Record<string, TopicProgress> = { ...cloudMap };
  for (const [subId, loc] of Object.entries(localMap)) {
    const cld = merged[subId];
    if (!cld) {
      merged[subId] = loc;
      continue;
    }
    const statusWeight = (s?: string) => (s === 'completed' ? 3 : s === 'in_progress' ? 2 : 1);
    const chosenStatus = statusWeight(loc.status) >= statusWeight(cld.status) ? loc.status : cld.status;
    merged[subId] = {
      ...cld,
      ...loc,
      status: chosenStatus,
      completedDate: loc.completedDate || cld.completedDate,
      teacherCompletedDate: loc.teacherCompletedDate || cld.teacherCompletedDate,
      timeSpentMinutes: Math.max(loc.timeSpentMinutes || 0, cld.timeSpentMinutes || 0),
      revisionsCompleted: Math.max(loc.revisionsCompleted || 0, cld.revisionsCompleted || 0),
      notes: loc.notes && loc.notes.length >= (cld.notes || '').length ? loc.notes : cld.notes,
      revisionDates:
        (loc.revisionDates?.length || 0) >= (cld.revisionDates?.length || 0)
          ? loc.revisionDates
          : cld.revisionDates,
    };
  }
  return merged;
}

export async function runCloudMigration(uid: string): Promise<LocalInventory> {
  const safeUid = cleanId(uid);
  const inv = inspectLocalStudyData();

  // 1. Always preserve a local backup before touching anything
  createLocalRecoveryBackup(inv);

  // 2. Store a recoverable cloud backup snapshot
  const backupId = cleanId(`bkp_${inv.fingerprint}`);
  const backupRef = doc(db, 'users', safeUid, 'backups', backupId);
  try {
    const existingBackup = await getDoc(backupRef);
    if (!existingBackup.exists()) {
      await setDoc(backupRef, {
        backupId,
        uid: safeUid,
        source: 'localStorage_v3',
        snapshot: {
          profile: inv.profile,
          completedTopicsCount: inv.completedTopicsCount,
          inProgressTopicsCount: inv.inProgressTopicsCount,
          doubtsCount: inv.doubts.length,
          examGoalsCount: inv.examGoals.length,
          streak: inv.streak,
        },
        createdAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${safeUid}/backups/${backupId}`);
  }

  // 3. Merge existing cloud records with local records so neither is lost
  const cloudRecords = await loadAllAcademicRecords(safeUid);
  const cloudProgress =
    (cloudRecords.progress?.items as Record<string, TopicProgress> | undefined) || {};
  const mergedProgress = mergeProgressMaps(inv.progress, cloudProgress);

  const cloudDoubts = (cloudRecords.doubts?.items as DoubtItem[] | undefined) || [];
  const doubtMap = new Map<string, DoubtItem>();
  [...cloudDoubts, ...inv.doubts].forEach((d) => doubtMap.set(d.id, d));
  const mergedDoubts = Array.from(doubtMap.values());

  const cloudGoals = (cloudRecords.examGoals?.items as ExamGoal[] | undefined) || [];
  const goalMap = new Map<string, ExamGoal>();
  [...cloudGoals, ...inv.examGoals].forEach((g) => goalMap.set(g.id, g));
  const mergedGoals = Array.from(goalMap.values());

  const cloudTimetable = (cloudRecords.timetable?.slots as TimetableSlot[] | undefined) || [];
  const slotMap = new Map<string, TimetableSlot>();
  [...cloudTimetable, ...inv.timetable].forEach((s) => slotMap.set(s.id, s));
  const mergedTimetable = Array.from(slotMap.values());

  const cloudStreak = (cloudRecords.streak as unknown as StreakData | undefined) || {
    currentStreak: 0,
    loggedDates: [],
  };
  const mergedLoggedDates = Array.from(
    new Set([...(cloudStreak.loggedDates || []), ...(inv.streak.loggedDates || [])])
  ).sort();
  const mergedStreak: StreakData = {
    currentStreak: Math.max(cloudStreak.currentStreak || 0, inv.streak.currentStreak || 0, mergedLoggedDates.length),
    startDate: inv.streak.startDate || cloudStreak.startDate,
    lastDate: inv.streak.lastDate || cloudStreak.lastDate,
    loggedDates: mergedLoggedDates,
  };

  await Promise.all([
    saveAcademicRecord(safeUid, 'progress', { items: mergedProgress }),
    saveAcademicRecord(safeUid, 'doubts', { items: mergedDoubts }),
    saveAcademicRecord(safeUid, 'examGoals', { items: mergedGoals }),
    saveAcademicRecord(safeUid, 'timetable', { slots: mergedTimetable }),
    saveAcademicRecord(safeUid, 'streak', mergedStreak as unknown as Record<string, unknown>),
  ]);

  // Keep localStorage synced with merged state (never wiped)
  saveStoredProgress(mergedProgress);
  saveStoredDoubts(mergedDoubts);
  saveStoredExamGoals(mergedGoals);
  saveStoredTimetable(mergedTimetable);
  localStorage.setItem('vtu_tracker_streak_v3', JSON.stringify(mergedStreak));

  try {
    await updateDoc(doc(db, 'users', safeUid), {
      ...(inv.profile.name.trim() ? { displayName: inv.profile.name.trim().slice(0, 120) } : {}),
      ...(inv.profile.usn.trim() ? { usn: inv.profile.usn.trim().slice(0, 32) } : {}),
      branch: inv.profile.branch,
      activeSemester: inv.profile.activeSemester,
      dailyGoalMinutes: inv.profile.dailyGoalMinutes,
      migrationCompleted: true,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${safeUid}`);
  }

  localStorage.setItem(`${MIGRATION_FLAG_PREFIX}${safeUid}`, inv.fingerprint);

  return {
    ...inv,
    progress: mergedProgress,
    doubts: mergedDoubts,
    examGoals: mergedGoals,
    timetable: mergedTimetable,
    streak: mergedStreak,
  };
}
