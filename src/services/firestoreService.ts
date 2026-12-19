import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  onSnapshot,
  query,
  where,
  orderBy,
  limit,
  serverTimestamp,
  writeBatch,
  Unsubscribe,
} from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { auth, db, storage, OperationType, handleFirestoreError } from '../firebase';
import {
  AllowedBranch,
  AssignmentSubmission,
  AuditLogEntry,
  Classroom,
  ClassroomAnnouncement,
  ClassroomAssignment,
  ClassroomDiscussion,
  ClassroomInvite,
  ClassroomMaterial,
  ClassroomMember,
  ContentReport,
  FileAttachment,
  InstitutionConfig,
  NotificationLogEntry,
  NotificationPreferences,
  PlatformUser,
  Subject,
  SyllabusTemplate,
  TeacherApplication,
  TeachingLogEntry,
  TimetableImageEntry,
  UserNotification,
} from '../types';

export function cleanId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
}

export function generateId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return cleanId(`${prefix}_${Date.now()}_${rand}`);
}

export function generateJoinCode(subjectCode: string): string {
  const base = subjectCode.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 6) || 'AIT';
  const suffix = Math.random().toString(36).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);
  return `${base}-${suffix}`.slice(0, 20);
}

// ==========================================
// FIREBASE STORAGE FILE UPLOAD
// ==========================================

export async function uploadPlatformFile(
  storageFolder: string,
  file: File
): Promise<FileAttachment> {
  if (file.size > 15 * 1024 * 1024) {
    throw new Error('File size must be 15 MB or smaller.');
  }
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 120);
  const storagePath = `${storageFolder}/${Date.now()}_${safeName}`;
  const fileRef = ref(storage, storagePath);
  await uploadBytes(fileRef, file);
  const url = await getDownloadURL(fileRef);
  return {
    name: file.name.slice(0, 160),
    url,
    storagePath,
    sizeBytes: file.size,
    mimeType: file.type || 'application/octet-stream',
  };
}

// ==========================================
// INSTITUTION & SYLLABUS CONFIG
// ==========================================

