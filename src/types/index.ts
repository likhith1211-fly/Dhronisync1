export type SubtopicStatus = 'not_started' | 'in_progress' | 'completed';

export interface Subtopic {
  id: string;
  title: string;
  description: string;
  keyConcepts?: string[];
  estimatedMinutes?: number;
  importance?: 'High' | 'Medium' | 'Essential';
}

export interface Topic {
  id: string;
  title: string;
  description?: string;
  subtopics: Subtopic[];
}

export interface Module {
  id: string;
  moduleNumber: number;
  title: string;
  summary: string;
  hours?: number;
  topics: Topic[];
}

export interface Subject {
  id: string;
  code: string;
  name: string;
  shortName: string;
  semester: 1 | 2;
  credits: number;
  teachingHoursPerWeek?: string;
  category:
    | 'Basic Science'
    | 'Engineering Science'
    | 'Emerging Technology'
    | 'Humanities & Social Sciences'
    | 'Skill Oriented'
    | 'Laboratory';
  stream?: 'CSE/AI-ML';
  description: string;
  iconName: string;
  modules: Module[];
}

export interface TopicProgress {
  subtopicId: string;
  status: SubtopicStatus;
  startedDate?: string;
  completedDate?: string; // Student completion date (can be entered manually)
  teacherCompletedDate?: string; // Teacher taught date (entered manually)
  teacherCompleted?: boolean;
  timeSpentMinutes: number;
  revisionDates?: string[];
  revisionsCompleted?: number;
  lastRevisionDate?: string;
  conceptUnderstood?: boolean;
  examplesSolved?: boolean;
  practiceCompleted?: boolean;
  notes?: string;
}

export interface DoubtItem {
  id: string;
  subjectId: string;
  subjectName: string;
  topicId: string;
  topicTitle: string;
  subtopicTitle?: string;
  question: string;
  answer?: string;
  status: 'unresolved' | 'resolved';
  createdAt: string;
  resolvedAt?: string;
}

export interface ExamGoal {
  id: string;
  title: string;
  date: string; // Target / Scheduled date (entered manually by student/teacher)
  scheduledDate?: string;
  isReminderSet?: boolean;
  reminderDaysBefore?: number;
  notes?: string;
  semester: 1 | 2;
  type?: 'IA-1' | 'IA-2' | 'IA-3' | 'SEE' | 'Lab Internals' | 'Model Exam' | 'Assignment' | 'Custom';
  targetSubjects?: string[];
  subjectModules?: {
    [subjectId: string]: number[]; // Module numbers included, e.g. [1, 2]
  };
}

export interface StreakInfo {
  currentStreak: number;
  startDate?: string;
  lastStudyDate?: string;
  loggedDates?: string[];
}

export type AllowedBranch = 'AI/ML' | 'CSE-A' | 'CSE-B';

export interface TimetableSlot {
  id: string;
  day: 'Monday' | 'Tuesday' | 'Wednesday' | 'Thursday' | 'Friday' | 'Saturday';
  time: string;
  periodNumber?: number;
  subjectCode: string;
  subjectName: string;
  type: 'Lecture' | 'Lab' | 'Tutorial' | 'Self Study';
  room?: string;
  instructor?: string;
  instructorPhone?: string;
  branch?: AllowedBranch;
}

export interface TimetableImageEntry {
  id: string;
  title: string;
  branch: AllowedBranch;
  url: string;
  storagePath?: string;
  uploadedAt: string;
}

export interface UserProfile {
  name: string;
  usn: string;
  branch: AllowedBranch;
  division?: string;
  college: string;
  activeSemester: 1 | 2;
  dailyGoalMinutes: number;
}

// ==========================================
// DHRONISYNC4 PLATFORM ROLES & CLASSROOMS
// ==========================================

export type UserRole = 'student' | 'teacher' | 'admin';
export type ApprovalStatus = 'active' | 'pending' | 'rejected' | 'suspended';

export interface NotificationPreferences {
  inApp: boolean;
  push: boolean;
  email: boolean;
  announcements: boolean;
  assignments: boolean;
  deadlines: boolean;
  feedback: boolean;
  materials: boolean;
  deadlineReminderHours: number;
}

