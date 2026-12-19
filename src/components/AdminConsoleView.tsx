import React, { useEffect, useState } from 'react';
import {
  ShieldCheck,
  UserCheck,
  Users,
  BookOpen,
  Flag,
  Activity,
  Settings,
  CheckCircle2,
  XCircle,
  RefreshCw,
  Archive,
  AlertCircle,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import {
  AllowedBranch,
  AuditLogEntry,
  Classroom,
  ContentReport,
  InstitutionConfig,
  NotificationLogEntry,
  PlatformUser,
  Subject,
  TeacherApplication,
} from '../types';
import {
  adminAssignTeacherToClassroom,
  adminFetchAllOverview,
  adminResolveReport,
  adminReviewTeacherApplication,
  adminToggleArchiveClassroom,
  adminUpdateUserStatus,
  fetchInstitutionConfig,
  saveInstitutionConfig,
  saveSyllabusTemplate,
} from '../services/firestoreService';

interface AdminConsoleViewProps {
  subjects: Subject[];
  onRefreshSyllabusTemplates: () => Promise<void>;
}

type AdminTab = 'teachers' | 'classrooms' | 'users' | 'reports' | 'logs' | 'settings';

export const AdminConsoleView: React.FC<AdminConsoleViewProps> = ({
  subjects,
  onRefreshSyllabusTemplates,
}) => {
  const { platformUser, isAdmin, getIdToken } = useAuth();
  const [tab, setTab] = useState<AdminTab>('teachers');
  const [loading, setLoading] = useState(false);
  const [banner, setBanner] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [teacherApps, setTeacherApps] = useState<TeacherApplication[]>([]);
  const [users, setUsers] = useState<PlatformUser[]>([]);
  const [classrooms, setClassrooms] = useState<Classroom[]>([]);
  const [reports, setReports] = useState<ContentReport[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [notificationLogs, setNotificationLogs] = useState<NotificationLogEntry[]>([]);
  const [instConfig, setInstConfig] = useState<InstitutionConfig>({
    institutionId: 'ait-chikkamagaluru',
    name: 'Adichunchanagiri Institute of Technology',
    shortName: 'AIT',
    location: 'Chikkamagaluru, Karnataka',
    academicScheme: 'VTU 2025-2026 Scheme',
    allowedBranches: ['AI/ML', 'CSE-A', 'CSE-B'],
    allowTeacherRegistration: true,
    maintenanceMode: false,
  });
  const [jiraMessage, setJiraMessage] = useState<string>('');
  const [assignSelections, setAssignSelections] = useState<Record<string, string>>({});

  const loadData = async () => {
    if (!isAdmin) return;
    setLoading(true);
    try {
      const [overview, cfg] = await Promise.all([
        adminFetchAllOverview(),
        fetchInstitutionConfig(),
      ]);
      setTeacherApps(overview.teacherApps);
      setUsers(overview.users);
      setClassrooms(overview.classrooms);
      setReports(overview.reports);
      setAuditLogs(overview.auditLogs);
      setNotificationLogs(overview.notificationLogs);
      if (cfg) setInstConfig(cfg);

      const token = await getIdToken();
      if (token) {
        const jResp = await fetch('/api/integrations/jira/status', {
          headers: { Authorization: `Bearer ${token}` },
        });
        const jData = (await jResp.json().catch(() => null)) as { message?: string } | null;
        if (jData?.message) setJiraMessage(jData.message);
      }
    } catch (err) {
      setBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to load admin console data.',
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isAdmin) {
      void loadData();
    }
  }, [isAdmin]);

  if (!isAdmin || !platformUser) {
    return (
      <div className="bg-white border border-slate-200 rounded-[28px] p-8 text-center space-y-2">
        <ShieldCheck className="w-8 h-8 text-rose-600 mx-auto" />
        <h2 className="text-lg font-bold text-slate-900">Administrator Access Required</h2>
        <p className="text-xs text-slate-500 max-w-md mx-auto">
          Only server-verified institution administrators provisioned in Firestore may manage teacher approvals, classroom assignments, and platform settings.
        </p>
      </div>
    );
  }

  const approvedTeachers = users.filter((u) => u.role === 'teacher' && u.approvalStatus === 'active');

  const handleTeacherDecision = async (teacherUid: string, decision: 'approved' | 'rejected') => {
    try {
      await adminReviewTeacherApplication({
        teacherUid,
        adminUid: platformUser.uid,
        decision,
      });
      setBanner({ type: 'ok', text: `Teacher application ${decision}.` });
      await loadData();
    } catch (err) {
      setBanner({ type: 'err', text: err instanceof Error ? err.message : 'Action failed.' });
    }
  };

  const handleAssignTeacher = async (classroomId: string) => {
    const selectedTeacherUid = assignSelections[classroomId];
    const teacher = approvedTeachers.find((t) => t.uid === selectedTeacherUid);
    if (!teacher) return;
    try {
      await adminAssignTeacherToClassroom({
        classroomId,
        teacherUid: teacher.uid,
        teacherName: teacher.displayName,
        adminUid: platformUser.uid,
      });
      setBanner({ type: 'ok', text: `Assigned ${teacher.displayName} to classroom.` });
      await loadData();
    } catch (err) {
      setBanner({ type: 'err', text: err instanceof Error ? err.message : 'Assignment failed.' });
    }
  };

  const handleSaveInstitution = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await saveInstitutionConfig(instConfig, platformUser.uid);
      setBanner({ type: 'ok', text: 'Institution platform settings saved to Firestore.' });
    } catch (err) {
      setBanner({ type: 'err', text: err instanceof Error ? err.message : 'Failed to save settings.' });
    }
  };

  const handlePublishSyllabusTemplates = async () => {
    try {
      const sem1 = subjects.filter((s) => s.semester === 1);
      const sem2 = subjects.filter((s) => s.semester === 2);
      await Promise.all([
        saveSyllabusTemplate('vtu_2025_sem1', 'VTU 2025-2026 Semester 1', 1, sem1, platformUser.uid),
        saveSyllabusTemplate('vtu_2025_sem2', 'VTU 2025-2026 Semester 2', 2, sem2, platformUser.uid),
      ]);
      await onRefreshSyllabusTemplates();
      setBanner({ type: 'ok', text: 'Syllabus scheme published to Firestore syllabusTemplates collection.' });
    } catch (err) {
      setBanner({ type: 'err', text: err instanceof Error ? err.message : 'Failed to publish syllabus scheme.' });
    }
  };

  const pendingTeacherCount = teacherApps.filter((a) => a.status === 'pending').length;
  const openReportCount = reports.filter((r) => r.status === 'open').length;

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200/80 rounded-[28px] p-6 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center space-x-2 text-xs font-bold uppercase tracking-wider text-indigo-600">
              <ShieldCheck className="w-4 h-4" />
              <span>Institution Administrator Console</span>
            </div>
            <h1 className="text-2xl font-bold text-slate-900 mt-1">
              {instConfig.name}
            </h1>
            <p className="text-xs text-slate-500">
              Approve teacher registrations, manage classrooms, review content reports, and configure academic schemes.
            </p>
          </div>

          <button
            type="button"
            onClick={() => loadData()}
            disabled={loading}
            className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold flex items-center space-x-1.5 cursor-pointer self-start"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh Data</span>
          </button>
        </div>

        {banner && (
          <div
            className={`p-3.5 rounded-2xl border text-xs flex items-center justify-between ${
              banner.type === 'ok'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-rose-50 border-rose-200 text-rose-900'
            }`}
          >
            <div className="flex items-center space-x-2">
              {banner.type === 'ok' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              ) : (
                <AlertCircle className="w-4 h-4 text-rose-600" />
              )}
              <span>{banner.text}</span>
            </div>
            <button type="button" onClick={() => setBanner(null)} className="font-bold underline cursor-pointer">
              Dismiss
            </button>
          </div>
        )}

        <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-100">
          {[
            { id: 'teachers', label: `Teacher Approvals (${pendingTeacherCount})`, icon: UserCheck },
            { id: 'classrooms', label: `Classrooms (${classrooms.length})`, icon: BookOpen },
            { id: 'users', label: `Users (${users.length})`, icon: Users },
            { id: 'reports', label: `Reports (${openReportCount})`, icon: Flag },
            { id: 'logs', label: 'Audit & Delivery Logs', icon: Activity },
            { id: 'settings', label: 'Platform & Syllabus Config', icon: Settings },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id as AdminTab)}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center space-x-1.5 cursor-pointer ${
                  tab === item.id
                    ? 'bg-indigo-600 text-white'
                    : 'bg-slate-50 text-slate-600 border border-slate-200 hover:bg-slate-100'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* TAB: TEACHER APPLICATIONS */}
      {tab === 'teachers' && (
        <div className="bg-white border border-slate-200/80 rounded-[28px] p-6 shadow-sm space-y-3 text-xs">
          <h2 className="text-base font-bold text-slate-900">Teacher Registration Queue</h2>
          {teacherApps.length === 0 ? (
            <p className="text-slate-500 py-4">No teacher applications submitted yet.</p>
          ) : (
            teacherApps.map((app) => (
              <div
                key={app.uid}
                className="p-4 rounded-2xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-1">
                  <div className="flex items-center space-x-2">
                    <span className="text-sm font-bold text-slate-900">{app.displayName}</span>
                    <span
                      className={`font-bold uppercase text-[10px] ${
                        app.status === 'approved'
                          ? 'text-emerald-700'
                          : app.status === 'rejected'
                          ? 'text-rose-700'
                          : 'text-amber-700'
                      }`}
                    >
                      {app.status}
                    </span>
                  </div>
                  <p className="text-slate-600">
                    {app.email} · {app.department} {app.designation ? `(${app.designation})` : ''}
                    {app.employeeId ? ` · ID: ${app.employeeId}` : ''}
                  </p>
                </div>

                {app.status === 'pending' && (
                  <div className="flex items-center space-x-2">
                    <button
                      type="button"
                      onClick={() => handleTeacherDecision(app.uid, 'approved')}
                      className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold flex items-center space-x-1 cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Approve</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleTeacherDecision(app.uid, 'rejected')}
                      className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold flex items-center space-x-1 cursor-pointer"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      <span>Reject</span>
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {/* TAB: CLASSROOMS */}
      {tab === 'classrooms' && (
        <div className="bg-white border border-slate-200/80 rounded-[28px] p-6 shadow-sm space-y-3 text-xs">
          <h2 className="text-base font-bold text-slate-900">Institution Classrooms</h2>
          {classrooms.length === 0 ? (
            <p className="text-slate-500">No classrooms created yet.</p>
          ) : (
            classrooms.map((cls) => (
              <div
                key={cls.classroomId}
                className="p-4 rounded-2xl bg-slate-50 border border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
              >
                <div>
                  <div className="font-mono text-[11px] font-bold text-indigo-700">
                    {cls.subjectCode} · {cls.section} · Sem {cls.semester} · Join: {cls.joinCode}
                  </div>
                  <div className="text-sm font-bold text-slate-900">{cls.name}</div>
                  <div className="text-slate-500">
                    Teacher: {cls.teacherName} · {cls.archived ? 'ARCHIVED' : 'Active'}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={assignSelections[cls.classroomId] || ''}
                    onChange={(e) =>
                      setAssignSelections((prev) => ({ ...prev, [cls.classroomId]: e.target.value }))
                    }
                    className="bg-white border border-slate-200 rounded-xl px-3 py-2 text-slate-800"
                  >
                    <option value="">Reassign approved teacher...</option>
                    {approvedTeachers.map((t) => (
                      <option key={t.uid} value={t.uid}>
                        {t.displayName} ({t.branch})
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => handleAssignTeacher(cls.classroomId)}
                    disabled={!assignSelections[cls.classroomId]}
                    className="px-3 py-2 rounded-xl bg-indigo-600 disabled:opacity-50 text-white font-bold cursor-pointer"
                  >
                    Assign
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await adminToggleArchiveClassroom({
                        classroomId: cls.classroomId,
                        adminUid: platformUser.uid,
                        archived: !cls.archived,
                      });
                      await loadData();
                    }}
                    className="px-3 py-2 rounded-xl bg-white border border-slate-200 text-slate-700 font-semibold flex items-center space-x-1 cursor-pointer"
                  >
                    <Archive className="w-3.5 h-3.5" />
                    <span>{cls.archived ? 'Restore' : 'Archive'}</span>
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* TAB: USERS */}
      {tab === 'users' && (
        <div className="bg-white border border-slate-200/80 rounded-[28px] p-6 shadow-sm space-y-3 text-xs">
          <h2 className="text-base font-bold text-slate-900">Registered Accounts</h2>
          {users.map((u) => (
            <div
              key={u.uid}
              className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-3"
            >
              <div>
                <div className="font-bold text-slate-900">
                  {u.displayName}{' '}
                  <span className="text-indigo-700 uppercase text-[10px]">· {u.role}</span>
                </div>
                <div className="text-slate-500">
                  Branch: {u.branch} · USN: {u.usn || '—'} · Status: {u.approvalStatus}
                </div>
              </div>
              {u.uid !== platformUser.uid && (
                <button
                  type="button"
                  onClick={async () => {
                    await adminUpdateUserStatus({
                      targetUid: u.uid,
                      adminUid: platformUser.uid,
                      approvalStatus: u.approvalStatus === 'suspended' ? 'active' : 'suspended',
                    });
                    await loadData();
                  }}
                  className="px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-slate-700 font-semibold cursor-pointer"
                >
                  {u.approvalStatus === 'suspended' ? 'Reactivate' : 'Suspend'}
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {/* TAB: REPORTS */}
      {tab === 'reports' && (
        <div className="bg-white border border-slate-200/80 rounded-[28px] p-6 shadow-sm space-y-3 text-xs">
          <h2 className="text-base font-bold text-slate-900">Reported Content Queue</h2>
          {reports.length === 0 ? (
            <p className="text-slate-500">No content reports filed.</p>
          ) : (
            reports.map((rep) => (
              <div key={rep.reportId} className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-900">
                    {rep.targetType} · {rep.targetId}
                  </span>
                  <span className="font-bold uppercase text-[11px] text-amber-700">{rep.status}</span>
                </div>
                <p className="text-slate-700">{rep.reason}</p>
                {rep.status === 'open' && (
                  <div className="flex space-x-2">
                    <button
                      type="button"
                      onClick={async () => {
                        await adminResolveReport({
                          reportId: rep.reportId,
                          adminUid: platformUser.uid,
                          status: 'resolved',
                        });
                        await loadData();
                      }}
                      className="px-3 py-1.5 rounded-xl bg-emerald-600 text-white font-bold cursor-pointer"
                    >
                      Mark Resolved
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await adminResolveReport({
                          reportId: rep.reportId,
                          adminUid: platformUser.uid,
                          status: 'dismissed',
                        });
                        await loadData();
                      }}
                      className="px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-slate-700 font-semibold cursor-pointer"
                    >
                      Dismiss
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {/* TAB: LOGS */}
      {tab === 'logs' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 text-xs">
          <div className="bg-white border border-slate-200/80 rounded-[28px] p-6 shadow-sm space-y-3">
            <h2 className="text-base font-bold text-slate-900">Administrator Audit Trail</h2>
            {auditLogs.length === 0 ? (
              <p className="text-slate-500">No audit entries yet.</p>
            ) : (
              auditLogs.map((log) => (
                <div key={log.logId} className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="font-bold text-slate-900">{log.action}</div>
                  <div className="text-slate-600">{log.summary}</div>
                </div>
              ))
            )}
          </div>

          <div className="bg-white border border-slate-200/80 rounded-[28px] p-6 shadow-sm space-y-3">
            <h2 className="text-base font-bold text-slate-900">Notification Delivery Logs</h2>
            {notificationLogs.length === 0 ? (
              <p className="text-slate-500">No notification dispatches logged yet.</p>
            ) : (
              notificationLogs.map((nlog) => (
                <div key={nlog.logId} className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-0.5">
                  <div className="flex items-center justify-between font-bold">
                    <span className="text-slate-900">
                      {nlog.type} · {nlog.channel}
                    </span>
                    <span
                      className={
                        nlog.status === 'sent'
                          ? 'text-emerald-700'
                          : nlog.status === 'failed'
                          ? 'text-rose-700'
                          : 'text-amber-700'
                      }
                    >
                      {nlog.status.toUpperCase()}
                    </span>
                  </div>
                  {nlog.errorMessage && <p className="text-rose-700">{nlog.errorMessage}</p>}
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* TAB: SETTINGS */}
      {tab === 'settings' && (
        <div className="bg-white border border-slate-200/80 rounded-[28px] p-6 shadow-sm space-y-6 text-xs">
          <form onSubmit={handleSaveInstitution} className="space-y-4">
            <h2 className="text-base font-bold text-slate-900">Institution & Platform Configuration</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="font-semibold text-slate-600">Institution Name</label>
                <input
                  type="text"
                  value={instConfig.name}
                  onChange={(e) => setInstConfig((p) => ({ ...p, name: e.target.value }))}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900"
                />
              </div>
              <div className="space-y-1">
                <label className="font-semibold text-slate-600">Active Academic Scheme</label>
                <input
                  type="text"
                  value={instConfig.academicScheme}
                  onChange={(e) => setInstConfig((p) => ({ ...p, academicScheme: e.target.value }))}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900"
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-4">
              <label className="flex items-center space-x-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={instConfig.allowTeacherRegistration}
                  onChange={(e) =>
                    setInstConfig((p) => ({ ...p, allowTeacherRegistration: e.target.checked }))
                  }
                  className="accent-indigo-600"
                />
                <span className="font-semibold text-slate-700">Allow new teacher registrations</span>
              </label>
              <label className="flex items-center space-x-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={instConfig.maintenanceMode}
                  onChange={(e) => setInstConfig((p) => ({ ...p, maintenanceMode: e.target.checked }))}
                  className="accent-indigo-600"
                />
                <span className="font-semibold text-slate-700">Maintenance banner</span>
              </label>
            </div>

            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold cursor-pointer"
            >
              Save Platform Settings
            </button>
          </form>

          <div className="pt-4 border-t border-slate-100 space-y-2">
            <h3 className="text-sm font-bold text-slate-900">Configurable Syllabus Templates</h3>
            <p className="text-slate-600">
              Publish the active VTU 2025–2026 Semester 1 & 2 structures to Firestore so institutional updates sync dynamically without redeploying frontend code.
            </p>
            <button
              type="button"
              onClick={handlePublishSyllabusTemplates}
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer"
            >
              Publish Syllabus Scheme to Firestore
            </button>
          </div>

          {jiraMessage && (
            <div className="pt-4 border-t border-slate-100 space-y-1">
              <h3 className="text-sm font-bold text-slate-900">Optional Jira Integration Module</h3>
              <p className="text-slate-600">{jiraMessage}</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
