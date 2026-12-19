import React, { useState } from 'react';
import {
  X,
  Mail,
  Lock,
  UserCheck,
  GraduationCap,
  LogOut,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
  KeyRound,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { AllowedBranch } from '../types';

interface AuthModalProps {
  onClose: () => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({ onClose }) => {
  const {
    firebaseUser,
    platformUser,
    teacherApplication,
    isAdmin,
    authError,
    clearAuthError,
    signInWithGoogle,
    signInWithEmail,
    registerWithEmail,
    resendVerificationEmail,
    requestPasswordReset,
    logout,
    refreshAccount,
  } = useAuth();

  const [mode, setMode] = useState<'signin' | 'register' | 'reset'>('signin');
  const [roleChoice, setRoleChoice] = useState<'student' | 'teacher'>('student');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [branch, setBranch] = useState<AllowedBranch>('AI/ML');
  const [usn, setUsn] = useState('');
  const [department, setDepartment] = useState('Computer Science & Engineering');
  const [designation, setDesignation] = useState('Assistant Professor');
  const [employeeId, setEmployeeId] = useState('');
  const [busy, setBusy] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const handleGoogleSignIn = async () => {
    setBusy(true);
    setStatusMessage(null);
    clearAuthError();
    try {
      await signInWithGoogle(
        mode === 'register' ? roleChoice : 'student',
        mode === 'register' && roleChoice === 'teacher'
          ? { department, designation, employeeId }
          : undefined
      );
      onClose();
    } catch {
      // authError rendered inline
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setStatusMessage(null);
    clearAuthError();
    try {
      if (mode === 'signin') {
        await signInWithEmail(email, password);
        onClose();
      } else if (mode === 'register') {
        await registerWithEmail({
          email,
          password,
          displayName,
          branch,
          usn,
          role: roleChoice,
          teacherMeta:
            roleChoice === 'teacher' ? { department, designation, employeeId } : undefined,
        });
        setStatusMessage(
          roleChoice === 'teacher'
            ? 'Account created! A verification email was sent and your teacher application is awaiting administrator approval.'
            : 'Account created! Please check your inbox to verify your email address.'
        );
      } else if (mode === 'reset') {
        await requestPasswordReset(email);
        setStatusMessage('Password reset email sent. Check your inbox and spam folder.');
      }
    } catch {
      // authError rendered inline
    } finally {
      setBusy(false);
    }
  };

  const handleResendVerification = async () => {
    setBusy(true);
    try {
      await resendVerificationEmail();
      setStatusMessage('Verification email sent. After clicking the link, press Refresh Status.');
    } catch {
      // handled
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs overflow-y-auto">
      <div className="bg-white border border-slate-200 w-full max-w-md rounded-[28px] shadow-2xl overflow-hidden my-auto">
        <div className="p-5 sm:p-6 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center space-x-2.5">
            <div className="w-11 h-11 rounded-xl bg-[#f7f6f2] border border-slate-200 overflow-hidden flex items-center justify-center shrink-0">
              <img
                src="/assets/aistudio/image_b7e98fa1.png"
                alt="Dhronisync4 Logo"
                className="w-full h-full object-contain"
              />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                {firebaseUser ? 'Dhronisync4 Account' : 'Sign in to Dhronisync4'}
              </h2>
              <p className="text-[11px] text-slate-500">AIT Chikkamagaluru Cloud Access</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-xl cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 sm:p-6 space-y-4 text-xs max-h-[80vh] overflow-y-auto">
          {authError && (
            <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 flex items-start space-x-2 leading-relaxed">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span>{authError}</span>
            </div>
          )}

          {statusMessage && (
            <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 flex items-start space-x-2 leading-relaxed">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <span>{statusMessage}</span>
            </div>
          )}

          {firebaseUser && platformUser ? (
            <div className="space-y-4">
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-slate-900">{platformUser.displayName}</span>
                  <span className="text-[11px] font-bold uppercase tracking-wide text-indigo-700">
                    {isAdmin ? 'Administrator' : platformUser.role}
                  </span>
                </div>
                <p className="text-slate-600">{firebaseUser.email}</p>
                <p className="text-[11px] text-slate-500">
                  Branch: <strong className="text-slate-800">{platformUser.branch}</strong> · Status:{' '}
                  <strong
                    className={
                      platformUser.approvalStatus === 'active'
                        ? 'text-emerald-700'
                        : platformUser.approvalStatus === 'pending'
                        ? 'text-amber-700'
                        : 'text-rose-700'
                    }
                  >
                    {platformUser.approvalStatus.toUpperCase()}
                  </strong>
                </p>
              </div>

              {!firebaseUser.emailVerified && (
                <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 space-y-2">
                  <p className="font-bold">Email Verification Recommended</p>
                  <p className="leading-relaxed">
                    Verified accounts are required for protected classroom submissions and admin actions.
                  </p>
                  <div className="flex items-center space-x-2 pt-1">
                    <button
                      type="button"
                      onClick={handleResendVerification}
                      disabled={busy}
                      className="px-3 py-1.5 rounded-xl bg-amber-600 text-white font-semibold cursor-pointer"
                    >
                      Resend Verification
                    </button>
                    <button
                      type="button"
                      onClick={() => refreshAccount()}
                      className="px-3 py-1.5 rounded-xl bg-white border border-amber-300 text-amber-900 font-semibold flex items-center space-x-1 cursor-pointer"
                    >
                      <RefreshCw className="w-3 h-3" />
                      <span>Refresh Status</span>
                    </button>
                  </div>
                </div>
              )}

              {teacherApplication && teacherApplication.status === 'pending' && (
                <div className="p-4 rounded-2xl bg-indigo-50 border border-indigo-200 text-indigo-900 space-y-1">
                  <p className="font-bold">Teacher Approval Pending</p>
                  <p className="leading-relaxed">
                    Your teacher application for {teacherApplication.department} is awaiting review from the institution administrator.
                  </p>
                </div>
              )}

              <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => refreshAccount()}
                  className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold flex items-center space-x-1.5 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Sync Account</span>
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await logout();
                    onClose();
                  }}
                  className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold flex items-center space-x-1.5 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Sign Out</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Mode switcher */}
              <div className="grid grid-cols-3 bg-slate-100 p-1 rounded-2xl border border-slate-200">
                <button
                  type="button"
                  onClick={() => {
                    setMode('signin');
                    clearAuthError();
                  }}
                  className={`py-2 rounded-xl font-bold cursor-pointer ${
                    mode === 'signin' ? 'bg-white text-indigo-700 shadow-2xs' : 'text-slate-600'
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('register');
                    clearAuthError();
                  }}
                  className={`py-2 rounded-xl font-bold cursor-pointer ${
                    mode === 'register' ? 'bg-white text-indigo-700 shadow-2xs' : 'text-slate-600'
                  }`}
                >
                  Register
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('reset');
                    clearAuthError();
                  }}
                  className={`py-2 rounded-xl font-bold cursor-pointer ${
                    mode === 'reset' ? 'bg-white text-indigo-700 shadow-2xs' : 'text-slate-600'
                  }`}
                >
                  Reset Password
                </button>
              </div>

              {mode === 'register' && (
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setRoleChoice('student')}
                    className={`p-3 rounded-2xl border text-left flex items-center space-x-2 cursor-pointer ${
                      roleChoice === 'student'
                        ? 'bg-indigo-50 border-indigo-300 text-indigo-900 font-bold'
                        : 'bg-slate-50 border-slate-200 text-slate-600'
                    }`}
                  >
                    <GraduationCap className="w-4 h-4 text-indigo-600 shrink-0" />
                    <div>
                      <div>Student</div>
                      <div className="text-[10px] font-normal text-slate-500">Instant access</div>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setRoleChoice('teacher')}
                    className={`p-3 rounded-2xl border text-left flex items-center space-x-2 cursor-pointer ${
                      roleChoice === 'teacher'
                        ? 'bg-indigo-50 border-indigo-300 text-indigo-900 font-bold'
                        : 'bg-slate-50 border-slate-200 text-slate-600'
                    }`}
                  >
                    <UserCheck className="w-4 h-4 text-indigo-600 shrink-0" />
                    <div>
                      <div>Teacher</div>
                      <div className="text-[10px] font-normal text-slate-500">Admin approval</div>
                    </div>
                  </button>
                </div>
              )}

              {/* Primary Google Sign-In */}
              {mode !== 'reset' && (
                <button
                  type="button"
                  onClick={handleGoogleSignIn}
                  disabled={busy}
                  className="w-full py-2.5 px-4 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white font-bold flex items-center justify-center space-x-2 cursor-pointer disabled:opacity-60"
                >
                  <span>
                    {mode === 'register' && roleChoice === 'teacher'
                      ? 'Continue with Google as Teacher'
                      : 'Continue with Google'}
                  </span>
                </button>
              )}

              <div className="flex items-center space-x-2 text-[11px] text-slate-400">
                <div className="flex-1 h-px bg-slate-200" />
                <span>or use email</span>
                <div className="flex-1 h-px bg-slate-200" />
              </div>

              <form onSubmit={handleSubmitForm} className="space-y-3">
                {mode === 'register' && (
                  <>
                    <div className="space-y-1">
                      <label className="font-semibold text-slate-600">Full Name</label>
                      <input
                        type="text"
                        required
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        placeholder="Enter your full name"
                        className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-slate-900"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <div className="space-y-1">
                        <label className="font-semibold text-slate-600">Branch</label>
                        <select
                          value={branch}
                          onChange={(e) => setBranch(e.target.value as AllowedBranch)}
                          className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-slate-900 font-semibold"
                        >
                          <option value="AI/ML">AI/ML</option>
                          <option value="CSE-A">CSE-A</option>
                          <option value="CSE-B">CSE-B</option>
                        </select>
                      </div>

                      {roleChoice === 'student' ? (
                        <div className="space-y-1">
                          <label className="font-semibold text-slate-600">USN (Optional)</label>
                          <input
                            type="text"
                            value={usn}
                            onChange={(e) => setUsn(e.target.value)}
                            placeholder="4AI25AI001"
                            className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-slate-900"
                          />
                        </div>
                      ) : (
                        <div className="space-y-1">
                          <label className="font-semibold text-slate-600">Employee ID</label>
                          <input
                            type="text"
                            value={employeeId}
                            onChange={(e) => setEmployeeId(e.target.value)}
                            placeholder="AIT-FAC-104"
                            className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-slate-900"
                          />
                        </div>
                      )}
                    </div>

                    {roleChoice === 'teacher' && (
                      <div className="grid grid-cols-2 gap-2.5">
                        <div className="space-y-1">
                          <label className="font-semibold text-slate-600">Department</label>
                          <input
                            type="text"
                            required
                            value={department}
                            onChange={(e) => setDepartment(e.target.value)}
                            className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-slate-900"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="font-semibold text-slate-600">Designation</label>
                          <input
                            type="text"
                            value={designation}
                            onChange={(e) => setDesignation(e.target.value)}
                            className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-slate-900"
                          />
                        </div>
                      </div>
                    )}
                  </>
                )}

                <div className="space-y-1">
                  <label className="font-semibold text-slate-600">Email Address</label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@aitckm.in or Gmail"
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-9 pr-3.5 py-2.5 text-slate-900"
                    />
                  </div>
                </div>

                {mode !== 'reset' && (
                  <div className="space-y-1">
                    <label className="font-semibold text-slate-600">Password</label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                      <input
                        type="password"
                        required
                        minLength={6}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Minimum 6 characters"
                        className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-9 pr-3.5 py-2.5 text-slate-900"
                      />
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full py-2.5 px-4 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold flex items-center justify-center space-x-2 cursor-pointer disabled:opacity-60"
                >
                  {mode === 'reset' && <KeyRound className="w-3.5 h-3.5" />}
                  <span>
                    {busy
                      ? 'Please wait...'
                      : mode === 'signin'
                      ? 'Sign In with Email'
                      : mode === 'register'
                      ? roleChoice === 'teacher'
                        ? 'Submit Teacher Registration'
                        : 'Create Student Account'
                      : 'Send Password Reset Email'}
                  </span>
                </button>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
