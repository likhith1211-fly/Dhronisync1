import React, { useState } from 'react';
import { X, User, Building2, Save, RotateCcw, ShieldCheck } from 'lucide-react';
import { UserProfile, AllowedBranch } from '../types';
import { clearAllProgress } from '../utils/storage';

interface ProfileModalProps {
  profile: UserProfile;
  onSaveProfile: (profile: UserProfile) => void;
  onClose: () => void;
}

export const ProfileModal: React.FC<ProfileModalProps> = ({
  profile,
  onSaveProfile,
  onClose,
}) => {
  const [name, setName] = useState<string>(profile.name || '');
  const [usn, setUsn] = useState<string>(profile.usn || '');
  const [college, setCollege] = useState<string>(
    profile.college || 'Adichunchanagiri Institute of Technology, Chikkamagaluru'
  );
  const [branch, setBranch] = useState<AllowedBranch>(profile.branch || 'AI/ML');
  const [activeSemester, setActiveSemester] = useState<1 | 2>(profile.activeSemester || 1);
  const [division, setDivision] = useState<string>(profile.division || 'LH - 03 (Administrative Block)');
  const [dailyGoalMinutes, setDailyGoalMinutes] = useState<number>(profile.dailyGoalMinutes || 120);
  const [savedSuccess, setSavedSuccess] = useState<boolean>(false);
  const [confirmReset, setConfirmReset] = useState<boolean>(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const updatedProfile: UserProfile = {
      ...profile,
      name: name.trim(),
      usn: usn.trim(),
      college: college.trim(),
      branch,
      activeSemester,
      division: division.trim(),
      dailyGoalMinutes: Number(dailyGoalMinutes) || 120,
    };
    onSaveProfile(updatedProfile);
    setSavedSuccess(true);
    setTimeout(() => {
      onClose();
    }, 700);
  };

  const handleResetData = () => {
    clearAllProgress();
    window.location.reload();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
      <div className="bg-white border border-slate-200/80 w-full max-w-md rounded-[32px] shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        <div className="p-6 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center space-x-2.5 text-slate-900 font-bold text-base">
            <div className="w-8 h-8 rounded-xl bg-indigo-50 border border-indigo-100 flex items-center justify-center text-indigo-600">
              <User className="w-4 h-4" />
            </div>
            <span>Student Profile & Branch Settings</span>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {savedSuccess && (
          <div className="mx-6 mt-4 p-3 bg-emerald-50 border border-emerald-200 rounded-2xl flex items-center space-x-2 text-emerald-800 text-xs font-bold animate-in fade-in">
            <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>Profile saved successfully! Your details will be remembered across sessions.</span>
          </div>
        )}

        {confirmReset ? (
          <div className="p-6 space-y-4 text-xs">
            <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 space-y-2 text-rose-900">
              <p className="font-bold text-sm">Reset All Academic Progress?</p>
              <p className="text-rose-700 leading-relaxed">
                This will clear all syllabus checkboxes, custom notes, doubt records, and restore defaults.
              </p>
            </div>
            <div className="flex items-center justify-end space-x-3 pt-2">
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleResetData}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold cursor-pointer shadow-sm"
              >
                Yes, Reset Everything
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="p-6 space-y-3.5 text-xs max-h-[80vh] overflow-y-auto">
            <div className="space-y-1.5">
              <label className="text-slate-600 font-semibold flex items-center justify-between">
                <span>Student Name</span>
                <span className="text-[10px] text-slate-400 font-normal">Stored permanently</span>
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Enter your name (e.g. Likki)"
                className="w-full bg-slate-50 border border-slate-200 rounded-2xl px-4 py-2.5 text-slate-900 font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="text-slate-600 font-semibold">University USN</label>
                <input
                  type="text"
                  value={usn}
                  onChange={(e) => setUsn(e.target.value)}
                  placeholder="e.g. 4AI25AI001"
                  className="w-full bg-slate-50 border border-slate-200 rounded-2xl px-3.5 py-2.5 text-slate-900 font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-slate-600 font-semibold">Daily Goal (Mins)</label>
                <input
                  type="number"
                  min={15}
                  max={600}
                  step={15}
                  value={dailyGoalMinutes}
                  onChange={(e) => setDailyGoalMinutes(Number(e.target.value))}
                  className="w-full bg-slate-50 border border-slate-200 rounded-2xl px-3.5 py-2.5 text-slate-900 font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-slate-600 font-semibold">Engineering Branch (Strictly Restricted)</label>
              <select
                value={branch}
                onChange={(e) => setBranch(e.target.value as AllowedBranch)}
                className="w-full bg-slate-50 border border-slate-200 rounded-2xl px-4 py-2.5 text-slate-900 font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
              >
                <option value="AI/ML">Artificial Intelligence & Machine Learning (AI/ML)</option>
                <option value="CSE-A">Computer Science & Engineering - Section A (CSE-A)</option>
                <option value="CSE-B">Computer Science & Engineering - Section B (CSE-B)</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-slate-600 font-semibold">Classroom / Division</label>
              <input
                type="text"
                value={division}
                onChange={(e) => setDivision(e.target.value)}
                placeholder="e.g. LH - 03 (Administrative Block)"
                className="w-full bg-slate-50 border border-slate-200 rounded-2xl px-4 py-2.5 text-slate-900 font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-slate-600 font-semibold">College / Institute</label>
              <input
                type="text"
                value={college}
                onChange={(e) => setCollege(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-2xl px-4 py-2.5 text-slate-900 font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-slate-600 font-semibold">Active Semester</label>
              <div className="flex space-x-4 pt-1">
                <label className="flex items-center space-x-2 text-slate-700 font-medium cursor-pointer">
                  <input
                    type="radio"
                    name="sem"
                    checked={activeSemester === 1}
                    onChange={() => setActiveSemester(1)}
                    className="accent-indigo-600"
                  />
                  <span>Semester 1 (2025–2026 Scheme)</span>
                </label>
                <label className="flex items-center space-x-2 text-slate-700 font-medium cursor-pointer">
                  <input
                    type="radio"
                    name="sem"
                    checked={activeSemester === 2}
                    onChange={() => setActiveSemester(2)}
                    className="accent-indigo-600"
                  />
                  <span>Semester 2</span>
                </label>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="text-rose-600 hover:text-rose-700 font-semibold flex items-center space-x-1 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset Data</span>
              </button>

              <button
                type="submit"
                className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-2xl font-bold flex items-center space-x-2 shadow-md shadow-indigo-100 cursor-pointer"
              >
                <Save className="w-4 h-4" />
                <span>Save Profile</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
