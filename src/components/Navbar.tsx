import React, { useState, useEffect } from 'react';
import { Flame, Sparkles, Clock, Info, Bell, LogIn } from 'lucide-react';
import { PlatformUser, UserProfile } from '../types';

interface NavbarProps {
  profile: UserProfile;
  activeSemester: 1 | 2;
  onSelectSemester: (sem: 1 | 2) => void;
  streakDays: number;
  dueRevisionsCount: number;
  unreadNotificationsCount: number;
  platformUser: PlatformUser | null;
  onOpenRevisions: () => void;
  onOpenGemini: () => void;
  onOpenProfile: () => void;
  onOpenLearnAbout: () => void;
  onOpenNotifications: () => void;
  onOpenAuth: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  profile,
  activeSemester,
  onSelectSemester,
  streakDays,
  unreadNotificationsCount,
  platformUser,
  onOpenGemini,
  onOpenProfile,
  onOpenLearnAbout,
  onOpenNotifications,
  onOpenAuth,
}) => {
  const effectiveName =
    platformUser?.displayName || (profile.name && profile.name.trim() !== '' ? profile.name : 'Student');
  const initial = effectiveName.charAt(0).toUpperCase() || 'S';

  const [istTime, setIstTime] = useState<string>('');
  const [sessionSeconds, setSessionSeconds] = useState<number>(0);

  useEffect(() => {
    const updateTime = () => {
      try {
        const timeStr = new Date().toLocaleTimeString('en-IN', {
          timeZone: 'Asia/Kolkata',
          hour: '2-digit',
          minute: '2-digit',
          hour12: true,
        });
        setIstTime(timeStr);
      } catch {
        setIstTime(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
      }
    };

    updateTime();
    const interval = setInterval(() => {
      updateTime();
      setSessionSeconds((prev) => prev + 1);
    }, 1000);

    return () => clearInterval(interval);
  }, []);

  const sessionMinutes = Math.floor(sessionSeconds / 60);
  const formattedSessionTime =
    sessionMinutes < 60
      ? `${sessionMinutes} ${sessionMinutes === 1 ? 'min' : 'mins'}`
      : `${Math.floor(sessionMinutes / 60)}h ${sessionMinutes % 60}m`;

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200/80 text-slate-800 shadow-xs">
      {/* Desktop & Tablet Layout */}
      <div className="hidden sm:flex max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-18 items-center justify-between gap-3">
        {/* Brand + Learn About Dhronisync4 Icon */}
        <div className="flex items-center space-x-3">
          <div className="w-11 h-11 rounded-xl bg-[#f7f6f2] border border-slate-200/90 overflow-hidden flex items-center justify-center shadow-sm shrink-0">
            <img
              src="/assets/aistudio/image_b7e98fa1.png"
              alt="Dhronisync4 Academic Platform Logo"
              className="w-full h-full object-contain"
            />
          </div>
          <div>
            <div className="flex items-center space-x-1.5">
              <span className="font-bold text-lg tracking-tight text-slate-900">Dhronisync4</span>
              <button
                type="button"
                id="btn-learn-about-desktop"
                onClick={onOpenLearnAbout}
                title="What's in Dhronisync4? (Video Guide & Voice Walkthrough)"
                aria-label="What's in Dhronisync4? Video Guide"
                className="p-1 rounded-lg text-slate-500 hover:text-indigo-700 hover:bg-indigo-50 transition-colors cursor-pointer"
              >
                <Info className="w-4 h-4" />
              </button>
              <span className="text-[11px] text-slate-500 font-semibold hidden md:inline">
                · VTU 2025–2026
              </span>
            </div>
            <p className="text-xs text-slate-500">AIT Chikkamagaluru · CSE-A, CSE-B & AI/ML</p>
          </div>
        </div>

        {/* Semester Selector */}
        <div className="flex items-center bg-slate-100/90 p-1 rounded-2xl border border-slate-200/80">
          <button
            id="btn-semester-1-desktop"
            onClick={() => onSelectSemester(1)}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-xl transition-all cursor-pointer ${
              activeSemester === 1
                ? 'bg-white text-indigo-600 shadow-sm border border-slate-200/60 font-bold'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            Semester 1
          </button>
          <button
            id="btn-semester-2-desktop"
            onClick={() => onSelectSemester(2)}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-xl transition-all cursor-pointer ${
              activeSemester === 2
                ? 'bg-white text-indigo-600 shadow-sm border border-slate-200/60 font-bold'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            Semester 2
          </button>
        </div>

        {/* Right Controls */}
        <div className="flex items-center space-x-2">
          <div
            className="hidden xl:flex items-center space-x-2 bg-slate-50 border border-slate-200/90 px-3 py-1.5 rounded-xl text-slate-700 text-xs font-medium tabular-nums"
            title="Indian Standard Time (IST / GMT+5:30) and active study duration"
          >
            <Clock className="w-3.5 h-3.5 text-indigo-600" />
            <span className="font-semibold text-slate-900">{formattedSessionTime}</span>
            <span className="text-slate-300">|</span>
            <span className="text-[11px] text-slate-500">IST {istTime}</span>
          </div>

          <div
            className="flex items-center space-x-1.5 bg-amber-50 border border-amber-200/80 px-2.5 py-1.5 rounded-xl text-amber-700 text-xs font-semibold tabular-nums"
            title="Current Daily Study Streak"
          >
            <Flame className="w-4 h-4 text-amber-500 fill-amber-500" />
            <span>{streakDays}d</span>
          </div>

          <button
            type="button"
            onClick={onOpenNotifications}
            title="Notifications"
            className="relative p-2 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-700 cursor-pointer"
          >
            <Bell className="w-4 h-4" />
            {unreadNotificationsCount > 0 && (
              <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center">
                {unreadNotificationsCount > 9 ? '9+' : unreadNotificationsCount}
              </span>
            )}
          </button>

          <button
            id="btn-nav-gemini-ai"
            onClick={onOpenGemini}
            className="hidden lg:flex items-center space-x-1.5 bg-indigo-600 hover:bg-indigo-700 text-white px-3.5 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5 text-indigo-200" />
            <span>Ask AI</span>
          </button>

          <button
            type="button"
            onClick={onOpenAuth}
            className="px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center space-x-1.5 cursor-pointer"
          >
            <LogIn className="w-3.5 h-3.5" />
            <span className="hidden md:inline">
              {platformUser ? platformUser.role.toUpperCase() : 'Sign In'}
            </span>
          </button>

          <button
            id="btn-profile-trigger-desktop"
            onClick={onOpenProfile}
            className="flex items-center space-x-2 pl-2 border-l border-slate-200 text-left hover:opacity-90 cursor-pointer"
          >
            <div className="w-8 h-8 rounded-full bg-indigo-50 border border-indigo-200 flex items-center justify-center text-xs font-bold text-indigo-600">
              {initial}
            </div>
            <div className="hidden xl:block">
              <p className="text-xs font-bold text-slate-900 leading-tight max-w-[110px] truncate">
                {effectiveName}
              </p>
              <p className="text-[11px] text-slate-500">
                {profile.branch} · Sem {activeSemester}
              </p>
            </div>
          </button>
        </div>
      </div>

      {/* Mobile Dedicated Layout (keeps Semester 1/2, Streak, Learn icon, and Student Details strictly framed) */}
      <div className="sm:hidden px-3.5 py-2.5 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center space-x-2 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#f7f6f2] border border-slate-200/90 overflow-hidden flex items-center justify-center shrink-0">
              <img
                src="/assets/aistudio/image_b7e98fa1.png"
                alt="Dhronisync4 Logo"
                className="w-full h-full object-contain"
              />
            </div>
            <div className="min-w-0">
              <div className="flex items-center space-x-1">
                <span className="font-extrabold text-sm text-slate-900 tracking-tight truncate">
                  Dhronisync4
                </span>
                <button
                  type="button"
                  id="btn-learn-about-mobile"
                  onClick={onOpenLearnAbout}
                  title="Learn About Dhronisync4"
                  aria-label="Learn About Dhronisync4"
                  className="p-1 rounded-md text-indigo-600 hover:bg-indigo-50 cursor-pointer shrink-0"
                >
                  <Info className="w-3.5 h-3.5" />
                </button>
              </div>
              <p className="text-[10px] text-slate-500 truncate">AIT Chikkamagaluru</p>
            </div>
          </div>

          <div className="flex items-center space-x-1.5 shrink-0">
            <div
              className="flex items-center space-x-1 bg-amber-50 border border-amber-200/90 px-2 py-1 rounded-xl text-amber-700 text-xs font-bold shrink-0 tabular-nums"
              title="Current Daily Study Streak"
            >
              <Flame className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
              <span>{streakDays}d</span>
            </div>

            <button
              type="button"
              onClick={onOpenNotifications}
              aria-label="Notifications"
              className="relative p-1.5 rounded-xl bg-slate-50 border border-slate-200 text-slate-700 cursor-pointer"
            >
              <Bell className="w-3.5 h-3.5" />
              {unreadNotificationsCount > 0 && (
                <span className="absolute -top-1 -right-1 w-3.5 h-3.5 rounded-full bg-rose-600 text-white text-[9px] font-bold flex items-center justify-center">
                  {unreadNotificationsCount}
                </span>
              )}
            </button>

            <button
              id="btn-profile-trigger-mobile"
              onClick={onOpenProfile}
              className="flex items-center space-x-1.5 pl-1.5 pr-2 py-1 bg-slate-50 hover:bg-slate-100 rounded-xl border border-slate-200/90 text-left cursor-pointer shrink-0"
            >
              <div className="w-6 h-6 rounded-full bg-indigo-600 text-white flex items-center justify-center text-[10px] font-bold shrink-0">
                {initial}
              </div>
              <div className="flex flex-col text-left leading-none">
                <span className="text-[11px] font-bold text-slate-800 max-w-[60px] truncate">
                  {effectiveName.split(' ')[0]}
                </span>
                <span className="text-[9px] font-semibold text-indigo-600">{profile.branch}</span>
              </div>
            </button>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 pt-0.5">
          <div className="flex-1 grid grid-cols-2 bg-slate-100/90 p-0.5 rounded-xl border border-slate-200/90">
            <button
              id="btn-semester-1-mobile"
              onClick={() => onSelectSemester(1)}
              className={`py-1.5 text-xs font-bold rounded-lg transition-all text-center cursor-pointer ${
                activeSemester === 1
                  ? 'bg-white text-indigo-600 shadow-xs border border-slate-200/60'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              Semester 1
            </button>
            <button
              id="btn-semester-2-mobile"
              onClick={() => onSelectSemester(2)}
              className={`py-1.5 text-xs font-bold rounded-lg transition-all text-center cursor-pointer ${
                activeSemester === 2
                  ? 'bg-white text-indigo-600 shadow-xs border border-slate-200/60'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              Semester 2
            </button>
          </div>

          <button
            type="button"
            onClick={onOpenAuth}
            className="px-2.5 py-1.5 rounded-xl bg-slate-900 text-white text-[10px] font-bold shrink-0 cursor-pointer"
          >
            {platformUser ? platformUser.role.toUpperCase() : 'Sign In'}
          </button>
        </div>
      </div>
    </header>
  );
};