export interface PlatformUser {
  uid: string;
  displayName: string;
  role: UserRole;
  approvalStatus: ApprovalStatus;
  branch: AllowedBranch;
  usn: string;
  division: string;
  college: string;
  activeSemester: 1 | 2;
  dailyGoalMinutes: number;
  institutionId: string;
  migrationCompleted?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface UserPrivateProfile {
  uid: string;
  email: string;
  phone?: string;
  emailVerified: boolean;
  notificationPreferences: NotificationPreferences;
  updatedAt?: unknown;
}

export interface TeacherApplication {
  uid: string;
  displayName: string;
  email: string;
  department: string;
  designation?: string;
  employeeId?: string;
  requestedBranches?: AllowedBranch[];
  status: 'pending' | 'approved' | 'rejected';
  reviewNotes?: string;
  reviewedByUid?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface InstitutionConfig {
  institutionId: string;
  name: string;
  shortName: string;
  location: string;
  academicScheme: string;
  allowedBranches: AllowedBranch[];
  allowTeacherRegistration: boolean;
  maintenanceMode: boolean;
  updatedByUid?: string;
  updatedAt?: unknown;
}

export interface FileAttachment {
  name: string;
  url: string;
  storagePath: string;
  sizeBytes?: number;
  mimeType?: string;
}

export interface Classroom {
  classroomId: string;
  institutionId: string;
  name: string;
  subjectCode: string;
  subjectName: string;
  semester: 1 | 2;
  section: AllowedBranch;
  teacherUid: string;
  teacherName: string;
  joinCode: string;
  description?: string;
  archived: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ClassroomInvite {
  joinCode: string;
  classroomId: string;
  classroomName?: string;
  subjectName?: string;
  section?: AllowedBranch;
  semester?: 1 | 2;
  teacherUid: string;
  isActive: boolean;
  createdAt?: unknown;
}

export interface ClassroomMember {
  uid: string;
  classroomId: string;
  displayName: string;
  usn?: string;
  role: 'teacher' | 'student';
  status: 'active' | 'removed';
  joinedAt?: unknown;
}

export interface ClassroomAnnouncement {
  announcementId: string;
  classroomId: string;
  authorUid: string;
  authorName: string;
  title: string;
  body: string;
  attachments?: FileAttachment[];
  pinned?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ClassroomAssignment {
  assignmentId: string;
  classroomId: string;
  authorUid: string;
  authorName: string;
  title: string;
  instructions?: string;
  dueAt: string;
  maxMarks: number;
  attachments?: FileAttachment[];
  status: 'active' | 'cancelled';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AssignmentSubmission {
  uid: string;
  classroomId: string;
  assignmentId: string;
  studentName: string;
  studentUsn?: string;
  submissionText?: string;
  attachments?: FileAttachment[];
  status: 'submitted' | 'resubmitted' | 'graded';
  marks?: number;
  feedback?: string;
  gradedByUid?: string;
  submittedAt?: unknown;
  updatedAt?: unknown;
}

export interface ClassroomMaterial {
  materialId: string;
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
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ClassroomDiscussion {
  discussionId: string;
  classroomId: string;
  authorUid: string;
  authorName: string;
  authorRole: UserRole;
  message: string;
  createdAt?: unknown;
}

export interface TeachingLogEntry {
  logId: string;
  classroomId: string;
  authorUid: string;
  authorName: string;
  subjectName: string;
  moduleTitle: string;
  topicTaught: string;
  dateTaught: string;
  notes?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface UserNotification {
  notificationId: string;
  uid: string;
  type: 'announcement' | 'assignment' | 'deadline' | 'feedback' | 'material' | 'reminder' | 'system';
  title: string;
  body: string;
  classroomId?: string;
  linkTab?: string;
  read: boolean;
  createdAt?: unknown;
}

export interface NotificationLogEntry {
  logId: string;
  actorUid: string;
  classroomId?: string;
  recipientUid?: string;
  type: string;
  channel: 'in_app' | 'push' | 'email';
  status: 'queued' | 'sent' | 'failed' | 'skipped';
  attempts: number;
  errorMessage?: string;
  dedupeKey?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AuditLogEntry {
  logId: string;
  actorUid: string;
  action: string;
  targetType: string;
  targetId: string;
  summary: string;
  createdAt?: unknown;
}

export interface ContentReport {
  reportId: string;
  reporterUid: string;
  classroomId?: string;
  targetType: string;
  targetId: string;
  reason: string;
  status: 'open' | 'resolved' | 'dismissed';
  reviewedByUid?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SyllabusTemplate {
  schemeId: string;
  name: string;
  semester: 1 | 2;
  subjects: Subject[];
  updatedByUid?: string;
  updatedAt?: unknown;
}
