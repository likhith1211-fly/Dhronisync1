import React, { useEffect, useState } from 'react';
import {
  Bell,
  CheckCheck,
  Smartphone,
  Mail,
  Info,
  Save,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import { getMessaging, getToken, isSupported } from 'firebase/messaging';
import { app } from '../firebase';
import { DEFAULT_NOTIFICATION_PREFS, useAuth } from '../contexts/AuthContext';
import { NotificationPreferences, UserNotification } from '../types';
import {
  disablePushDeviceToken,
  markNotificationRead,
  savePushDeviceToken,
  updateNotificationPreferences,
} from '../services/firestoreService';

interface NotificationsViewProps {
  notifications: UserNotification[];
  onNavigateTab: (tab: 'classrooms' | 'exam_prep' | 'revisions') => void;
  onOpenAuth: () => void;
}

export const NotificationsView: React.FC<NotificationsViewProps> = ({
  notifications,
  onNavigateTab,
  onOpenAuth,
}) => {
  const { firebaseUser, platformUser, privateProfile, refreshAccount } = useAuth();
  const [prefs, setPrefs] = useState<NotificationPreferences>(
    privateProfile?.notificationPreferences || DEFAULT_NOTIFICATION_PREFS
  );
  const [phone, setPhone] = useState(privateProfile?.phone || '');
  const [capabilitiesNote, setCapabilitiesNote] = useState<string>('');
  const [pushMessage, setPushMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [savedBanner, setSavedBanner] = useState(false);

  useEffect(() => {
    if (privateProfile?.notificationPreferences) {
      setPrefs(privateProfile.notificationPreferences);
    }
    if (privateProfile?.phone) {
      setPhone(privateProfile.phone);
    }
  }, [privateProfile]);

  useEffect(() => {
    fetch('/api/notifications/capabilities')
      .then((r) => r.json())
      .then((d: { requirementsNote?: string }) => {
        if (d.requirementsNote) setCapabilitiesNote(d.requirementsNote);
      })
      .catch(() => {});
  }, []);

  if (!firebaseUser || !platformUser) {
    return (
      <div className="bg-white border border-slate-200/80 rounded-[28px] p-8 text-center space-y-4">
        <Bell className="w-10 h-10 text-indigo-600 mx-auto" />
        <h2 className="text-xl font-bold text-slate-900">Notifications & Reminders</h2>
        <p className="text-xs text-slate-600 max-w-md mx-auto leading-relaxed">
          Sign in to receive real-time classroom announcements, assignment deadlines, teacher feedback alerts, and configure browser push or email notification preferences.
        </p>
        <button
          type="button"
          onClick={onOpenAuth}
          className="px-5 py-2.5 rounded-2xl bg-indigo-600 text-white text-xs font-bold cursor-pointer"
        >
          Sign In to Configure Notifications
        </button>
      </div>
    );
  }

  const unread = notifications.filter((n) => !n.read);

  const handleMarkAllRead = async () => {
    await Promise.all(unread.map((n) => markNotificationRead(platformUser.uid, n.notificationId)));
  };

  const handleSavePrefs = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedBanner(false);
    try {
      await updateNotificationPreferences(platformUser.uid, prefs, phone);
      await refreshAccount();
      setSavedBanner(true);
      setTimeout(() => setSavedBanner(false), 3000);
    } finally {
      setSaving(false);
    }
  };

  const handleEnableBrowserPush = async () => {
    setPushMessage(null);
    const deviceId = `web_${navigator.userAgent.replace(/[^a-zA-Z0-9]/g, '').slice(0, 18)}`;
    try {
      const supported = await isSupported();
      if (!supported || typeof Notification === 'undefined') {
        setPushMessage('This browser or preview frame does not support Web Push notifications.');
        return;
      }

      const permission = await Notification.requestPermission();
      if (permission !== 'granted') {
        setPushMessage('Notification permission was not granted in the browser.');
        return;
      }

      const vapidKey = (import.meta.env.VITE_FIREBASE_VAPID_KEY || '').trim();
      if (!vapidKey) {
        setPushMessage(
          'Browser permission granted, but VITE_FIREBASE_VAPID_KEY is not configured yet for FCM token registration. In-app notifications remain active.'
        );
        return;
      }

      const messaging = getMessaging(app);
      const token = await getToken(messaging, { vapidKey });
      if (!token) {
        setPushMessage('Could not obtain a browser push token.');
        return;
      }

      await savePushDeviceToken(platformUser.uid, deviceId, token, navigator.userAgent.slice(0, 100));
      setPrefs((p) => ({ ...p, push: true }));
      await updateNotificationPreferences(platformUser.uid, { ...prefs, push: true }, phone);
      setPushMessage('Browser push notifications enabled and device token registered.');
    } catch (err) {
      setPushMessage(err instanceof Error ? err.message : 'Unable to register browser push token.');
    }
  };

  const handleDisableBrowserPush = async () => {
    const deviceId = `web_${navigator.userAgent.replace(/[^a-zA-Z0-9]/g, '').slice(0, 18)}`;
    try {
      await disablePushDeviceToken(platformUser.uid, deviceId);
    } catch {
      // Token doc might not exist yet
    }
    const nextPrefs = { ...prefs, push: false };
    setPrefs(nextPrefs);
    await updateNotificationPreferences(platformUser.uid, nextPrefs, phone);
    setPushMessage('Push notifications opted out for this device.');
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left: Inbox */}
        <div className="lg:col-span-2 bg-white border border-slate-200/80 rounded-[28px] p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h1 className="text-xl font-bold text-slate-900">Notification Inbox</h1>
              <p className="text-xs text-slate-500">
                {unread.length} unread · Real-time classroom announcements, deadlines, and feedback
              </p>
            </div>
            {unread.length > 0 && (
              <button
                type="button"
                onClick={handleMarkAllRead}
                className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold flex items-center space-x-1.5 cursor-pointer"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                <span>Mark All Read</span>
              </button>
            )}
          </div>

          {notifications.length === 0 ? (
            <p className="text-xs text-slate-500 py-10 text-center">
              No notifications yet. Classroom updates and assignment alerts will appear here immediately.
            </p>
          ) : (
            <div className="space-y-2.5">
              {notifications.map((n) => (
                <div
                  key={n.notificationId}
                  onClick={() => {
                    if (!n.read) void markNotificationRead(platformUser.uid, n.notificationId);
                    if (n.linkTab === 'classrooms') onNavigateTab('classrooms');
                  }}
                  className={`p-4 rounded-2xl border text-xs cursor-pointer transition-colors ${
                    n.read
                      ? 'bg-slate-50 border-slate-200 text-slate-700'
                      : 'bg-indigo-50 border-indigo-200 text-slate-900'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-sm">{n.title}</span>
                    <span className="uppercase text-[10px] font-bold text-indigo-700">{n.type}</span>
                  </div>
                  <p className="mt-1 leading-relaxed">{n.body}</p>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Right: Preferences & Push / Email Controls */}
        <div className="space-y-5">
          <form
            onSubmit={handleSavePrefs}
            className="bg-white border border-slate-200/80 rounded-[28px] p-6 shadow-sm space-y-4 text-xs"
          >
            <h2 className="text-base font-bold text-slate-900">Delivery Preferences</h2>

            {savedBanner && (
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 font-bold flex items-center space-x-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                <span>Preferences saved.</span>
              </div>
            )}

            <div className="space-y-2.5">
              {[
                { key: 'inApp', label: 'In-app real-time notifications' },
                { key: 'email', label: 'Email notifications (when relay enabled)' },
                { key: 'announcements', label: 'Classroom announcements' },
                { key: 'assignments', label: 'New assignments' },
                { key: 'deadlines', label: 'Upcoming assignment deadlines' },
                { key: 'feedback', label: 'Teacher grades & feedback' },
                { key: 'materials', label: 'New study materials' },
              ].map((item) => (
                <label key={item.key} className="flex items-center space-x-2.5 text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(prefs[item.key as keyof NotificationPreferences])}
                    onChange={(e) =>
                      setPrefs((prev) => ({ ...prev, [item.key]: e.target.checked }))
                    }
                    className="accent-indigo-600"
                  />
                  <span>{item.label}</span>
                </label>
              ))}
            </div>

            <div className="space-y-1">
              <label className="font-semibold text-slate-600">Deadline Lead Time (Hours)</label>
              <select
                value={prefs.deadlineReminderHours}
                onChange={(e) =>
                  setPrefs((prev) => ({ ...prev, deadlineReminderHours: Number(e.target.value) }))
                }
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900 font-semibold"
              >
                <option value={12}>12 hours before deadline</option>
                <option value={24}>24 hours before deadline</option>
                <option value={48}>48 hours before deadline</option>
              </select>
            </div>

            <div className="space-y-1">
              <label className="font-semibold text-slate-600">Private Phone (Optional, isolated PII)</label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 ..."
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900"
              />
            </div>

            <button
              type="submit"
              disabled={saving}
              className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold flex items-center justify-center space-x-1.5 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{saving ? 'Saving...' : 'Save Preferences'}</span>
            </button>
          </form>

          {/* Browser Push Registration */}
          <div className="bg-white border border-slate-200/80 rounded-[28px] p-6 shadow-sm space-y-3 text-xs">
            <div className="flex items-center space-x-2 font-bold text-slate-900 text-sm">
              <Smartphone className="w-4 h-4 text-indigo-600" />
              <span>Browser Push (FCM)</span>
            </div>
            <p className="text-slate-600 leading-relaxed">
              Opt in when ready to receive classroom alerts directly in this browser.
            </p>
            {pushMessage && (
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-slate-800 flex items-start space-x-2">
                <AlertCircle className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
                <span>{pushMessage}</span>
              </div>
            )}
            <div className="flex space-x-2">
              <button
                type="button"
                onClick={handleEnableBrowserPush}
                className="flex-1 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold cursor-pointer"
              >
                Enable Push
              </button>
              <button
                type="button"
                onClick={handleDisableBrowserPush}
                className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold cursor-pointer"
              >
                Opt Out
              </button>
            </div>
          </div>

          {/* Transparent Infrastructure Notice */}
          <div className="bg-amber-50 border border-amber-200 rounded-[28px] p-5 space-y-2 text-xs text-amber-950">
            <div className="flex items-center space-x-2 font-bold">
              <Mail className="w-4 h-4 text-amber-700" />
              <span>Email & Scheduled Delivery Info</span>
            </div>
            <p className="leading-relaxed">
              {capabilitiesNote ||
                'In-app notifications work immediately on the Firebase free Spark plan. Automated background email reminders require a server email relay (EMAIL_DELIVERY_MODE=webhook) or Firebase Blaze Cloud Functions.'}
            </p>
            <div className="flex items-center space-x-1 text-[11px] font-semibold text-amber-800">
              <Info className="w-3.5 h-3.5" />
              <span>Delivery status is always logged truthfully — never marked sent without confirmation.</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
