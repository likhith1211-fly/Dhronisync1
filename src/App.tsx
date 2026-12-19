import React, { useState, useEffect, useCallback } from 'react';
import { Menu, X, Sparkles, BrainCircuit, CloudUpload } from 'lucide-react';
import { VTU_SYLLABUS_DATA } from './data/vtuSyllabus';
import {
  Subject,
  Module,
  Topic,
  Subtopic,
  TopicProgress,
  UserProfile,
  DoubtItem,
  ExamGoal,
  TimetableSlot,
  SubtopicStatus,
  UserNotification,
} from './types';
import {
  loadProgressMap,
  saveProgressMap,
  updateSubtopicStatus,
  updateSubtopicProgress,
  loadUserProfile,
  saveUserProfile,
  loadDoubts,
  saveDoubts,
  loadExamGoals,
  saveExamGoals,
  loadTimetable,
  saveTimetable,
  getStudyStreak,
  getDueRevisions,
  formatDate,
} from './utils/storage';
import { useAuth } from './contexts/AuthContext';
import {
  fetchSyllabusTemplates,
  saveAcademicRecord,
  subscribeUserNotifications,
  updateOwnUserProfileCloud,
} from './services/firestoreService';
import { hasPendingLocalMigration, LocalInventory } from './utils/migration';

import { Navbar } from './components/Navbar';
import { Sidebar, ActiveTab } from './components/Sidebar';
import { DashboardView } from './components/DashboardView';
import { SyllabusView } from './components/SyllabusView';
import { StudyModeModal } from './components/StudyModeModal';
import { GeminiAssistantView } from './components/GeminiAssistantView';
import { DoubtTrackerView } from './components/DoubtTrackerView';
import { RevisionView } from './components/RevisionView';
import { ExamPrepView } from './components/ExamPrepView';
import { TimetableCalendarView } from './components/TimetableCalendarView';
import { AnalyticsView } from './components/AnalyticsView';
import { ProfileModal } from './components/ProfileModal';
import { CreatorView } from './components/CreatorView';
import { ClassroomsView } from './components/ClassroomsView';
import { AdminConsoleView } from './components/AdminConsoleView';
import { NotificationsView } from './components/NotificationsView';
import { LearnAboutView } from './components/LearnAboutView';
import { AuthModal } from './components/AuthModal';
import { MigrationModal } from './components/MigrationModal';