export async function fetchInstitutionConfig(): Promise<InstitutionConfig | null> {
  const path = 'institutions/ait-chikkamagaluru';
  try {
    const snap = await getDoc(doc(db, 'institutions', 'ait-chikkamagaluru'));
    return snap.exists() ? (snap.data() as InstitutionConfig) : null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function saveInstitutionConfig(
  config: Partial<InstitutionConfig>,
  actorUid: string
): Promise<void> {
  const path = 'institutions/ait-chikkamagaluru';
  try {
    const refDoc = doc(db, 'institutions', 'ait-chikkamagaluru');
    const existing = await getDoc(refDoc);
    const payload = {
      institutionId: 'ait-chikkamagaluru',
      name: (config.name || 'Adichunchanagiri Institute of Technology').slice(0, 160),
      shortName: (config.shortName || 'AIT').slice(0, 40),
      location: (config.location || 'Chikkamagaluru, Karnataka').slice(0, 160),
      academicScheme: (config.academicScheme || 'VTU 2025-2026 Scheme').slice(0, 80),
      allowedBranches: (config.allowedBranches || ['AI/ML', 'CSE-A', 'CSE-B']).slice(0, 10),
      allowTeacherRegistration: config.allowTeacherRegistration ?? true,
      maintenanceMode: config.maintenanceMode ?? false,
      updatedByUid: actorUid,
      updatedAt: serverTimestamp(),
    };
    if (existing.exists()) {
      await updateDoc(refDoc, payload);
    } else {
      await setDoc(refDoc, payload);
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function fetchSyllabusTemplates(): Promise<SyllabusTemplate[]> {
  const path = 'syllabusTemplates';
  try {
    const q = query(collection(db, path), limit(10));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as SyllabusTemplate);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function saveSyllabusTemplate(
  schemeId: string,
  name: string,
  semester: 1 | 2,
  subjects: Subject[],
  actorUid: string
): Promise<void> {
  const safeId = cleanId(schemeId);
  const path = `syllabusTemplates/${safeId}`;
  try {
    await setDoc(doc(db, 'syllabusTemplates', safeId), {
      schemeId: safeId,
      name: name.slice(0, 160),
      semester,
      subjects: subjects.slice(0, 20),
      updatedByUid: actorUid,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

// ==========================================
// PERSONAL ACADEMIC CLOUD SYNC
// ==========================================

export async function saveAcademicRecord(
  uid: string,
  recordId: 'progress' | 'doubts' | 'examGoals' | 'timetable' | 'timetableImages' | 'streak' | 'sgpa',
  payload: Record<string, unknown>
): Promise<void> {
  const safeUid = cleanId(uid);
  const path = `users/${safeUid}/academic/${recordId}`;
  try {
    await setDoc(doc(db, 'users', safeUid, 'academic', recordId), {
      recordId,
      uid: safeUid,
      payload,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function loadAllAcademicRecords(
  uid: string
): Promise<Record<string, Record<string, unknown>>> {
  const safeUid = cleanId(uid);
  const path = `users/${safeUid}/academic`;
  try {
    const snap = await getDocs(query(collection(db, 'users', safeUid, 'academic'), limit(20)));
    const result: Record<string, Record<string, unknown>> = {};
    snap.forEach((docSnap) => {
      const data = docSnap.data() as { recordId?: string; payload?: Record<string, unknown> };
      if (data.recordId && data.payload) {
        result[data.recordId] = data.payload;
      }
    });
    return result;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function updateOwnUserProfileCloud(
  uid: string,
  updates: Partial<Pick<PlatformUser, 'displayName' | 'branch' | 'usn' | 'division' | 'college' | 'activeSemester' | 'dailyGoalMinutes'>>
): Promise<void> {
  const safeUid = cleanId(uid);
  const path = `users/${safeUid}`;
  try {
    await updateDoc(doc(db, 'users', safeUid), {
      ...(updates.displayName !== undefined ? { displayName: updates.displayName.slice(0, 120) } : {}),
      ...(updates.branch !== undefined ? { branch: updates.branch } : {}),
      ...(updates.usn !== undefined ? { usn: updates.usn.slice(0, 32) } : {}),
      ...(updates.division !== undefined ? { division: updates.division.slice(0, 80) } : {}),
      ...(updates.college !== undefined ? { college: updates.college.slice(0, 160) } : {}),
      ...(updates.activeSemester !== undefined ? { activeSemester: updates.activeSemester } : {}),
      ...(updates.dailyGoalMinutes !== undefined ? { dailyGoalMinutes: updates.dailyGoalMinutes } : {}),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function updateNotificationPreferences(
  uid: string,
  prefs: NotificationPreferences,
  phone?: string
): Promise<void> {
  const safeUid = cleanId(uid);
  const path = `users/${safeUid}/private/info`;
  try {
    await updateDoc(doc(db, 'users', safeUid, 'private', 'info'), {
      notificationPreferences: prefs,
      ...(phone !== undefined ? { phone: phone.slice(0, 32) } : {}),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

// ==========================================
// CLASSROOMS & ENROLLMENT
// ==========================================

export async function createClassroom(params: {
  name: string;
  subjectCode: string;
  subjectName: string;
  semester: 1 | 2;
  section: AllowedBranch;
  teacherUid: string;
  teacherName: string;
  description?: string;
}): Promise<Classroom> {
  const classroomId = generateId('cls');
  const joinCode = generateJoinCode(params.subjectCode);
  const teacherUid = cleanId(params.teacherUid);

  const classroomData: Classroom = {
    classroomId,
    institutionId: 'ait-chikkamagaluru',
    name: params.name.trim().slice(0, 160),
    subjectCode: params.subjectCode.trim().toUpperCase().slice(0, 32),
    subjectName: params.subjectName.trim().slice(0, 160),
    semester: params.semester,
    section: params.section,
    teacherUid,
    teacherName: params.teacherName.trim().slice(0, 120),
    joinCode,
    description: (params.description || '').trim().slice(0, 1000),
    archived: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const inviteData: ClassroomInvite = {
    joinCode,
    classroomId,
    classroomName: classroomData.name,
    subjectName: classroomData.subjectName,
    section: classroomData.section,
    semester: classroomData.semester,
    teacherUid,
    isActive: true,
    createdAt: serverTimestamp(),
  };

  const memberData: ClassroomMember = {
    uid: teacherUid,
    classroomId,
    displayName: classroomData.teacherName,
    role: 'teacher',
    status: 'active',
    joinedAt: serverTimestamp(),
  };

  const batch = writeBatch(db);
  batch.set(doc(db, 'classrooms', classroomId), classroomData);
  batch.set(doc(db, 'classroomInvites', joinCode), inviteData);
  batch.set(doc(db, 'classrooms', classroomId, 'members', teacherUid), memberData);

  try {
    await batch.commit();
    return classroomData;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `classrooms/${classroomId}`);
  }
}

export async function joinClassroomByCode(
  rawCode: string,
  user: PlatformUser
): Promise<Classroom> {
  const code = rawCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  if (code.length < 4 || code.length > 20) {
    throw new Error('Enter a valid classroom code (4–20 characters).');
  }

  let inviteSnap;
  try {
    inviteSnap = await getDoc(doc(db, 'classroomInvites', code));
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `classroomInvites/${code}`);
  }

  if (!inviteSnap.exists() || !inviteSnap.data()?.isActive) {
    throw new Error('Classroom code was not found or is no longer active.');
  }

  const invite = inviteSnap.data() as ClassroomInvite;
  const classroomId = cleanId(invite.classroomId);
  const uid = cleanId(user.uid);

  const memberRef = doc(db, 'classrooms', classroomId, 'members', uid);
  try {
    await setDoc(memberRef, {
      uid,
      classroomId,
      displayName: user.displayName.slice(0, 120),
      usn: (user.usn || '').slice(0, 32),
      role: 'student',
      status: 'active',
      joinCode: code,
      joinedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `classrooms/${classroomId}/members/${uid}`);
  }

  // Track joined classroom ID inside user's own academic doc for fast direct lookup
  const enrolledRef = doc(db, 'users', uid, 'academic', 'enrolledClassrooms');
  try {
    const enrolledSnap = await getDoc(enrolledRef);
    const existingIds: string[] = enrolledSnap.exists()
      ? Array.isArray(enrolledSnap.data()?.payload?.classroomIds)
        ? enrolledSnap.data().payload.classroomIds
        : []
      : [];
    const nextIds = Array.from(new Set([...existingIds, classroomId])).slice(0, 50);
    await setDoc(enrolledRef, {
      recordId: 'enrolledClassrooms',
      uid,
      payload: { classroomIds: nextIds },
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-fatal cache update
  }

  try {
    const clsSnap = await getDoc(doc(db, 'classrooms', classroomId));
    if (!clsSnap.exists()) {
      throw new Error('Classroom record could not be loaded.');
    }
    return clsSnap.data() as Classroom;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `classrooms/${classroomId}`);
  }
}

export async function loadUserClassrooms(user: PlatformUser, isAdmin: boolean): Promise<Classroom[]> {
  const uid = cleanId(user.uid);
  const map = new Map<string, Classroom>();

  if (isAdmin) {
    try {
      const snap = await getDocs(query(collection(db, 'classrooms'), orderBy('createdAt', 'desc'), limit(50)));
      snap.forEach((d) => {
        const cls = d.data() as Classroom;
        map.set(cls.classroomId, cls);
      });
      return Array.from(map.values());
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'classrooms');
    }
  }

  if (user.role === 'teacher') {
    try {
      const snap = await getDocs(
        query(collection(db, 'classrooms'), where('teacherUid', '==', uid), limit(30))
      );
      snap.forEach((d) => {
        const cls = d.data() as Classroom;
        map.set(cls.classroomId, cls);
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'classrooms');
    }
  }

  // Load any classrooms referenced in user's enrolledClassrooms list
  try {
    const enrolledSnap = await getDoc(doc(db, 'users', uid, 'academic', 'enrolledClassrooms'));
    const ids: string[] = enrolledSnap.exists()
      ? Array.isArray(enrolledSnap.data()?.payload?.classroomIds)
        ? enrolledSnap.data().payload.classroomIds
        : []
      : [];

    await Promise.all(
      ids.slice(0, 30).map(async (cid) => {
        const safeCid = cleanId(cid);
        if (map.has(safeCid)) return;
        try {
          const clsSnap = await getDoc(doc(db, 'classrooms', safeCid));
          if (clsSnap.exists()) {
            map.set(safeCid, clsSnap.data() as Classroom);
          }
        } catch {
          // Membership might have been removed; skip gracefully
        }
      })
    );
  } catch {
    // No enrolledClassrooms record yet
  }

  // Also load active classrooms matching student's section
  if (user.role === 'student') {
    try {
      const snap = await getDocs(
        query(
          collection(db, 'classrooms'),
          where('section', '==', user.branch),
          where('archived', '==', false),
          limit(25)
        )
      );
      for (const d of snap.docs) {
        const cls = d.data() as Classroom;
        // Verify active membership before adding
        try {
          const memSnap = await getDoc(doc(db, 'classrooms', cls.classroomId, 'members', uid));
          if (memSnap.exists() && memSnap.data()?.status === 'active') {
            map.set(cls.classroomId, cls);
          }
        } catch {
          // Not enrolled yet
        }
      }
    } catch {
      // Section filter fallback handled above
    }
  }

  return Array.from(map.values());
}

// ==========================================
// REAL-TIME CLASSROOM SUBSCRIPTIONS
// ==========================================

export function subscribeClassroomMembers(
  classroomId: string,
  onData: (members: ClassroomMember[]) => void
): Unsubscribe {
  const safeId = cleanId(classroomId);
  const path = `classrooms/${safeId}/members`;
  return onSnapshot(
    query(collection(db, 'classrooms', safeId, 'members'), limit(100)),
    (snap) => {
      onData(snap.docs.map((d) => d.data() as ClassroomMember));
    },
    (err) => handleFirestoreError(err, OperationType.LIST, path)
  );
}

export function subscribeAnnouncements(
  classroomId: string,
  onData: (items: ClassroomAnnouncement[]) => void
): Unsubscribe {
  const safeId = cleanId(classroomId);
  const path = `classrooms/${safeId}/announcements`;
  return onSnapshot(
    query(collection(db, 'classrooms', safeId, 'announcements'), orderBy('createdAt', 'desc'), limit(40)),
    (snap) => {
      onData(snap.docs.map((d) => d.data() as ClassroomAnnouncement));
    },
    (err) => handleFirestoreError(err, OperationType.LIST, path)
  );
}

export function subscribeAssignments(
  classroomId: string,
  onData: (items: ClassroomAssignment[]) => void
): Unsubscribe {
  const safeId = cleanId(classroomId);
  const path = `classrooms/${safeId}/assignments`;
  return onSnapshot(
    query(collection(db, 'classrooms', safeId, 'assignments'), orderBy('createdAt', 'desc'), limit(40)),
    (snap) => {
      onData(snap.docs.map((d) => d.data() as ClassroomAssignment));
    },
    (err) => handleFirestoreError(err, OperationType.LIST, path)
  );
}

export function subscribeMaterials(
  classroomId: string,
  onData: (items: ClassroomMaterial[]) => void
): Unsubscribe {
  const safeId = cleanId(classroomId);
  const path = `classrooms/${safeId}/materials`;
  return onSnapshot(
    query(collection(db, 'classrooms', safeId, 'materials'), orderBy('createdAt', 'desc'), limit(50)),
    (snap) => {
      onData(snap.docs.map((d) => d.data() as ClassroomMaterial));
    },
    (err) => handleFirestoreError(err, OperationType.LIST, path)
  );
}

export function subscribeDiscussions(
  classroomId: string,
  onData: (items: ClassroomDiscussion[]) => void
): Unsubscribe {
  const safeId = cleanId(classroomId);
  const path = `classrooms/${safeId}/discussions`;
  return onSnapshot(
    query(collection(db, 'classrooms', safeId, 'discussions'), orderBy('createdAt', 'asc'), limit(80)),
    (snap) => {
      onData(snap.docs.map((d) => d.data() as ClassroomDiscussion));
    },
    (err) => handleFirestoreError(err, OperationType.LIST, path)
  );
}

export function subscribeTeachingLogs(
  classroomId: string,
  onData: (items: TeachingLogEntry[]) => void
): Unsubscribe {
  const safeId = cleanId(classroomId);
  const path = `classrooms/${safeId}/teachingLogs`;
  return onSnapshot(
    query(collection(db, 'classrooms', safeId, 'teachingLogs'), orderBy('dateTaught', 'desc'), limit(60)),
    (snap) => {
      onData(snap.docs.map((d) => d.data() as TeachingLogEntry));
    },
    (err) => handleFirestoreError(err, OperationType.LIST, path)
  );
}

export function subscribeUserNotifications(
  uid: string,
  onData: (items: UserNotification[]) => void
): Unsubscribe {
  const safeUid = cleanId(uid);
  const path = `users/${safeUid}/notifications`;
  return onSnapshot(
    query(collection(db, 'users', safeUid, 'notifications'), orderBy('createdAt', 'desc'), limit(40)),
    (snap) => {
      onData(snap.docs.map((d) => d.data() as UserNotification));
    },
    (err) => handleFirestoreError(err, OperationType.LIST, path)
  );
}

// ==========================================
// CLASSROOM ACTIONS & NOTIFICATIONS FAN-OUT
// ==========================================

async function notifyClassroomMembers(params: {
  classroomId: string;
  actorUid: string;
  type: UserNotification['type'];
  title: string;
  body: string;
  members: ClassroomMember[];
  dedupeKey: string;
}) {
  const activeStudents = params.members.filter(
    (m) => m.status === 'active' && m.uid !== params.actorUid
  );
  if (activeStudents.length === 0) return;

  const batch = writeBatch(db);
  for (const m of activeStudents.slice(0, 80)) {
    const notifId = generateId('ntf');
    batch.set(doc(db, 'users', m.uid, 'notifications', notifId), {
      notificationId: notifId,
      uid: m.uid,
      type: params.type,
      title: params.title.slice(0, 160),
      body: params.body.slice(0, 1000),
      classroomId: params.classroomId,
      linkTab: 'classrooms',
      read: false,
      createdAt: serverTimestamp(),
    });
  }

  const logId = generateId('nlog');
  batch.set(doc(db, 'notificationLogs', logId), {
    logId,
    actorUid: params.actorUid,
    classroomId: params.classroomId,
    type: params.type,
    channel: 'in_app',
    status: 'sent',
    attempts: 1,
    dedupeKey: params.dedupeKey.slice(0, 160),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `notificationLogs/${logId}`);
  }

  // Trigger optional server email relay check & record truthful status
  try {
    const token = await auth.currentUser?.getIdToken();
    if (!token) return;
    const resp = await fetch('/api/notifications/dispatch', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        type: params.type,
        title: params.title,
        message: params.body,
        classroomId: params.classroomId,
        dedupeKey: params.dedupeKey,
        recipients: [],
      }),
    });
    const result = (await resp.json().catch(() => null)) as {
      emailStatus?: 'sent' | 'skipped' | 'failed';
      attempts?: number;
      error?: string;
    } | null;

    if (result?.emailStatus) {
      const emailLogId = generateId('elog');
      await setDoc(doc(db, 'notificationLogs', emailLogId), {
        logId: emailLogId,
        actorUid: params.actorUid,
        classroomId: params.classroomId,
        type: params.type,
        channel: 'email',
        status: result.emailStatus,
        attempts: result.attempts ?? 0,
        ...(result.error ? { errorMessage: result.error.slice(0, 500) } : {}),
        dedupeKey: `${params.dedupeKey}_email`.slice(0, 160),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch {
    // Email check is best-effort after in-app persistence
  }
}

export async function publishAnnouncement(params: {
  classroomId: string;
  authorUid: string;
  authorName: string;
  title: string;
  body: string;
  pinned?: boolean;
  attachments?: FileAttachment[];
  members: ClassroomMember[];
}): Promise<void> {
  const safeCid = cleanId(params.classroomId);
  const announcementId = generateId('ann');
  const path = `classrooms/${safeCid}/announcements/${announcementId}`;

  try {
    await setDoc(doc(db, 'classrooms', safeCid, 'announcements', announcementId), {
      announcementId,
      classroomId: safeCid,
      authorUid: cleanId(params.authorUid),
      authorName: params.authorName.slice(0, 120),
      title: params.title.trim().slice(0, 200),
      body: params.body.trim().slice(0, 4000),
      pinned: Boolean(params.pinned),
      attachments: (params.attachments || []).slice(0, 5),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }

  await notifyClassroomMembers({
    classroomId: safeCid,
    actorUid: cleanId(params.authorUid),
    type: 'announcement',
    title: `Announcement: ${params.title.trim()}`,
    body: params.body.trim().slice(0, 240),
    members: params.members,
    dedupeKey: `ann_${safeCid}_${announcementId}`,
  });
}

export async function createAssignment(params: {
  classroomId: string;
  authorUid: string;
  authorName: string;
  title: string;
  instructions?: string;
  dueAt: string;
  maxMarks: number;
  attachments?: FileAttachment[];
  members: ClassroomMember[];
}): Promise<void> {
  const safeCid = cleanId(params.classroomId);
  const assignmentId = generateId('asg');
  const path = `classrooms/${safeCid}/assignments/${assignmentId}`;

  try {
    await setDoc(doc(db, 'classrooms', safeCid, 'assignments', assignmentId), {
      assignmentId,
      classroomId: safeCid,
      authorUid: cleanId(params.authorUid),
      authorName: params.authorName.slice(0, 120),
      title: params.title.trim().slice(0, 200),
      instructions: (params.instructions || '').trim().slice(0, 5000),
      dueAt: params.dueAt.slice(0, 40),
      maxMarks: Math.max(1, Math.min(1000, Number(params.maxMarks) || 25)),
      attachments: (params.attachments || []).slice(0, 5),
      status: 'active',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }

  await notifyClassroomMembers({
    classroomId: safeCid,
    actorUid: cleanId(params.authorUid),
    type: 'assignment',
    title: `New Assignment: ${params.title.trim()}`,
    body: `Due ${params.dueAt} · Max Marks: ${params.maxMarks}`,
    members: params.members,
    dedupeKey: `asg_${safeCid}_${assignmentId}`,
  });
}

export async function updateAssignmentStatus(
  classroomId: string,
  assignmentId: string,
  status: 'active' | 'cancelled'
): Promise<void> {
  const safeCid = cleanId(classroomId);
  const safeAid = cleanId(assignmentId);
  const path = `classrooms/${safeCid}/assignments/${safeAid}`;
  try {
    await updateDoc(doc(db, 'classrooms', safeCid, 'assignments', safeAid), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function submitAssignment(params: {
  classroomId: string;
  assignmentId: string;
  uid: string;
  studentName: string;
  studentUsn?: string;
  submissionText: string;
  attachments?: FileAttachment[];
  isResubmit?: boolean;
}): Promise<void> {
  const safeCid = cleanId(params.classroomId);
  const safeAid = cleanId(params.assignmentId);
  const safeUid = cleanId(params.uid);
  const path = `classrooms/${safeCid}/assignments/${safeAid}/submissions/${safeUid}`;

  try {
    const existing = await getDoc(doc(db, 'classrooms', safeCid, 'assignments', safeAid, 'submissions', safeUid));
    if (existing.exists()) {
      await updateDoc(doc(db, 'classrooms', safeCid, 'assignments', safeAid, 'submissions', safeUid), {
        submissionText: params.submissionText.trim().slice(0, 5000),
        attachments: (params.attachments || []).slice(0, 5),
        status: 'resubmitted',
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'classrooms', safeCid, 'assignments', safeAid, 'submissions', safeUid), {
        uid: safeUid,
        classroomId: safeCid,
        assignmentId: safeAid,
        studentName: params.studentName.slice(0, 120),
        studentUsn: (params.studentUsn || '').slice(0, 32),
        submissionText: params.submissionText.trim().slice(0, 5000),
        attachments: (params.attachments || []).slice(0, 5),
        status: 'submitted',
        submittedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function fetchAssignmentSubmissions(
  classroomId: string,
  assignmentId: string
): Promise<AssignmentSubmission[]> {
  const safeCid = cleanId(classroomId);
  const safeAid = cleanId(assignmentId);
  const path = `classrooms/${safeCid}/assignments/${safeAid}/submissions`;
  try {
    const snap = await getDocs(query(collection(db, 'classrooms', safeCid, 'assignments', safeAid, 'submissions'), limit(100)));
    return snap.docs.map((d) => d.data() as AssignmentSubmission);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function fetchOwnSubmission(
  classroomId: string,
  assignmentId: string,
  uid: string
): Promise<AssignmentSubmission | null> {
  const safeCid = cleanId(classroomId);
  const safeAid = cleanId(assignmentId);
  const safeUid = cleanId(uid);
  const path = `classrooms/${safeCid}/assignments/${safeAid}/submissions/${safeUid}`;
  try {
    const snap = await getDoc(doc(db, 'classrooms', safeCid, 'assignments', safeAid, 'submissions', safeUid));
    return snap.exists() ? (snap.data() as AssignmentSubmission) : null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function gradeAssignmentSubmission(params: {
  classroomId: string;
  assignmentId: string;
  studentUid: string;
  graderUid: string;
  marks: number;
  feedback: string;
  assignmentTitle: string;
}): Promise<void> {
  const safeCid = cleanId(params.classroomId);
  const safeAid = cleanId(params.assignmentId);
  const safeStudent = cleanId(params.studentUid);
  const path = `classrooms/${safeCid}/assignments/${safeAid}/submissions/${safeStudent}`;

  try {
    await updateDoc(doc(db, 'classrooms', safeCid, 'assignments', safeAid, 'submissions', safeStudent), {
      marks: Number(params.marks),
      feedback: params.feedback.trim().slice(0, 2000),
      gradedByUid: cleanId(params.graderUid),
      status: 'graded',
      updatedAt: serverTimestamp(),
    });

    const notifId = generateId('ntf');
    await setDoc(doc(db, 'users', safeStudent, 'notifications', notifId), {
      notificationId: notifId,
      uid: safeStudent,
      type: 'feedback',
      title: `Graded: ${params.assignmentTitle.slice(0, 100)}`,
      body: `Score: ${params.marks} · ${params.feedback.trim().slice(0, 200) || 'Feedback available in Classroom.'}`,
      classroomId: safeCid,
      linkTab: 'classrooms',
      read: false,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function publishMaterial(params: {
  classroomId: string;
  authorUid: string;
  authorName: string;
  title: string;
  description?: string;
  materialType: 'document' | 'link' | 'notes';
  url?: string;
  storagePath?: string;
  fileName?: string;
  moduleTag?: string;
  members: ClassroomMember[];
}): Promise<void> {
  const safeCid = cleanId(params.classroomId);
  const materialId = generateId('mat');
  const path = `classrooms/${safeCid}/materials/${materialId}`;

  try {
    await setDoc(doc(db, 'classrooms', safeCid, 'materials', materialId), {
      materialId,
      classroomId: safeCid,
      authorUid: cleanId(params.authorUid),
      authorName: params.authorName.slice(0, 120),
      title: params.title.trim().slice(0, 200),
      description: (params.description || '').trim().slice(0, 2000),
      materialType: params.materialType,
      url: (params.url || '').trim().slice(0, 1000),
      storagePath: (params.storagePath || '').slice(0, 400),
      fileName: (params.fileName || '').slice(0, 200),
      moduleTag: (params.moduleTag || '').slice(0, 64),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }

  await notifyClassroomMembers({
    classroomId: safeCid,
    actorUid: cleanId(params.authorUid),
    type: 'material',
    title: `Study Material: ${params.title.trim()}`,
    body: params.moduleTag ? `Module: ${params.moduleTag}` : 'New reference resource uploaded.',
    members: params.members,
    dedupeKey: `mat_${safeCid}_${materialId}`,
  });
}

export async function postDiscussionMessage(params: {
  classroomId: string;
  authorUid: string;
  authorName: string;
  authorRole: 'student' | 'teacher' | 'admin';
  message: string;
}): Promise<void> {
  const safeCid = cleanId(params.classroomId);
  const discussionId = generateId('dsc');
  const path = `classrooms/${safeCid}/discussions/${discussionId}`;

  try {
    await setDoc(doc(db, 'classrooms', safeCid, 'discussions', discussionId), {
      discussionId,
      classroomId: safeCid,
      authorUid: cleanId(params.authorUid),
      authorName: params.authorName.slice(0, 120),
      authorRole: params.authorRole,
      message: params.message.trim().slice(0, 2000),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function addTeachingLogEntry(params: {
  classroomId: string;
  authorUid: string;
  authorName: string;
  subjectName: string;
  moduleTitle: string;
  topicTaught: string;
  dateTaught: string;
  notes?: string;
}): Promise<void> {
  const safeCid = cleanId(params.classroomId);
  const logId = generateId('tlog');
  const path = `classrooms/${safeCid}/teachingLogs/${logId}`;

  try {
    await setDoc(doc(db, 'classrooms', safeCid, 'teachingLogs', logId), {
      logId,
      classroomId: safeCid,
      authorUid: cleanId(params.authorUid),
      authorName: params.authorName.slice(0, 120),
      subjectName: params.subjectName.trim().slice(0, 160),
      moduleTitle: params.moduleTitle.trim().slice(0, 160),
      topicTaught: params.topicTaught.trim().slice(0, 300),
      dateTaught: params.dateTaught.slice(0, 32),
      notes: (params.notes || '').trim().slice(0, 2000),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function sendClassroomReminder(params: {
  classroomId: string;
  actorUid: string;
  title: string;
  body: string;
  members: ClassroomMember[];
}): Promise<void> {
  await notifyClassroomMembers({
    classroomId: cleanId(params.classroomId),
    actorUid: cleanId(params.actorUid),
    type: 'reminder',
    title: params.title,
    body: params.body,
    members: params.members,
    dedupeKey: `rem_${params.classroomId}_${Date.now()}`,
  });
}

// ==========================================
// NOTIFICATIONS & DEVICE TOKENS
// ==========================================

export async function markNotificationRead(uid: string, notificationId: string): Promise<void> {
  const safeUid = cleanId(uid);
  const safeNid = cleanId(notificationId);
  const path = `users/${safeUid}/notifications/${safeNid}`;
  try {
    await updateDoc(doc(db, 'users', safeUid, 'notifications', safeNid), { read: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function savePushDeviceToken(
  uid: string,
  deviceId: string,
  token: string,
  browserLabel: string
): Promise<void> {
  const safeUid = cleanId(uid);
  const safeDid = cleanId(deviceId);
  const path = `users/${safeUid}/devices/${safeDid}`;
  try {
    await setDoc(doc(db, 'users', safeUid, 'devices', safeDid), {
      deviceId: safeDid,
      uid: safeUid,
      token: token.slice(0, 512),
      browserLabel: browserLabel.slice(0, 120),
      pushEnabled: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function disablePushDeviceToken(uid: string, deviceId: string): Promise<void> {
  const safeUid = cleanId(uid);
  const safeDid = cleanId(deviceId);
  const path = `users/${safeUid}/devices/${safeDid}`;
  try {
    await updateDoc(doc(db, 'users', safeUid, 'devices', safeDid), {
      pushEnabled: false,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

// ==========================================
// CONTENT REPORTING & ADMIN CONSOLE
// ==========================================

export async function submitContentReport(params: {
  reporterUid: string;
  classroomId?: string;
  targetType: string;
  targetId: string;
  reason: string;
}): Promise<void> {
  const reportId = generateId('rep');
  const path = `contentReports/${reportId}`;
  try {
    await setDoc(doc(db, 'contentReports', reportId), {
      reportId,
      reporterUid: cleanId(params.reporterUid),
      ...(params.classroomId ? { classroomId: cleanId(params.classroomId) } : {}),
      targetType: params.targetType.slice(0, 64),
      targetId: cleanId(params.targetId),
      reason: params.reason.trim().slice(0, 1000),
      status: 'open',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function adminFetchAllOverview(): Promise<{
  teacherApps: TeacherApplication[];
  users: PlatformUser[];
  classrooms: Classroom[];
  reports: ContentReport[];
  auditLogs: AuditLogEntry[];
  notificationLogs: NotificationLogEntry[];
}> {
  try {
    const [appsSnap, usersSnap, clsSnap, repSnap, auditSnap, nlogSnap] = await Promise.all([
      getDocs(query(collection(db, 'teacherApplications'), orderBy('createdAt', 'desc'), limit(50))),
      getDocs(query(collection(db, 'users'), orderBy('createdAt', 'desc'), limit(80))),
      getDocs(query(collection(db, 'classrooms'), orderBy('createdAt', 'desc'), limit(50))),
      getDocs(query(collection(db, 'contentReports'), orderBy('createdAt', 'desc'), limit(50))),
      getDocs(query(collection(db, 'auditLogs'), orderBy('createdAt', 'desc'), limit(50))),
      getDocs(query(collection(db, 'notificationLogs'), orderBy('createdAt', 'desc'), limit(50))),
    ]);

    return {
      teacherApps: appsSnap.docs.map((d) => d.data() as TeacherApplication),
      users: usersSnap.docs.map((d) => d.data() as PlatformUser),
      classrooms: clsSnap.docs.map((d) => d.data() as Classroom),
      reports: repSnap.docs.map((d) => d.data() as ContentReport),
      auditLogs: auditSnap.docs.map((d) => d.data() as AuditLogEntry),
      notificationLogs: nlogSnap.docs.map((d) => d.data() as NotificationLogEntry),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'adminOverview');
  }
}

async function writeAuditLog(params: {
  actorUid: string;
  action: string;
  targetType: string;
  targetId: string;
  summary: string;
}) {
  const logId = generateId('aud');
  await setDoc(doc(db, 'auditLogs', logId), {
    logId,
    actorUid: cleanId(params.actorUid),
    action: params.action.slice(0, 80),
    targetType: params.targetType.slice(0, 64),
    targetId: cleanId(params.targetId),
    summary: params.summary.slice(0, 500),
    createdAt: serverTimestamp(),
  });
}

export async function adminReviewTeacherApplication(params: {
  teacherUid: string;
  adminUid: string;
  decision: 'approved' | 'rejected';
  notes?: string;
}): Promise<void> {
  const safeTeacher = cleanId(params.teacherUid);
  const safeAdmin = cleanId(params.adminUid);
  const batch = writeBatch(db);

  batch.update(doc(db, 'teacherApplications', safeTeacher), {
    status: params.decision,
    reviewNotes: (params.notes || '').slice(0, 500),
    reviewedByUid: safeAdmin,
    updatedAt: serverTimestamp(),
  });

  batch.update(doc(db, 'users', safeTeacher), {
    role: 'teacher',
    approvalStatus: params.decision === 'approved' ? 'active' : 'rejected',
    updatedAt: serverTimestamp(),
  });

  const notifId = generateId('ntf');
  batch.set(doc(db, 'users', safeTeacher, 'notifications', notifId), {
    notificationId: notifId,
    uid: safeTeacher,
    type: 'system',
    title:
      params.decision === 'approved'
        ? 'Teacher Account Approved'
        : 'Teacher Application Update',
    body:
      params.decision === 'approved'
        ? 'Your Dhronisync4 teacher account is now active. You can create classrooms, post announcements, assignments, and teaching logs.'
        : `Your teacher application was not approved.${params.notes ? ` Note: ${params.notes}` : ''}`,
    read: false,
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    await writeAuditLog({
      actorUid: safeAdmin,
      action: `teacher_${params.decision}`,
      targetType: 'teacherApplication',
      targetId: safeTeacher,
      summary: `Admin ${params.decision} teacher application for ${safeTeacher}`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `teacherApplications/${safeTeacher}`);
  }
}

export async function adminUpdateUserStatus(params: {
  targetUid: string;
  adminUid: string;
  approvalStatus: 'active' | 'suspended';
}): Promise<void> {
  const safeTarget = cleanId(params.targetUid);
  const path = `users/${safeTarget}`;
  try {
    await updateDoc(doc(db, 'users', safeTarget), {
      approvalStatus: params.approvalStatus,
      updatedAt: serverTimestamp(),
    });
    await writeAuditLog({
      actorUid: params.adminUid,
      action: `user_${params.approvalStatus}`,
      targetType: 'user',
      targetId: safeTarget,
      summary: `Set account status to ${params.approvalStatus}`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function adminToggleArchiveClassroom(params: {
  classroomId: string;
  adminUid: string;
  archived: boolean;
}): Promise<void> {
  const safeCid = cleanId(params.classroomId);
  const path = `classrooms/${safeCid}`;
  try {
    await updateDoc(doc(db, 'classrooms', safeCid), {
      archived: params.archived,
      updatedAt: serverTimestamp(),
    });
    await writeAuditLog({
      actorUid: params.adminUid,
      action: params.archived ? 'classroom_archived' : 'classroom_restored',
      targetType: 'classroom',
      targetId: safeCid,
      summary: `${params.archived ? 'Archived' : 'Restored'} classroom ${safeCid}`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function adminAssignTeacherToClassroom(params: {
  classroomId: string;
  teacherUid: string;
  teacherName: string;
  adminUid: string;
}): Promise<void> {
  const safeCid = cleanId(params.classroomId);
  const safeTeacher = cleanId(params.teacherUid);
  try {
    await updateDoc(doc(db, 'classrooms', safeCid), {
      teacherUid: safeTeacher,
      teacherName: params.teacherName.slice(0, 120),
      updatedAt: serverTimestamp(),
    });
    await setDoc(doc(db, 'classrooms', safeCid, 'members', safeTeacher), {
      uid: safeTeacher,
      classroomId: safeCid,
      displayName: params.teacherName.slice(0, 120),
      role: 'teacher',
      status: 'active',
      joinedAt: serverTimestamp(),
    });
    await writeAuditLog({
      actorUid: params.adminUid,
      action: 'classroom_teacher_assigned',
      targetType: 'classroom',
      targetId: safeCid,
      summary: `Assigned ${params.teacherName} (${safeTeacher}) to classroom ${safeCid}`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `classrooms/${safeCid}`);
  }
}

export async function adminResolveReport(params: {
  reportId: string;
  adminUid: string;
  status: 'resolved' | 'dismissed';
}): Promise<void> {
  const safeRid = cleanId(params.reportId);
  try {
    await updateDoc(doc(db, 'contentReports', safeRid), {
      status: params.status,
      reviewedByUid: cleanId(params.adminUid),
      updatedAt: serverTimestamp(),
    });
    await writeAuditLog({
      actorUid: params.adminUid,
      action: `report_${params.status}`,
      targetType: 'contentReport',
      targetId: safeRid,
      summary: `Marked content report ${safeRid} as ${params.status}`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `contentReports/${safeRid}`);
  }
}

export type { TimetableImageEntry };
