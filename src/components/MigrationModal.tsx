import React, { useMemo, useState } from 'react';
import { X, CloudUpload, ShieldCheck, CheckCircle2, RotateCcw, AlertCircle } from 'lucide-react';
import {
  inspectLocalStudyData,
  LocalInventory,
  restoreLocalRecoveryBackup,
  runCloudMigration,
} from '../utils/migration';

interface MigrationModalProps {
  uid: string;
  onMigrated: (merged: LocalInventory) => void;
  onClose: () => void;
}

export const MigrationModal: React.FC<MigrationModalProps> = ({ uid, onMigrated, onClose }) => {
  const inventory = useMemo(() => inspectLocalStudyData(), []);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const handleMigrate = async () => {
    setBusy(true);
    setError(null);
    try {
      const merged = await runCloudMigration(uid);
      setDone(true);
      onMigrated(merged);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Cloud sync encountered an error.');
    } finally {
      setBusy(false);
    }
  };

  const handleRestore = () => {
    const ok = restoreLocalRecoveryBackup();
    if (ok) {
      window.location.reload();
    } else {
      setError('No pre-migration local backup was found in this browser.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs">
      <div className="bg-white border border-slate-200 w-full max-w-lg rounded-[28px] shadow-2xl overflow-hidden">
        <div className="p-5 sm:p-6 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center space-x-2.5">
            <div className="w-9 h-9 rounded-xl bg-indigo-50 border border-indigo-100 text-indigo-600 flex items-center justify-center">
              <CloudUpload className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">Sync Browser Study Data to Cloud</h2>
              <p className="text-[11px] text-slate-500">Non-destructive backup & merge into your Firebase account</p>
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

        <div className="p-5 sm:p-6 space-y-4 text-xs">
          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
            <p className="font-bold text-slate-900">What was found on this device:</p>
            <ul className="grid grid-cols-2 gap-2 text-slate-700">
              <li>Completed topics: <strong>{inventory.completedTopicsCount}</strong></li>
              <li>In-progress topics: <strong>{inventory.inProgressTopicsCount}</strong></li>
              <li>Saved topic notes: <strong>{inventory.notesCount}</strong></li>
              <li>Doubts logged: <strong>{inventory.doubts.length}</strong></li>
              <li>Exam goals: <strong>{inventory.examGoals.length}</strong></li>
              <li>Study streak days: <strong>{inventory.streak.currentStreak}</strong></li>
            </ul>
          </div>

          <div className="p-3.5 rounded-2xl bg-indigo-50 border border-indigo-100 text-indigo-900 flex items-start space-x-2 leading-relaxed">
            <ShieldCheck className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
            <span>
              Your existing local progress will <strong>not</strong> be deleted. Dhronisync4 creates a recoverable backup first and safely merges local completion dates, notes, and schedules with your cloud profile.
            </span>
          </div>

          {error && (
            <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 flex items-start space-x-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {done ? (
            <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 flex items-center space-x-2 font-bold">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>Your progress and profile are safely backed up and synced to the cloud!</span>
            </div>
          ) : null}

          <div className="flex items-center justify-between pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={handleRestore}
              className="text-slate-600 hover:text-slate-900 font-semibold flex items-center space-x-1 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Restore Local Backup</span>
            </button>

            <div className="flex items-center space-x-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold cursor-pointer"
              >
                {done ? 'Done' : 'Later'}
              </button>
              {!done && (
                <button
                  type="button"
                  onClick={handleMigrate}
                  disabled={busy}
                  className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white font-bold cursor-pointer"
                >
                  {busy ? 'Backing up & Merging...' : 'Backup & Sync Now'}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