export default function App() {
  const { authReady, firebaseUser, platformUser, isAdmin } = useAuth();

  // Dynamic syllabus (default VTU data + any institution updates from Firestore)
  const [subjects, setSubjects] = useState<Subject[]>(VTU_SYLLABUS_DATA);

  // Main state (never wiped on boot; preserved in localStorage)
  const [profile, setProfile] = useState<UserProfile>(loadUserProfile());
  const [activeSemester, setActiveSemester] = useState<1 | 2>(profile.activeSemester || 1);
  const [activeTab, setActiveTab] = useState<ActiveTab>('dashboard');
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState<boolean>(false);

  // Persistence maps
  const [progressMap, setProgressMap] = useState<{ [subtopicId: string]: TopicProgress }>(
    loadProgressMap()
  );
  const [doubts, setDoubts] = useState<DoubtItem[]>(loadDoubts());
  const [examGoals, setExamGoals] = useState<ExamGoal[]>(loadExamGoals());
  const [timetable, setTimetable] = useState<TimetableSlot[]>(loadTimetable());

  // Streak & Due Revisions
  const [streakDays, setStreakDays] = useState<number>(getStudyStreak());
  const [dueRevisions, setDueRevisions] = useState<
    Array<{
      subtopicId: string;
      subtopicTitle: string;
      subjectName: string;
      moduleNumber: number;
      completedDate?: string;
    }>
  >([]);

  // Real-time user notifications
  const [notifications, setNotifications] = useState<UserNotification[]>([]);

  // Modals & Contextual states
  const [activeStudyTarget, setActiveStudyTarget] = useState<{
    subject: Subject;
    module: Module;
    topic: Topic;
    subtopic: Subtopic;
  } | null>(null);

  const [geminiContext, setGeminiContext] = useState<
    | {
        subject?: Subject;
        module?: Module;
        topic?: Topic;
        subtopic?: Subtopic;
      }
    | undefined
  >(undefined);

  const [isProfileModalOpen, setIsProfileModalOpen] = useState<boolean>(false);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState<boolean>(false);
  const [isMigrationModalOpen, setIsMigrationModalOpen] = useState<boolean>(false);
  const [pendingMigrationBanner, setPendingMigrationBanner] = useState<boolean>(false);

  // Sync configurable syllabus templates from Firestore when authenticated
  const refreshSyllabusTemplates = useCallback(async () => {
    if (!firebaseUser) return;
    try {
      const templates = await fetchSyllabusTemplates();
      if (templates.length > 0) {
        const overrideMap = new Map<string, Subject>();
        VTU_SYLLABUS_DATA.forEach((s) => overrideMap.set(s.id, s));
        templates.forEach((tpl) => {
          tpl.subjects?.forEach((sub) => {
            if (sub?.id) overrideMap.set(sub.id, sub);
          });
        });
        setSubjects(Array.from(overrideMap.values()));
      }
    } catch {
      // Fall back silently to bundled VTU syllabus
    }
  }, [firebaseUser]);

  useEffect(() => {
    if (authReady && firebaseUser) {
      void refreshSyllabusTemplates();
    }
  }, [authReady, firebaseUser, refreshSyllabusTemplates]);

  // Subscribe to user notifications when signed in
  useEffect(() => {
    if (!authReady || !firebaseUser) {
      setNotifications([]);
      return;
    }
    const unsub = subscribeUserNotifications(firebaseUser.uid, setNotifications);
    return () => unsub();
  }, [authReady, firebaseUser?.uid]);

  // Detect unmigrated local progress upon sign-in (without wiping local data)
  useEffect(() => {
    if (authReady && platformUser) {
      setPendingMigrationBanner(hasPendingLocalMigration(platformUser.uid));
    } else {
      setPendingMigrationBanner(false);
    }
  }, [authReady, platformUser?.uid]);

  // Sync revisions & streak whenever progressMap or subjects update
  useEffect(() => {
    setDueRevisions(getDueRevisions(subjects, progressMap));
    setStreakDays(getStudyStreak());
  }, [progressMap, subjects]);

  const syncRecordIfSignedIn = (
    recordId: 'progress' | 'doubts' | 'examGoals' | 'timetable',
    payload: Record<string, unknown>
  ) => {
    if (platformUser) {
      void saveAcademicRecord(platformUser.uid, recordId, payload).catch(() => {});
    }
  };

  // Helper to find full entity hierarchy by subtopicId
  const findEntitiesBySubtopicId = (subtopicId: string) => {
    for (const sub of subjects) {
      for (const mod of sub.modules) {
        for (const top of mod.topics) {
          for (const st of top.subtopics) {
            if (st.id === subtopicId) {
              return { subject: sub, module: mod, topic: top, subtopic: st };
            }
          }
        }
      }
    }
    return null;
  };

  // Status updates from Syllabus View
  const handleUpdateStatus = (subtopicId: string, newStatus: SubtopicStatus) => {
    const updated = updateSubtopicStatus(subtopicId, newStatus);
    const nextMap = { ...progressMap, [subtopicId]: updated };
    setProgressMap(nextMap);
    syncRecordIfSignedIn('progress', { items: nextMap });
  };

  // Open Study Mode
  const handleOpenStudyMode = (
    subject: Subject,
    module: Module,
    topic: Topic,
    subtopic: Subtopic
  ) => {
    setActiveStudyTarget({ subject, module, topic, subtopic });
  };

  const handleOpenStudyModeById = (subtopicId: string) => {
    const found = findEntitiesBySubtopicId(subtopicId);
    if (found) {
      setActiveStudyTarget(found);
    }
  };

  // Open Gemini with Syllabus context
  const handleAskGeminiContext = (
    subject: Subject,
    module: Module,
    topic: Topic,
    subtopic: Subtopic
  ) => {
    setGeminiContext({ subject, module, topic, subtopic });
    setActiveTab('gemini');
  };

  // Save doubt from anywhere
  const handleAddDoubt = (newDoubtData: Omit<DoubtItem, 'id' | 'createdAt'>) => {
    const newDoubt: DoubtItem = {
      ...newDoubtData,
      id: `doubt-${Date.now()}`,
      createdAt: formatDate(new Date()),
    };
    const updated = [newDoubt, ...doubts];
    setDoubts(updated);
    saveDoubts(updated);
    syncRecordIfSignedIn('doubts', { items: updated });
  };

  const handleResolveDoubt = (doubtId: string, answer?: string) => {
    const updated = doubts.map((d) =>
      d.id === doubtId ? { ...d, status: 'resolved' as const, answer: answer || d.answer } : d
    );
    setDoubts(updated);
    saveDoubts(updated);
    syncRecordIfSignedIn('doubts', { items: updated });
  };

  const handleDeleteDoubt = (doubtId: string) => {
    const updated = doubts.filter((d) => d.id !== doubtId);
    setDoubts(updated);
    saveDoubts(updated);
    syncRecordIfSignedIn('doubts', { items: updated });
  };

  // Timetable
  const handleAddTimetableSlot = (slotData: Omit<TimetableSlot, 'id'>) => {
    const newSlot: TimetableSlot = {
      ...slotData,
      id: `slot-${Date.now()}`,
    };
    const updated = [...timetable, newSlot];
    setTimetable(updated);
    saveTimetable(updated);
    syncRecordIfSignedIn('timetable', { slots: updated });
  };

  const handleDeleteTimetableSlot = (id: string) => {
    const updated = timetable.filter((s) => s.id !== id);
    setTimetable(updated);
    saveTimetable(updated);
    syncRecordIfSignedIn('timetable', { slots: updated });
  };

  const handleSaveProfile = (newProfile: UserProfile) => {
    setProfile(newProfile);
    saveUserProfile(newProfile);
    if (newProfile.activeSemester) {
      setActiveSemester(newProfile.activeSemester);
    }
    if (newProfile.branch !== profile.branch) {
      setTimetable(loadTimetable(newProfile.branch));
    }
    if (platformUser) {
      void updateOwnUserProfileCloud(platformUser.uid, {
        displayName: newProfile.name || platformUser.displayName,
        branch: newProfile.branch,
        usn: newProfile.usn,
        division: newProfile.division,
        college: newProfile.college,
        activeSemester: newProfile.activeSemester,
        dailyGoalMinutes: newProfile.dailyGoalMinutes,
      }).catch(() => {});
    }
  };

  const handleSelectSemester = (sem: 1 | 2) => {
    setActiveSemester(sem);
    const updated: UserProfile = { ...profile, activeSemester: sem };
    setProfile(updated);
    saveUserProfile(updated);
    if (platformUser) {
      void updateOwnUserProfileCloud(platformUser.uid, { activeSemester: sem }).catch(() => {});
    }
  };

  const handleMigrationComplete = (merged: LocalInventory) => {
    setProgressMap(merged.progress);
    setDoubts(merged.doubts);
    setExamGoals(merged.examGoals);
    setTimetable(merged.timetable);
    setStreakDays(merged.streak.currentStreak);
    setPendingMigrationBanner(false);
  };

  const unresolvedDoubtsCount = doubts.filter((d) => d.status === 'unresolved').length;
  const unreadNotificationsCount = notifications.filter((n) => !n.read).length;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 font-sans antialiased flex flex-col selection:bg-indigo-600 selection:text-white">
      {/* Top Navbar */}
      <Navbar
        profile={profile}
        activeSemester={activeSemester}
        onSelectSemester={handleSelectSemester}
        streakDays={streakDays}
        dueRevisionsCount={dueRevisions.length}
        unreadNotificationsCount={unreadNotificationsCount}
        platformUser={platformUser}
        onOpenRevisions={() => setActiveTab('revisions')}
        onOpenGemini={() => setActiveTab('gemini')}
        onOpenProfile={() => setIsProfileModalOpen(true)}
        onOpenLearnAbout={() => setActiveTab('learn_about')}
        onOpenNotifications={() => setActiveTab('notifications')}
        onOpenAuth={() => setIsAuthModalOpen(true)}
      />

      {/* Mobile Top Sub-bar */}
      <div className="lg:hidden flex items-center justify-between px-4 py-3 bg-white border-b border-slate-200/80 text-xs">
        <button
          onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
          className="flex items-center space-x-2 text-slate-700 hover:text-slate-900 font-semibold cursor-pointer"
        >
          {isMobileMenuOpen ? (
            <X className="w-5 h-5 text-indigo-600" />
          ) : (
            <Menu className="w-5 h-5 text-indigo-600" />
          )}
          <span className="capitalize">{activeTab.replace('_', ' ')}</span>
        </button>

        <div className="flex items-center space-x-2">
          <button
            onClick={() => setActiveTab('classrooms')}
            className="px-3 py-1.5 bg-slate-100 text-slate-800 rounded-xl text-xs font-bold cursor-pointer"
          >
            Classrooms
          </button>
          <button
            onClick={() => setActiveTab('gemini')}
            className="px-3 py-1.5 bg-indigo-50 text-indigo-700 border border-indigo-200 rounded-xl text-xs font-bold flex items-center space-x-1 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>AI Tutor</span>
          </button>
        </div>
      </div>

      <div className="flex-1 flex max-w-7xl w-full mx-auto">
        <Sidebar
          activeTab={activeTab}
          onSelectTab={setActiveTab}
          dueRevisionsCount={dueRevisions.length}
          unresolvedDoubtsCount={unresolvedDoubtsCount}
          unreadNotificationsCount={unreadNotificationsCount}
          isAdmin={isAdmin}
          canSyncCloud={Boolean(platformUser)}
          onOpenMigration={() => setIsMigrationModalOpen(true)}
          isMobileOpen={isMobileMenuOpen}
          onCloseMobile={() => setIsMobileMenuOpen(false)}
        />

        <main className="flex-1 lg:pl-64 p-4 sm:p-6 lg:p-8 min-w-0 space-y-5">
          {pendingMigrationBanner && platformUser && (
            <div className="p-4 rounded-2xl bg-indigo-50 border border-indigo-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
              <div className="flex items-start space-x-2.5 text-indigo-950">
                <CloudUpload className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
                <span>
                  Existing browser study progress was detected on this device. Back it up and merge it safely into your cloud account.
                </span>
              </div>
              <div className="flex items-center space-x-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setPendingMigrationBanner(false)}
                  className="px-3 py-1.5 rounded-xl bg-white border border-indigo-200 text-indigo-800 font-semibold cursor-pointer"
                >
                  Dismiss
                </button>
                <button
                  type="button"
                  onClick={() => setIsMigrationModalOpen(true)}
                  className="px-3.5 py-1.5 rounded-xl bg-indigo-600 text-white font-bold cursor-pointer"
                >
                  Review & Sync
                </button>
              </div>
            </div>
          )}

          {activeTab === 'dashboard' && (
            <DashboardView
              profile={profile}
              activeSemester={activeSemester}
              subjects={subjects}
              progressMap={progressMap}
              streakDays={streakDays}
              dueRevisions={dueRevisions}
              examGoals={examGoals}
              onNavigateToSyllabus={() => setActiveTab('syllabus')}
              onNavigateToStudyMode={(subtopicId) => handleOpenStudyModeById(subtopicId)}
              onNavigateToGemini={() => setActiveTab('gemini')}
              onNavigateToRevisions={() => setActiveTab('revisions')}
              onNavigateToExamPrep={() => setActiveTab('exam_prep')}
              onNavigateToTimetable={() => setActiveTab('timetable')}
              onNavigateToAnalytics={() => setActiveTab('analytics')}
              onRefreshStreak={() => setStreakDays(getStudyStreak())}
            />
          )}

          {activeTab === 'classrooms' && (
            <ClassroomsView subjects={subjects} onOpenAuth={() => setIsAuthModalOpen(true)} />
          )}

          {activeTab === 'syllabus' && (
            <SyllabusView
              subjects={subjects}
              activeSemester={activeSemester}
              progressMap={progressMap}
              onUpdateStatus={handleUpdateStatus}
              onUpdateProgressDetails={(subtopicId, details) => {
                const updated = updateSubtopicProgress(subtopicId, details);
                const nextMap = { ...progressMap, [subtopicId]: updated };
                setProgressMap(nextMap);
                syncRecordIfSignedIn('progress', { items: nextMap });
              }}
              onOpenStudyMode={handleOpenStudyMode}
              onAskGeminiContext={handleAskGeminiContext}
            />
          )}

          {activeTab === 'study_mode' && (
            <div className="space-y-6">
              <div className="bg-white border border-slate-200/80 rounded-[28px] p-6 sm:p-7 shadow-sm">
                <div className="flex items-center space-x-2 text-indigo-600 text-xs font-bold uppercase tracking-wider mb-1.5">
                  <BrainCircuit className="w-4 h-4" />
                  <span>Focused Deep Study Mode</span>
                </div>
                <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
                  Dedicated Topic Study Environment
                </h1>
                <p className="text-xs sm:text-sm text-slate-500 mt-1 max-w-2xl leading-relaxed">
                  Select any topic below or directly from the VTU Syllabus to enter focused learning with live focus timers, interactive checklists, personal notes, and contextual Gemini AI tutoring.
                </p>

                <div className="pt-4 flex flex-wrap gap-2.5">
                  <button
                    onClick={() => handleOpenStudyModeById('st-mat1-1')}
                    className="px-4 py-2 rounded-xl bg-slate-50 hover:bg-indigo-50 text-xs font-semibold text-slate-700 hover:text-indigo-700 border border-slate-200 hover:border-indigo-200 cursor-pointer"
                  >
                    Polar Coordinates (Maths-I)
                  </button>
                  <button
                    onClick={() => handleOpenStudyModeById('st-pic1-1')}
                    className="px-4 py-2 rounded-xl bg-slate-50 hover:bg-indigo-50 text-xs font-semibold text-slate-700 hover:text-indigo-700 border border-slate-200 hover:border-indigo-200 cursor-pointer"
                  >
                    C Program Structure & Compilation
                  </button>
                  <button
                    onClick={() => handleOpenStudyModeById('st-phy1-6')}
                    className="px-4 py-2 rounded-xl bg-slate-50 hover:bg-indigo-50 text-xs font-semibold text-slate-700 hover:text-indigo-700 border border-slate-200 hover:border-indigo-200 cursor-pointer"
                  >
                    Laser Interaction & Emission
                  </button>
                  <button
                    onClick={() => handleOpenStudyModeById('st-phy1-1')}
                    className="px-4 py-2 rounded-xl bg-slate-50 hover:bg-indigo-50 text-xs font-semibold text-slate-700 hover:text-indigo-700 border border-slate-200 hover:border-indigo-200 cursor-pointer"
                  >
                    de Broglie Matter Waves (Physics)
                  </button>
                </div>
              </div>

              <SyllabusView
                subjects={subjects}
                activeSemester={activeSemester}
                progressMap={progressMap}
                onUpdateStatus={handleUpdateStatus}
                onUpdateProgressDetails={(subtopicId, details) => {
                  const updated = updateSubtopicProgress(subtopicId, details);
                  const nextMap = { ...progressMap, [subtopicId]: updated };
                  setProgressMap(nextMap);
                  syncRecordIfSignedIn('progress', { items: nextMap });
                }}
                onOpenStudyMode={handleOpenStudyMode}
                onAskGeminiContext={handleAskGeminiContext}
              />
            </div>
          )}

          {activeTab === 'gemini' && (
            <GeminiAssistantView
              subjects={subjects}
              activeSemester={activeSemester}
              initialContext={geminiContext}
              onSaveDoubt={handleAddDoubt}
              onSaveNoteToTopic={(subtopicId, note) => {
                const updated = updateSubtopicProgress(subtopicId, { notes: note });
                const nextMap = { ...progressMap, [subtopicId]: updated };
                setProgressMap(nextMap);
                syncRecordIfSignedIn('progress', { items: nextMap });
              }}
            />
          )}

          {activeTab === 'revisions' && (
            <RevisionView
              subjects={subjects}
              progressMap={progressMap}
              onRefreshProgress={() => {
                const refreshed = loadProgressMap();
                setProgressMap(refreshed);
                syncRecordIfSignedIn('progress', { items: refreshed });
              }}
              onOpenStudyMode={handleOpenStudyModeById}
              onQuizWithAI={(_topicTitle, subjectName) => {
                const found = subjects.find((s) => s.shortName === subjectName);
                setGeminiContext({ subject: found });
                setActiveTab('gemini');
              }}
            />
          )}

          {activeTab === 'exam_prep' && (
            <ExamPrepView
              subjects={subjects}
              activeSemester={activeSemester}
              examGoals={examGoals}
              progressMap={progressMap}
              onOpenStudyMode={handleOpenStudyModeById}
              onAskGeminiStrategy={() => setActiveTab('gemini')}
              onUpdateExamGoals={(goals) => {
                setExamGoals(goals);
                saveExamGoals(goals);
                syncRecordIfSignedIn('examGoals', { items: goals });
              }}
            />
          )}

          {activeTab === 'doubts' && (
            <DoubtTrackerView
              doubts={doubts}
              subjects={subjects}
              onAddDoubt={handleAddDoubt}
              onResolveDoubt={handleResolveDoubt}
              onDeleteDoubt={handleDeleteDoubt}
            />
          )}

          {activeTab === 'timetable' && (
            <TimetableCalendarView
              timetable={timetable}
              subjects={subjects}
              activeBranch={profile.branch}
              onSwitchBranch={(b) => handleSaveProfile({ ...profile, branch: b })}
              onAddSlot={handleAddTimetableSlot}
              onDeleteSlot={handleDeleteTimetableSlot}
              onGenerateAIPlan={() => setActiveTab('gemini')}
            />
          )}

          {activeTab === 'notifications' && (
            <NotificationsView
              notifications={notifications}
              onNavigateTab={(t) => setActiveTab(t)}
              onOpenAuth={() => setIsAuthModalOpen(true)}
            />
          )}

          {activeTab === 'analytics' && (
            <AnalyticsView
              subjects={subjects}
              activeSemester={activeSemester}
              progressMap={progressMap}
              streakDays={streakDays}
              profile={profile}
            />
          )}

          {activeTab === 'admin' && (
            <AdminConsoleView
              subjects={subjects}
              onRefreshSyllabusTemplates={refreshSyllabusTemplates}
            />
          )}

          {activeTab === 'learn_about' && (
            <LearnAboutView onBack={() => setActiveTab('dashboard')} />
          )}

          {activeTab === 'creator' && <CreatorView onNavigateTab={(tab) => setActiveTab(tab)} />}
        </main>
      </div>

      {/* Footer */}
      <footer className="py-4 border-t border-slate-200/80 bg-white text-slate-500 text-xs">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex items-center space-x-2">
            <img
              src="/assets/aistudio/image_b7e98fa1.png"
              alt="Dhronisync4 Logo"
              className="w-6 h-6 rounded-md border border-slate-200 bg-[#f7f6f2] object-contain"
            />
            <span className="font-semibold text-slate-700">Dhronisync4 Academic Platform</span>
            <span>·</span>
            <span>AIT Chikkamagaluru (VTU 2025–2026)</span>
            <span>·</span>
            <span className="text-indigo-600 font-medium">CSE-A, CSE-B & AI/ML</span>
          </div>

          <div className="flex items-center space-x-2 text-slate-600">
            <button
              type="button"
              onClick={() => setActiveTab('learn_about')}
              className="text-indigo-600 font-semibold hover:underline cursor-pointer mr-2"
            >
              Learn About Dhronisync4
            </button>
            <span className="text-slate-400">Curated & Managed:</span>
            <button
              onClick={() => setActiveTab('creator')}
              className="px-2.5 py-1 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-200 font-bold text-slate-900 tracking-wide transition-colors cursor-pointer"
            >
              Likhith.M.H
            </button>
          </div>
        </div>
      </footer>

      {activeStudyTarget && (
        <StudyModeModal
          subject={activeStudyTarget.subject}
          module={activeStudyTarget.module}
          topic={activeStudyTarget.topic}
          subtopic={activeStudyTarget.subtopic}
          progress={
            progressMap[activeStudyTarget.subtopic.id] || {
              subtopicId: activeStudyTarget.subtopic.id,
              status: 'not_started',
              timeSpentMinutes: 0,
              revisionDates: [],
              revisionsCompleted: 0,
            }
          }
          onClose={() => setActiveStudyTarget(null)}
          onProgressUpdated={(updated) => {
            const nextMap = { ...progressMap, [updated.subtopicId]: updated };
            setProgressMap(nextMap);
            syncRecordIfSignedIn('progress', { items: nextMap });
          }}
          onSaveDoubt={({ question, answer }) => {
            handleAddDoubt({
              subjectId: activeStudyTarget.subject.id,
              subjectName: activeStudyTarget.subject.shortName,
              topicId: activeStudyTarget.topic.id,
              topicTitle: activeStudyTarget.subtopic.title,
              question,
              answer,
              status: answer ? 'resolved' : 'unresolved',
            });
          }}
        />
      )}

      {isProfileModalOpen && (
        <ProfileModal
          profile={profile}
          onSaveProfile={handleSaveProfile}
          onClose={() => setIsProfileModalOpen(false)}
        />
      )}

      {isAuthModalOpen && <AuthModal onClose={() => setIsAuthModalOpen(false)} />}

      {isMigrationModalOpen && platformUser && (
        <MigrationModal
          uid={platformUser.uid}
          onMigrated={handleMigrationComplete}
          onClose={() => setIsMigrationModalOpen(false)}
        />
      )}
    </div>
  );
}
