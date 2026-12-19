import React, { useEffect, useState } from 'react';
import {
  Users,
  Plus,
  KeyRound,
  Megaphone,
  FileCheck2,
  BookOpen,
  MessageSquare,
  CalendarClock,
  Upload,
  ExternalLink,
  BellRing,
  Flag,
  CheckCircle2,
  AlertCircle,
  Send,
  Paperclip,
  Pin,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import {
  AllowedBranch,
  AssignmentSubmission,
  Classroom,
  ClassroomAnnouncement,
  ClassroomAssignment,
  ClassroomDiscussion,
  ClassroomMaterial,
  ClassroomMember,
  FileAttachment,
  Subject,
  TeachingLogEntry,
} from '../types';
import {
  addTeachingLogEntry,
  createAssignment,
  createClassroom,
  fetchAssignmentSubmissions,
  fetchOwnSubmission,
  gradeAssignmentSubmission,
  joinClassroomByCode,
  loadUserClassrooms,
  postDiscussionMessage,
  publishAnnouncement,
  publishMaterial,
  sendClassroomReminder,
  submitAssignment,
  submitContentReport,
  subscribeAnnouncements,
  subscribeAssignments,
  subscribeClassroomMembers,
  subscribeDiscussions,
  subscribeMaterials,
  subscribeTeachingLogs,
  updateAssignmentStatus,
  uploadPlatformFile,
} from '../services/firestoreService';

interface ClassroomsViewProps {
  subjects: Subject[];
  onOpenAuth: () => void;
}

type ClassroomInnerTab = 'announcements' | 'assignments' | 'materials' | 'discussions' | 'teaching_log';

function formatTimestamp(ts: unknown): string {
  if (!ts) return 'Just now';
  if (typeof ts === 'string') return ts;
  const maybe = ts as { toDate?: () => Date; seconds?: number };
  if (typeof maybe.toDate === 'function') {
    return maybe.toDate().toLocaleString('en-IN', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }
  if (typeof maybe.seconds === 'number') {
    return new Date(maybe.seconds * 1000).toLocaleString('en-IN', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }
  return 'Synced';
}

export const ClassroomsView: React.FC<ClassroomsViewProps> = ({ subjects, onOpenAuth }) => {
  const { firebaseUser, platformUser, isAdmin, isApprovedTeacher } = useAuth();

  const [classrooms, setClassrooms] = useState<Classroom[]>([]);
  const [loadingList, setLoadingList] = useState(false);
  const [selectedClassroomId, setSelectedClassroomId] = useState<string>('');
  const [innerTab, setInnerTab] = useState<ClassroomInnerTab>('announcements');
  const [feedbackBanner, setFeedbackBanner] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Join / Create modals
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [joining, setJoining] = useState(false);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [newClassName, setNewClassName] = useState('');
  const [newSubjectCode, setNewSubjectCode] = useState(subjects[0]?.code || '1BMATS101');
  const [newSubjectName, setNewSubjectName] = useState(subjects[0]?.name || 'Calculus and Linear Algebra');
  const [newSemester, setNewSemester] = useState<1 | 2>(1);
  const [newSection, setNewSection] = useState<AllowedBranch>('AI/ML');
  const [newDescription, setNewDescription] = useState('');

  // Active classroom real-time state
  const [members, setMembers] = useState<ClassroomMember[]>([]);
  const [announcements, setAnnouncements] = useState<ClassroomAnnouncement[]>([]);
  const [assignments, setAssignments] = useState<ClassroomAssignment[]>([]);
  const [materials, setMaterials] = useState<ClassroomMaterial[]>([]);
  const [discussions, setDiscussions] = useState<ClassroomDiscussion[]>([]);
  const [teachingLogs, setTeachingLogs] = useState<TeachingLogEntry[]>([]);

  // Composer forms
  const [annTitle, setAnnTitle] = useState('');
  const [annBody, setAnnBody] = useState('');
  const [annPinned, setAnnPinned] = useState(false);
  const [annFile, setAnnFile] = useState<File | null>(null);

  const [asgTitle, setAsgTitle] = useState('');
  const [asgInstructions, setAsgInstructions] = useState('');
  const [asgDueAt, setAsgDueAt] = useState('');
  const [asgMaxMarks, setAsgMaxMarks] = useState(25);
  const [asgFile, setAsgFile] = useState<File | null>(null);

  const [matTitle, setMatTitle] = useState('');
  const [matDesc, setMatDesc] = useState('');
  const [matType, setMatType] = useState<'document' | 'link' | 'notes'>('link');
  const [matUrl, setMatUrl] = useState('');
  const [matModuleTag, setMatModuleTag] = useState('Module 1');
  const [matFile, setMatFile] = useState<File | null>(null);

  const [discInput, setDiscInput] = useState('');

  const [logSubject, setLogSubject] = useState('');
  const [logModule, setLogModule] = useState('Module 1');
  const [logTopic, setLogTopic] = useState('');
  const [logDate, setLogDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [logNotes, setLogNotes] = useState('');

  // Assignment submission & grading state
  const [activeAssignment, setActiveAssignment] = useState<ClassroomAssignment | null>(null);
  const [ownSubmission, setOwnSubmission] = useState<AssignmentSubmission | null>(null);
  const [submissionText, setSubmissionText] = useState('');
  const [submissionFile, setSubmissionFile] = useState<File | null>(null);
  const [allSubmissions, setAllSubmissions] = useState<AssignmentSubmission[]>([]);
  const [gradeInputs, setGradeInputs] = useState<Record<string, { marks: string; feedback: string }>>({});
  const [busyAction, setBusyAction] = useState(false);

  const activeClassroom = classrooms.find((c) => c.classroomId === selectedClassroomId) || null;
  const canManageClassroom =
    Boolean(activeClassroom) &&
    Boolean(platformUser) &&
    (isAdmin || (isApprovedTeacher && activeClassroom?.teacherUid === platformUser?.uid));

  const refreshClassrooms = async () => {
    if (!platformUser) return;
    setLoadingList(true);
    try {
      const list = await loadUserClassrooms(platformUser, isAdmin);
      setClassrooms(list);
      if (list.length > 0 && !list.some((c) => c.classroomId === selectedClassroomId)) {
        setSelectedClassroomId(list[0].classroomId);
      }
    } catch (err) {
      setFeedbackBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to load classrooms.',
      });
    } finally {
      setLoadingList(false);
    }
  };

  useEffect(() => {
    if (firebaseUser && platformUser) {
      void refreshClassrooms();
    } else {
      setClassrooms([]);
      setSelectedClassroomId('');
    }
  }, [firebaseUser?.uid, platformUser?.role, platformUser?.approvalStatus, isAdmin]);

  // Attach real-time listeners only for the active classroom
  useEffect(() => {
    if (!firebaseUser || !selectedClassroomId) return;
    const unsubs = [
      subscribeClassroomMembers(selectedClassroomId, setMembers),
      subscribeAnnouncements(selectedClassroomId, setAnnouncements),
      subscribeAssignments(selectedClassroomId, setAssignments),
      subscribeMaterials(selectedClassroomId, setMaterials),
      subscribeDiscussions(selectedClassroomId, setDiscussions),
      subscribeTeachingLogs(selectedClassroomId, setTeachingLogs),
    ];
    return () => {
      unsubs.forEach((u) => u());
    };
  }, [firebaseUser?.uid, selectedClassroomId]);

  useEffect(() => {
    if (activeClassroom) {
      setLogSubject(activeClassroom.subjectName);
    }
  }, [activeClassroom?.classroomId]);

  const handleCreateClassroom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!platformUser) return;
    setBusyAction(true);
    setFeedbackBanner(null);
    try {
      const created = await createClassroom({
        name: newClassName,
        subjectCode: newSubjectCode,
        subjectName: newSubjectName,
        semester: newSemester,
        section: newSection,
        teacherUid: platformUser.uid,
        teacherName: platformUser.displayName,
        description: newDescription,
      });
      setClassrooms((prev) => [created, ...prev]);
      setSelectedClassroomId(created.classroomId);
      setShowCreateForm(false);
      setNewClassName('');
      setNewDescription('');
      setFeedbackBanner({
        type: 'ok',
        text: `Classroom "${created.name}" created. Share join code ${created.joinCode} with students.`,
      });
    } catch (err) {
      setFeedbackBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to create classroom.',
      });
    } finally {
      setBusyAction(false);
    }
  };

  const handleJoinClassroom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!platformUser) return;
    setJoining(true);
    setFeedbackBanner(null);
    try {
      const joined = await joinClassroomByCode(joinCodeInput, platformUser);
      setJoinCodeInput('');
      await refreshClassrooms();
      setSelectedClassroomId(joined.classroomId);
      setFeedbackBanner({
        type: 'ok',
        text: `Joined "${joined.name}" (${joined.subjectCode}) successfully.`,
      });
    } catch (err) {
      setFeedbackBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Could not join classroom.',
      });
    } finally {
      setJoining(false);
    }
  };

  const handlePublishAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeClassroom || !platformUser || !annTitle.trim() || !annBody.trim()) return;
    setBusyAction(true);
    setFeedbackBanner(null);
    try {
      const attachments: FileAttachment[] = [];
      if (annFile) {
        attachments.push(
          await uploadPlatformFile(`classrooms/${activeClassroom.classroomId}/announcements`, annFile)
        );
      }
      await publishAnnouncement({
        classroomId: activeClassroom.classroomId,
        authorUid: platformUser.uid,
        authorName: platformUser.displayName,
        title: annTitle,
        body: annBody,
        pinned: annPinned,
        attachments,
        members,
      });
      setAnnTitle('');
      setAnnBody('');
      setAnnPinned(false);
      setAnnFile(null);
      setFeedbackBanner({
        type: 'ok',
        text: 'Announcement published in real time and in-app notifications dispatched to classroom members.',
      });
    } catch (err) {
      setFeedbackBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to publish announcement.',
      });
    } finally {
      setBusyAction(false);
    }
  };

  const handleCreateAssignment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeClassroom || !platformUser || !asgTitle.trim() || !asgDueAt) return;
    setBusyAction(true);
    setFeedbackBanner(null);
    try {
      const attachments: FileAttachment[] = [];
      if (asgFile) {
        attachments.push(
          await uploadPlatformFile(`classrooms/${activeClassroom.classroomId}/assignments`, asgFile)
        );
      }
      await createAssignment({
        classroomId: activeClassroom.classroomId,
        authorUid: platformUser.uid,
        authorName: platformUser.displayName,
        title: asgTitle,
        instructions: asgInstructions,
        dueAt: asgDueAt,
        maxMarks: asgMaxMarks,
        attachments,
        members,
      });
      setAsgTitle('');
      setAsgInstructions('');
      setAsgDueAt('');
      setAsgFile(null);
      setFeedbackBanner({ type: 'ok', text: 'Assignment created and students notified.' });
    } catch (err) {
      setFeedbackBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to create assignment.',
      });
    } finally {
      setBusyAction(false);
    }
  };

  const handleOpenAssignmentDetail = async (asg: ClassroomAssignment) => {
    if (!activeClassroom || !platformUser) return;
    setActiveAssignment(asg);
    setSubmissionText('');
    setSubmissionFile(null);
    try {
      if (canManageClassroom) {
        const subs = await fetchAssignmentSubmissions(activeClassroom.classroomId, asg.assignmentId);
        setAllSubmissions(subs);
        const initialGrades: Record<string, { marks: string; feedback: string }> = {};
        subs.forEach((s) => {
          initialGrades[s.uid] = {
            marks: s.marks !== undefined ? String(s.marks) : '',
            feedback: s.feedback || '',
          };
        });
        setGradeInputs(initialGrades);
      } else {
        const mine = await fetchOwnSubmission(activeClassroom.classroomId, asg.assignmentId, platformUser.uid);
        setOwnSubmission(mine);
        if (mine?.submissionText) setSubmissionText(mine.submissionText);
      }
    } catch (err) {
      setFeedbackBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to load submission details.',
      });
    }
  };

  const handleStudentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeClassroom || !activeAssignment || !platformUser) return;
    setBusyAction(true);
    try {
      const attachments: FileAttachment[] = ownSubmission?.attachments ? [...ownSubmission.attachments] : [];
      if (submissionFile) {
        attachments.push(
          await uploadPlatformFile(
            `classrooms/${activeClassroom.classroomId}/submissions/${activeAssignment.assignmentId}/${platformUser.uid}`,
            submissionFile
          )
        );
      }
      await submitAssignment({
        classroomId: activeClassroom.classroomId,
        assignmentId: activeAssignment.assignmentId,
        uid: platformUser.uid,
        studentName: platformUser.displayName,
        studentUsn: platformUser.usn,
        submissionText,
        attachments,
        isResubmit: Boolean(ownSubmission),
      });
      const updated = await fetchOwnSubmission(
        activeClassroom.classroomId,
        activeAssignment.assignmentId,
        platformUser.uid
      );
      setOwnSubmission(updated);
      setSubmissionFile(null);
      setFeedbackBanner({ type: 'ok', text: 'Assignment submission saved.' });
    } catch (err) {
      setFeedbackBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to submit assignment.',
      });
    } finally {
      setBusyAction(false);
    }
  };

  const handleGradeStudent = async (studentUid: string) => {
    if (!activeClassroom || !activeAssignment || !platformUser) return;
    const entry = gradeInputs[studentUid];
    if (!entry) return;
    setBusyAction(true);
    try {
      await gradeAssignmentSubmission({
        classroomId: activeClassroom.classroomId,
        assignmentId: activeAssignment.assignmentId,
        studentUid,
        graderUid: platformUser.uid,
        marks: Number(entry.marks) || 0,
        feedback: entry.feedback,
        assignmentTitle: activeAssignment.title,
      });
      const subs = await fetchAssignmentSubmissions(activeClassroom.classroomId, activeAssignment.assignmentId);
      setAllSubmissions(subs);
      setFeedbackBanner({ type: 'ok', text: 'Grade and feedback saved; student notified.' });
    } catch (err) {
      setFeedbackBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to save grade.',
      });
    } finally {
      setBusyAction(false);
    }
  };

  const handlePublishMaterial = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeClassroom || !platformUser || !matTitle.trim()) return;
    setBusyAction(true);
    try {
      let url = matUrl.trim();
      let storagePath = '';
      let fileName = '';
      if (matFile) {
        const uploaded = await uploadPlatformFile(`classrooms/${activeClassroom.classroomId}/materials`, matFile);
        url = uploaded.url;
        storagePath = uploaded.storagePath;
        fileName = uploaded.name;
      }
      await publishMaterial({
        classroomId: activeClassroom.classroomId,
        authorUid: platformUser.uid,
        authorName: platformUser.displayName,
        title: matTitle,
        description: matDesc,
        materialType: matFile ? 'document' : matType,
        url,
        storagePath,
        fileName,
        moduleTag: matModuleTag,
        members,
      });
      setMatTitle('');
      setMatDesc('');
      setMatUrl('');
      setMatFile(null);
      setFeedbackBanner({ type: 'ok', text: 'Study material added to classroom.' });
    } catch (err) {
      setFeedbackBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to publish material.',
      });
    } finally {
      setBusyAction(false);
    }
  };

  const handleSendDiscussion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeClassroom || !platformUser || !discInput.trim()) return;
    try {
      await postDiscussionMessage({
        classroomId: activeClassroom.classroomId,
        authorUid: platformUser.uid,
        authorName: platformUser.displayName,
        authorRole: isAdmin ? 'admin' : platformUser.role,
        message: discInput,
      });
      setDiscInput('');
    } catch (err) {
      setFeedbackBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to post message.',
      });
    }
  };

  const handleAddTeachingLog = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeClassroom || !platformUser || !logTopic.trim()) return;
    setBusyAction(true);
    try {
      await addTeachingLogEntry({
        classroomId: activeClassroom.classroomId,
        authorUid: platformUser.uid,
        authorName: platformUser.displayName,
        subjectName: logSubject || activeClassroom.subjectName,
        moduleTitle: logModule,
        topicTaught: logTopic,
        dateTaught: logDate,
        notes: logNotes,
      });
      setLogTopic('');
      setLogNotes('');
      setFeedbackBanner({ type: 'ok', text: 'Teaching log recorded for classroom.' });
    } catch (err) {
      setFeedbackBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to record teaching log.',
      });
    } finally {
      setBusyAction(false);
    }
  };

  const handleReportDiscussion = async (msg: ClassroomDiscussion) => {
    if (!platformUser || !activeClassroom) return;
    try {
      await submitContentReport({
        reporterUid: platformUser.uid,
        classroomId: activeClassroom.classroomId,
        targetType: 'discussion',
        targetId: msg.discussionId,
        reason: `Flagged message by ${msg.authorName}: "${msg.message.slice(0, 120)}"`,
      });
      setFeedbackBanner({
        type: 'ok',
        text: 'Message flagged for institution administrator review.',
      });
    } catch (err) {
      setFeedbackBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to submit report.',
      });
    }
  };

  const handleSendQuickReminder = async () => {
    if (!activeClassroom || !platformUser) return;
    setBusyAction(true);
    try {
      await sendClassroomReminder({
        classroomId: activeClassroom.classroomId,
        actorUid: platformUser.uid,
        title: `Reminder · ${activeClassroom.subjectCode}`,
        body: `Check latest announcements, upcoming assignments, and teaching logs in ${activeClassroom.name}.`,
        members,
      });
      setFeedbackBanner({ type: 'ok', text: 'Reminder dispatched to enrolled classroom members.' });
    } catch (err) {
      setFeedbackBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to send reminder.',
      });
    } finally {
      setBusyAction(false);
    }
  };

  if (!firebaseUser || !platformUser) {
    return (
      <div className="bg-white border border-slate-200/80 rounded-[28px] p-8 shadow-sm text-center space-y-4">
        <div className="w-14 h-14 rounded-2xl bg-indigo-50 border border-indigo-100 text-indigo-600 flex items-center justify-center mx-auto">
          <Users className="w-7 h-7" />
        </div>
        <div className="max-w-lg mx-auto space-y-2">
          <h1 className="text-2xl font-bold text-slate-900">Dhronisync4 Classrooms</h1>
          <p className="text-sm text-slate-600 leading-relaxed">
            Sign in with your Google or email account to join AIT Chikkamagaluru classrooms, receive real-time teacher announcements, submit assignments, and view daily teaching logs. Your local study progress remains intact.
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenAuth}
          className="px-6 py-3 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-md shadow-indigo-100 cursor-pointer"
        >
          Sign In / Register to Access Classrooms
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header & Join/Create Controls */}
      <div className="bg-white border border-slate-200/80 rounded-[28px] p-6 shadow-sm space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="flex items-center space-x-2 text-xs font-bold uppercase tracking-wider text-indigo-600">
              <Users className="w-4 h-4" />
              <span>AIT Chikkamagaluru Classroom Hub</span>
            </div>
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight mt-1">
              Classrooms, Announcements & Assignments
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Signed in as <strong className="text-slate-800">{platformUser.displayName}</strong> ·{' '}
              <span className="capitalize">{isAdmin ? 'Administrator' : platformUser.role}</span> ·{' '}
              {platformUser.branch}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <form onSubmit={handleJoinClassroom} className="flex items-center space-x-2">
              <div className="relative">
                <KeyRound className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-3" />
                <input
                  type="text"
                  value={joinCodeInput}
                  onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                  placeholder="Enter join code (e.g. 1BMAT-A1B2)"
                  className="bg-slate-50 border border-slate-200 rounded-xl pl-8 pr-3 py-2 text-xs font-mono text-slate-900 w-48 sm:w-56"
                />
              </div>
              <button
                type="submit"
                disabled={joining || !joinCodeInput.trim()}
                className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
              >
                {joining ? 'Joining...' : 'Join Class'}
              </button>
            </form>

            {isApprovedTeacher && (
              <button
                type="button"
                onClick={() => setShowCreateForm(!showCreateForm)}
                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center space-x-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Create Classroom</span>
              </button>
            )}
          </div>
        </div>

        {platformUser.role === 'teacher' && platformUser.approvalStatus === 'pending' && (
          <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-start space-x-2">
            <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <span>
              Your teacher registration is currently <strong>pending administrator approval</strong>. You can still view classrooms you join as a member, and creating/managing classrooms will unlock once approved.
            </span>
          </div>
        )}

        {feedbackBanner && (
          <div
            className={`p-3.5 rounded-2xl border text-xs flex items-center justify-between ${
              feedbackBanner.type === 'ok'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-rose-50 border-rose-200 text-rose-900'
            }`}
          >
            <div className="flex items-center space-x-2">
              {feedbackBanner.type === 'ok' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              )}
              <span>{feedbackBanner.text}</span>
            </div>
            <button
              type="button"
              onClick={() => setFeedbackBanner(null)}
              className="text-[11px] font-bold underline cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Teacher/Admin Create Classroom Drawer */}
        {showCreateForm && isApprovedTeacher && (
          <form
            onSubmit={handleCreateClassroom}
            className="p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-3 text-xs"
          >
            <h3 className="text-sm font-bold text-slate-900">Create New Classroom</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <input
                type="text"
                required
                value={newClassName}
                onChange={(e) => setNewClassName(e.target.value)}
                placeholder="Classroom name (e.g. AI/ML Sem 1 Maths)"
                className="bg-white border border-slate-200 rounded-xl px-3 py-2 text-slate-900"
              />
              <input
                type="text"
                required
                value={newSubjectCode}
                onChange={(e) => setNewSubjectCode(e.target.value)}
                placeholder="Subject code (e.g. 1BMATS101)"
                className="bg-white border border-slate-200 rounded-xl px-3 py-2 font-mono text-slate-900"
              />
              <input
                type="text"
                required
                value={newSubjectName}
                onChange={(e) => setNewSubjectName(e.target.value)}
                placeholder="Subject name"
                className="bg-white border border-slate-200 rounded-xl px-3 py-2 text-slate-900"
              />
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={newSection}
                  onChange={(e) => setNewSection(e.target.value as AllowedBranch)}
                  className="bg-white border border-slate-200 rounded-xl px-2.5 py-2 font-semibold text-slate-900"
                >
                  <option value="AI/ML">AI/ML</option>
                  <option value="CSE-A">CSE-A</option>
                  <option value="CSE-B">CSE-B</option>
                </select>
                <select
                  value={newSemester}
                  onChange={(e) => setNewSemester(Number(e.target.value) as 1 | 2)}
                  className="bg-white border border-slate-200 rounded-xl px-2.5 py-2 font-semibold text-slate-900"
                >
                  <option value={1}>Sem 1</option>
                  <option value={2}>Sem 2</option>
                </select>
              </div>
            </div>
            <input
              type="text"
              value={newDescription}
              onChange={(e) => setNewDescription(e.target.value)}
              placeholder="Optional description or lecture hall details"
              className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-slate-900"
            />
            <div className="flex justify-end space-x-2">
              <button
                type="button"
                onClick={() => setShowCreateForm(false)}
                className="px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-slate-600 font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyAction}
                className="px-4 py-2 rounded-xl bg-indigo-600 text-white font-bold cursor-pointer"
              >
                Create & Generate Join Code
              </button>
            </div>
          </form>
        )}

        {/* Classroom Selector Cards */}
        {loadingList ? (
          <div className="text-xs text-slate-500 py-4">Loading classrooms...</div>
        ) : classrooms.length === 0 ? (
          <div className="p-6 rounded-2xl bg-slate-50 border border-slate-200 text-center text-xs text-slate-600">
            No classrooms joined yet. Enter an authorized join code above{isApprovedTeacher ? ' or click Create Classroom' : ''}.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {classrooms.map((cls) => {
              const selected = cls.classroomId === selectedClassroomId;
              return (
                <button
                  key={cls.classroomId}
                  type="button"
                  onClick={() => {
                    setSelectedClassroomId(cls.classroomId);
                    setActiveAssignment(null);
                  }}
                  className={`p-4 rounded-2xl border text-left transition-all cursor-pointer ${
                    selected
                      ? 'bg-indigo-50 border-indigo-300 shadow-xs'
                      : 'bg-slate-50 border-slate-200 hover:bg-white'
                  }`}
                >
                  <div className="flex items-center justify-between text-[11px] font-mono text-indigo-700 font-bold">
                    <span>{cls.subjectCode}</span>
                    <span>
                      {cls.section} · Sem {cls.semester}
                    </span>
                  </div>
                  <h3 className="text-sm font-bold text-slate-900 mt-1 truncate">{cls.name}</h3>
                  <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                    Faculty: {cls.teacherName} · Code: <span className="font-mono font-semibold">{cls.joinCode}</span>
                  </p>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Selected Classroom Workspace */}
      {activeClassroom && (
        <div className="bg-white border border-slate-200/80 rounded-[28px] p-6 shadow-sm space-y-5">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-100 pb-4">
            <div>
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 font-medium">
                <span className="font-mono font-bold text-indigo-700">{activeClassroom.subjectCode}</span>
                <span>·</span>
                <span>{activeClassroom.section}</span>
                <span>·</span>
                <span>Semester {activeClassroom.semester}</span>
                <span>·</span>
                <span className="font-mono text-slate-700">Join Code: {activeClassroom.joinCode}</span>
              </div>
              <h2 className="text-xl font-bold text-slate-900 mt-1">{activeClassroom.name}</h2>
              <p className="text-xs text-slate-500">
                Instructor: <strong className="text-slate-700">{activeClassroom.teacherName}</strong> ·{' '}
                {members.filter((m) => m.status === 'active').length} Active Members
              </p>
            </div>

            {canManageClassroom && (
              <button
                type="button"
                onClick={handleSendQuickReminder}
                disabled={busyAction}
                className="px-4 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 text-xs font-bold flex items-center space-x-1.5 cursor-pointer self-start md:self-auto"
              >
                <BellRing className="w-3.5 h-3.5" />
                <span>Send Class Reminder</span>
              </button>
            )}
          </div>

          {/* Inner Classroom Tabs */}
          <div className="flex flex-wrap gap-2 border-b border-slate-100 pb-3">
            {[
              { id: 'announcements', label: `Announcements (${announcements.length})`, icon: Megaphone },
              { id: 'assignments', label: `Assignments (${assignments.length})`, icon: FileCheck2 },
              { id: 'materials', label: `Materials (${materials.length})`, icon: BookOpen },
              { id: 'discussions', label: `Discussion (${discussions.length})`, icon: MessageSquare },
              { id: 'teaching_log', label: `Teaching Log (${teachingLogs.length})`, icon: CalendarClock },
            ].map((tab) => {
              const Icon = tab.icon;
              const isSelected = innerTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setInnerTab(tab.id as ClassroomInnerTab);
                    setActiveAssignment(null);
                  }}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center space-x-1.5 cursor-pointer transition-colors ${
                    isSelected
                      ? 'bg-indigo-600 text-white'
                      : 'bg-slate-50 text-slate-600 hover:bg-slate-100 border border-slate-200'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* TAB 1: ANNOUNCEMENTS */}
          {innerTab === 'announcements' && (
            <div className="space-y-4">
              {canManageClassroom && (
                <form
                  onSubmit={handlePublishAnnouncement}
                  className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3 text-xs"
                >
                  <h3 className="font-bold text-slate-900">Publish Real-Time Announcement</h3>
                  <input
                    type="text"
                    required
                    value={annTitle}
                    onChange={(e) => setAnnTitle(e.target.value)}
                    placeholder="Announcement title"
                    className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2 text-slate-900"
                  />
                  <textarea
                    rows={3}
                    required
                    value={annBody}
                    onChange={(e) => setAnnBody(e.target.value)}
                    placeholder="Write instructions, timetable notices, or exam updates..."
                    className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2 text-slate-900"
                  />
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-3">
                      <label className="flex items-center space-x-1.5 text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={annPinned}
                          onChange={(e) => setAnnPinned(e.target.checked)}
                          className="accent-indigo-600"
                        />
                        <span>Pin announcement</span>
                      </label>
                      <label className="flex items-center space-x-1.5 text-indigo-700 font-semibold cursor-pointer">
                        <Paperclip className="w-3.5 h-3.5" />
                        <span>{annFile ? annFile.name : 'Attach file (optional)'}</span>
                        <input
                          type="file"
                          className="hidden"
                          onChange={(e) => setAnnFile(e.target.files?.[0] || null)}
                        />
                      </label>
                    </div>
                    <button
                      type="submit"
                      disabled={busyAction}
                      className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold cursor-pointer"
                    >
                      Publish Announcement
                    </button>
                  </div>
                </form>
              )}

              {announcements.length === 0 ? (
                <p className="text-xs text-slate-500 py-4 text-center">No announcements posted yet.</p>
              ) : (
                <div className="space-y-3">
                  {announcements.map((ann) => (
                    <div key={ann.announcementId} className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center space-x-2">
                          {ann.pinned && <Pin className="w-3.5 h-3.5 text-indigo-600" />}
                          <h4 className="text-sm font-bold text-slate-900">{ann.title}</h4>
                        </div>
                        <span className="text-[11px] text-slate-500">{formatTimestamp(ann.createdAt)}</span>
                      </div>
                      <p className="text-xs text-slate-700 whitespace-pre-wrap leading-relaxed">{ann.body}</p>
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] text-slate-500">
                        <span>Posted by {ann.authorName}</span>
                        {ann.attachments && ann.attachments.length > 0 && (
                          <div className="flex flex-wrap gap-2">
                            {ann.attachments.map((att, idx) => (
                              <a
                                key={idx}
                                href={att.url}
                                target="_blank"
                                rel="noreferrer"
                                className="text-indigo-700 font-semibold hover:underline flex items-center space-x-1"
                              >
                                <Paperclip className="w-3 h-3" />
                                <span>{att.name}</span>
                              </a>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 2: ASSIGNMENTS */}
          {innerTab === 'assignments' && (
            <div className="space-y-4">
              {canManageClassroom && !activeAssignment && (
                <form
                  onSubmit={handleCreateAssignment}
                  className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3 text-xs"
                >
                  <h3 className="font-bold text-slate-900">Create Assignment</h3>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <input
                      type="text"
                      required
                      value={asgTitle}
                      onChange={(e) => setAsgTitle(e.target.value)}
                      placeholder="Assignment title"
                      className="sm:col-span-2 bg-white border border-slate-200 rounded-xl px-3 py-2 text-slate-900"
                    />
                    <input
                      type="number"
                      min={1}
                      max={1000}
                      value={asgMaxMarks}
                      onChange={(e) => setAsgMaxMarks(Number(e.target.value))}
                      placeholder="Max marks"
                      className="bg-white border border-slate-200 rounded-xl px-3 py-2 text-slate-900"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="text-slate-600 font-semibold">Submission Deadline</label>
                      <input
                        type="datetime-local"
                        required
                        value={asgDueAt}
                        onChange={(e) => setAsgDueAt(e.target.value)}
                        className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-slate-900"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-slate-600 font-semibold">Question Sheet / Attachment</label>
                      <label className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 flex items-center space-x-2 text-indigo-700 font-semibold cursor-pointer">
                        <Upload className="w-3.5 h-3.5" />
                        <span className="truncate">{asgFile ? asgFile.name : 'Choose PDF/Document (optional)'}</span>
                        <input
                          type="file"
                          className="hidden"
                          onChange={(e) => setAsgFile(e.target.files?.[0] || null)}
                        />
                      </label>
                    </div>
                  </div>
                  <textarea
                    rows={2}
                    value={asgInstructions}
                    onChange={(e) => setAsgInstructions(e.target.value)}
                    placeholder="Instructions, formatting guidelines, or rubric..."
                    className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2 text-slate-900"
                  />
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={busyAction}
                      className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold cursor-pointer"
                    >
                      Publish Assignment
                    </button>
                  </div>
                </form>
              )}

              {activeAssignment ? (
                <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-4 text-xs">
                  <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                    <div>
                      <h3 className="text-base font-bold text-slate-900">{activeAssignment.title}</h3>
                      <p className="text-slate-500">
                        Due: <strong className="text-slate-800">{activeAssignment.dueAt}</strong> · Max Marks:{' '}
                        <strong className="text-slate-800">{activeAssignment.maxMarks}</strong>
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveAssignment(null)}
                      className="px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-slate-700 font-semibold cursor-pointer"
                    >
                      ← Back to Assignments
                    </button>
                  </div>

                  {activeAssignment.instructions && (
                    <p className="text-slate-700 whitespace-pre-wrap leading-relaxed">
                      {activeAssignment.instructions}
                    </p>
                  )}

                  {activeAssignment.attachments && activeAssignment.attachments.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {activeAssignment.attachments.map((att, idx) => (
                        <a
                          key={idx}
                          href={att.url}
                          target="_blank"
                          rel="noreferrer"
                          className="px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-indigo-700 font-semibold flex items-center space-x-1"
                        >
                          <Paperclip className="w-3.5 h-3.5" />
                          <span>{att.name}</span>
                        </a>
                      ))}
                    </div>
                  )}

                  {canManageClassroom ? (
                    <div className="space-y-3 pt-2">
                      <h4 className="font-bold text-slate-900">
                        Student Submissions ({allSubmissions.length})
                      </h4>
                      {allSubmissions.length === 0 ? (
                        <p className="text-slate-500">No student submissions received yet.</p>
                      ) : (
                        allSubmissions.map((sub) => (
                          <div key={sub.uid} className="p-4 rounded-2xl bg-white border border-slate-200 space-y-2.5">
                            <div className="flex items-center justify-between">
                              <div>
                                <span className="font-bold text-slate-900">{sub.studentName}</span>
                                {sub.studentUsn && (
                                  <span className="ml-2 font-mono text-slate-500">{sub.studentUsn}</span>
                                )}
                              </div>
                              <span className="font-bold uppercase text-[11px] text-indigo-700">
                                {sub.status}
                              </span>
                            </div>
                            <p className="text-slate-700 whitespace-pre-wrap">{sub.submissionText || '—'}</p>
                            {sub.attachments && sub.attachments.length > 0 && (
                              <div className="flex flex-wrap gap-2">
                                {sub.attachments.map((att, i) => (
                                  <a
                                    key={i}
                                    href={att.url}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="text-indigo-700 font-semibold hover:underline flex items-center space-x-1"
                                  >
                                    <ExternalLink className="w-3 h-3" />
                                    <span>{att.name}</span>
                                  </a>
                                ))}
                              </div>
                            )}
                            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 pt-2 border-t border-slate-100">
                              <input
                                type="number"
                                min={0}
                                max={activeAssignment.maxMarks}
                                value={gradeInputs[sub.uid]?.marks || ''}
                                onChange={(e) =>
                                  setGradeInputs((prev) => ({
                                    ...prev,
                                    [sub.uid]: { ...prev[sub.uid], marks: e.target.value },
                                  }))
                                }
                                placeholder={`Marks / ${activeAssignment.maxMarks}`}
                                className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900"
                              />
                              <input
                                type="text"
                                value={gradeInputs[sub.uid]?.feedback || ''}
                                onChange={(e) =>
                                  setGradeInputs((prev) => ({
                                    ...prev,
                                    [sub.uid]: { ...prev[sub.uid], feedback: e.target.value },
                                  }))
                                }
                                placeholder="Teacher feedback for student"
                                className="sm:col-span-2 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900"
                              />
                              <button
                                type="button"
                                onClick={() => handleGradeStudent(sub.uid)}
                                disabled={busyAction}
                                className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer"
                              >
                                Save Grade
                              </button>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  ) : (
                    <form onSubmit={handleStudentSubmit} className="space-y-3 pt-2 border-t border-slate-200">
                      <div className="flex items-center justify-between">
                        <h4 className="font-bold text-slate-900">Your Submission</h4>
                        {ownSubmission && (
                          <span className="font-bold uppercase text-emerald-700">
                            Status: {ownSubmission.status}
                            {ownSubmission.status === 'graded' && ownSubmission.marks !== undefined
                              ? ` · Score: ${ownSubmission.marks}/${activeAssignment.maxMarks}`
                              : ''}
                          </span>
                        )}
                      </div>

                      {ownSubmission?.feedback && (
                        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900">
                          <strong>Teacher Feedback:</strong> {ownSubmission.feedback}
                        </div>
                      )}

                      <textarea
                        rows={4}
                        value={submissionText}
                        onChange={(e) => setSubmissionText(e.target.value)}
                        placeholder="Write your answer summary, notes, or solution links..."
                        className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-slate-900"
                      />

                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <label className="flex items-center space-x-2 px-3 py-2 rounded-xl bg-white border border-slate-200 text-indigo-700 font-semibold cursor-pointer">
                          <Upload className="w-3.5 h-3.5" />
                          <span>{submissionFile ? submissionFile.name : 'Upload Submission File (PDF/Image/Doc)'}</span>
                          <input
                            type="file"
                            className="hidden"
                            onChange={(e) => setSubmissionFile(e.target.files?.[0] || null)}
                          />
                        </label>

                        <button
                          type="submit"
                          disabled={busyAction || activeAssignment.status === 'cancelled'}
                          className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-bold cursor-pointer"
                        >
                          {ownSubmission ? 'Update Submission' : 'Submit Assignment'}
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              ) : assignments.length === 0 ? (
                <p className="text-xs text-slate-500 py-4 text-center">No assignments published yet.</p>
              ) : (
                <div className="space-y-3">
                  {assignments.map((asg) => (
                    <div
                      key={asg.assignmentId}
                      className="p-4 rounded-2xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center space-x-2">
                          <h4 className="text-sm font-bold text-slate-900">{asg.title}</h4>
                          {asg.status === 'cancelled' && (
                            <span className="text-[11px] font-bold text-rose-700">CANCELLED</span>
                          )}
                        </div>
                        <p className="text-xs text-slate-500">
                          Due: <strong className="text-slate-800">{asg.dueAt}</strong> · Max Marks:{' '}
                          {asg.maxMarks} · By {asg.authorName}
                        </p>
                      </div>
                      <div className="flex items-center space-x-2">
                        {canManageClassroom && asg.status === 'active' && (
                          <button
                            type="button"
                            onClick={() =>
                              updateAssignmentStatus(activeClassroom.classroomId, asg.assignmentId, 'cancelled')
                            }
                            className="px-3 py-1.5 rounded-xl bg-white border border-rose-200 text-rose-700 text-xs font-semibold flex items-center space-x-1 cursor-pointer"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            <span>Cancel</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleOpenAssignmentDetail(asg)}
                          className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
                        >
                          {canManageClassroom ? 'Review Submissions' : 'Open & Submit'}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 3: STUDY MATERIALS */}
          {innerTab === 'materials' && (
            <div className="space-y-4">
              {canManageClassroom && (
                <form
                  onSubmit={handlePublishMaterial}
                  className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3 text-xs"
                >
                  <h3 className="font-bold text-slate-900">Upload Learning Material or Share Reference Link</h3>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <input
                      type="text"
                      required
                      value={matTitle}
                      onChange={(e) => setMatTitle(e.target.value)}
                      placeholder="Resource title (e.g. Module 2 Notes)"
                      className="bg-white border border-slate-200 rounded-xl px-3 py-2 text-slate-900"
                    />
                    <input
                      type="text"
                      value={matModuleTag}
                      onChange={(e) => setMatModuleTag(e.target.value)}
                      placeholder="Module tag (e.g. Module 2)"
                      className="bg-white border border-slate-200 rounded-xl px-3 py-2 text-slate-900"
                    />
                    <select
                      value={matType}
                      onChange={(e) => setMatType(e.target.value as 'document' | 'link' | 'notes')}
                      className="bg-white border border-slate-200 rounded-xl px-3 py-2 font-semibold text-slate-900"
                    >
                      <option value="link">Reference Link</option>
                      <option value="document">Uploaded Document</option>
                      <option value="notes">Lecture Notes</option>
                    </select>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <input
                      type="url"
                      value={matUrl}
                      onChange={(e) => setMatUrl(e.target.value)}
                      placeholder="External URL (https://...)"
                      className="bg-white border border-slate-200 rounded-xl px-3 py-2 text-slate-900"
                    />
                    <label className="bg-white border border-slate-200 rounded-xl px-3 py-2 flex items-center space-x-2 text-indigo-700 font-semibold cursor-pointer">
                      <Upload className="w-3.5 h-3.5" />
                      <span className="truncate">{matFile ? matFile.name : 'Or upload file to Firebase Storage'}</span>
                      <input
                        type="file"
                        className="hidden"
                        onChange={(e) => setMatFile(e.target.files?.[0] || null)}
                      />
                    </label>
                  </div>
                  <textarea
                    rows={2}
                    value={matDesc}
                    onChange={(e) => setMatDesc(e.target.value)}
                    placeholder="Short description for students"
                    className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-slate-900"
                  />
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={busyAction}
                      className="px-4 py-2 rounded-xl bg-indigo-600 text-white font-bold cursor-pointer"
                    >
                      Add Material
                    </button>
                  </div>
                </form>
              )}

              {materials.length === 0 ? (
                <p className="text-xs text-slate-500 py-4 text-center">No study materials uploaded yet.</p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {materials.map((mat) => (
                    <div key={mat.materialId} className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                      <div className="flex items-center justify-between text-[11px] text-slate-500">
                        <span className="font-bold text-indigo-700">{mat.moduleTag || mat.materialType}</span>
                        <span>{formatTimestamp(mat.createdAt)}</span>
                      </div>
                      <h4 className="text-sm font-bold text-slate-900">{mat.title}</h4>
                      {mat.description && <p className="text-xs text-slate-600">{mat.description}</p>}
                      <div className="flex items-center justify-between pt-1 text-xs">
                        <span className="text-slate-500">By {mat.authorName}</span>
                        {mat.url && (
                          <a
                            href={mat.url}
                            target="_blank"
                            rel="noreferrer"
                            className="text-indigo-700 font-bold hover:underline flex items-center space-x-1"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            <span>{mat.fileName || 'Open Resource'}</span>
                          </a>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 4: CLASSROOM DISCUSSION */}
          {innerTab === 'discussions' && (
            <div className="space-y-4">
              <div className="space-y-2.5 max-h-96 overflow-y-auto pr-1">
                {discussions.length === 0 ? (
                  <p className="text-xs text-slate-500 py-6 text-center">
                    Start a classroom discussion or ask a peer question below.
                  </p>
                ) : (
                  discussions.map((msg) => (
                    <div key={msg.discussionId} className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-1">
                      <div className="flex items-center justify-between text-[11px]">
                        <div className="flex items-center space-x-2">
                          <span className="font-bold text-slate-900">{msg.authorName}</span>
                          <span className="text-indigo-700 uppercase font-semibold">{msg.authorRole}</span>
                        </div>
                        <div className="flex items-center space-x-2 text-slate-400">
                          <span>{formatTimestamp(msg.createdAt)}</span>
                          <button
                            type="button"
                            onClick={() => handleReportDiscussion(msg)}
                            title="Report inappropriate message"
                            className="hover:text-rose-600 cursor-pointer"
                          >
                            <Flag className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                      <p className="text-xs text-slate-700 whitespace-pre-wrap">{msg.message}</p>
                    </div>
                  ))
                )}
              </div>

              <form onSubmit={handleSendDiscussion} className="flex items-center space-x-2 pt-2 border-t border-slate-100">
                <input
                  type="text"
                  value={discInput}
                  onChange={(e) => setDiscInput(e.target.value)}
                  placeholder="Write a classroom message or question..."
                  className="flex-1 bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-xs text-slate-900"
                />
                <button
                  type="submit"
                  disabled={!discInput.trim()}
                  className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-bold flex items-center space-x-1.5 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Post</span>
                </button>
              </form>
            </div>
          )}

          {/* TAB 5: TEACHING LOG */}
          {innerTab === 'teaching_log' && (
            <div className="space-y-4">
              {canManageClassroom && (
                <form
                  onSubmit={handleAddTeachingLog}
                  className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3 text-xs"
                >
                  <h3 className="font-bold text-slate-900">Record Topic Taught in Class</h3>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <input
                      type="text"
                      required
                      value={logSubject}
                      onChange={(e) => setLogSubject(e.target.value)}
                      placeholder="Subject"
                      className="bg-white border border-slate-200 rounded-xl px-3 py-2 text-slate-900"
                    />
                    <input
                      type="text"
                      required
                      value={logModule}
                      onChange={(e) => setLogModule(e.target.value)}
                      placeholder="Module (e.g. Module 2)"
                      className="bg-white border border-slate-200 rounded-xl px-3 py-2 text-slate-900"
                    />
                    <input
                      type="date"
                      required
                      value={logDate}
                      onChange={(e) => setLogDate(e.target.value)}
                      className="bg-white border border-slate-200 rounded-xl px-3 py-2 text-slate-900"
                    />
                  </div>
                  <input
                    type="text"
                    required
                    value={logTopic}
                    onChange={(e) => setLogTopic(e.target.value)}
                    placeholder="Topic taught in class"
                    className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-slate-900"
                  />
                  <textarea
                    rows={2}
                    value={logNotes}
                    onChange={(e) => setLogNotes(e.target.value)}
                    placeholder="Homework, textbook page references, or exam notes (optional)"
                    className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-slate-900"
                  />
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={busyAction}
                      className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer"
                    >
                      Save Teaching Log
                    </button>
                  </div>
                </form>
              )}

              {teachingLogs.length === 0 ? (
                <p className="text-xs text-slate-500 py-4 text-center">No teaching logs recorded yet.</p>
              ) : (
                <div className="space-y-2.5">
                  {teachingLogs.map((entry) => (
                    <div key={entry.logId} className="p-4 rounded-2xl bg-emerald-50/50 border border-emerald-200 space-y-1">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                        <span className="font-bold text-emerald-800">
                          {entry.subjectName} · {entry.moduleTitle}
                        </span>
                        <span className="font-mono font-bold text-slate-700">Taught: {entry.dateTaught}</span>
                      </div>
                      <h4 className="text-sm font-bold text-slate-900">{entry.topicTaught}</h4>
                      {entry.notes && <p className="text-xs text-slate-700">{entry.notes}</p>}
                      <p className="text-[11px] text-slate-500">Recorded by {entry.authorName}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
