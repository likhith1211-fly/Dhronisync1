import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import {
  User,
  onAuthStateChanged,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signOut,
  updateProfile,
} from 'firebase/auth';
import { doc, getDoc, setDoc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { auth, db, googleProvider, OperationType, handleFirestoreError } from '../firebase';
import {
  AllowedBranch,
  NotificationPreferences,
  PlatformUser,
  TeacherApplication,
  UserPrivateProfile,
} from '../types';
import { getStoredProfile } from '../utils/storage';

export const DEFAULT_NOTIFICATION_PREFS: NotificationPreferences = {
  inApp: true,
  push: false,
  email: true,
  announcements: true,
  assignments: true,
  deadlines: true,
  feedback: true,
  materials: true,
  deadlineReminderHours: 24,
};

interface AuthContextValue {
  authReady: boolean;
  firebaseUser: User | null;
  platformUser: PlatformUser | null;
  privateProfile: UserPrivateProfile | null;
  teacherApplication: TeacherApplication | null;
  isAdmin: boolean;
  isApprovedTeacher: boolean;
  authError: string | null;
  clearAuthError: () => void;
  signInWithGoogle: (intendedRole?: 'student' | 'teacher', teacherMeta?: TeacherSignupMeta) => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  registerWithEmail: (params: {
    email: string;
    password: string;
    displayName: string;
    branch: AllowedBranch;
    usn?: string;
    role: 'student' | 'teacher';
    teacherMeta?: TeacherSignupMeta;
  }) => Promise<void>;
  resendVerificationEmail: () => Promise<void>;
  requestPasswordReset: (email: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshAccount: () => Promise<void>;
  getIdToken: () => Promise<string | null>;
}

export interface TeacherSignupMeta {
  department: string;
  designation?: string;
  employeeId?: string;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function sanitizeId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
}

function mapFirebaseAuthError(err: unknown): string {
  const code = (err as { code?: string })?.code || '';
  const msg = err instanceof Error ? err.message : String(err);
  if (code === 'auth/operation-not-allowed') {
    return 'Email/Password sign-in is not yet enabled in Firebase Console (Authentication → Sign-in method → Enable Email/Password). Google Sign-In works immediately, or ask the project admin to enable Email/Password.';
  }
  if (code === 'auth/email-already-in-use') {
    return 'An account with this email already exists. Try signing in or resetting your password.';
  }
  if (code === 'auth/weak-password') {
    return 'Please choose a stronger password (at least 6 characters).';
  }
  if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
    return 'Incorrect email or password. Please check your credentials and try again.';
  }
  if (code === 'auth/popup-closed-by-user') {
    return 'Google sign-in popup was closed before finishing.';
  }
  if (code === 'auth/popup-blocked') {
    return 'Browser blocked the sign-in popup. Please allow popups for this site and try again.';
  }
  if (code === 'auth/too-many-requests') {
    return 'Too many attempts. Please wait a short while before trying again.';
  }
  return msg || 'Authentication failed.';
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [platformUser, setPlatformUser] = useState<PlatformUser | null>(null);
  const [privateProfile, setPrivateProfile] = useState<UserPrivateProfile | null>(null);
  const [teacherApplication, setTeacherApplication] = useState<TeacherApplication | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const loadOrProvisionAccount = useCallback(
    async (
      user: User,
      options?: {
        intendedRole?: 'student' | 'teacher';
        teacherMeta?: TeacherSignupMeta;
        branch?: AllowedBranch;
        usn?: string;
        displayName?: string;
      }
    ) => {
      const uid = sanitizeId(user.uid);
      const localProfile = getStoredProfile();
      const userDocRef = doc(db, 'users', uid);
      const privateDocRef = doc(db, 'users', uid, 'private', 'info');
      const adminDocRef = doc(db, 'admins', uid);
      const teacherAppRef = doc(db, 'teacherApplications', uid);

      let adminExists = false;
      try {
        const adminSnap = await getDoc(adminDocRef);
        adminExists = adminSnap.exists();
      } catch {
        adminExists = false;
      }

      // Server-verified check for initial administrator bootstrap
      let bootstrapEligible = false;
      if (!adminExists && user.email && user.emailVerified) {
        try {
          const token = await user.getIdToken();
          const resp = await fetch('/api/admin/bootstrap-status', {
            headers: { Authorization: `Bearer ${token}` },
          });
          if (resp.ok) {
            const data = (await resp.json()) as { eligible?: boolean };
            bootstrapEligible = Boolean(data.eligible);
          }
        } catch {
          bootstrapEligible = false;
        }
      }

      if (bootstrapEligible && !adminExists) {
        try {
          await setDoc(adminDocRef, {
            uid,
            email: (user.email || '').toLowerCase(),
            displayName: (options?.displayName || user.displayName || 'Institution Admin').slice(0, 120),
            provisionedBy: 'bootstrap',
            createdAt: serverTimestamp(),
          });
          adminExists = true;
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, `admins/${uid}`);
        }
      }

      let userSnap;
      try {
        userSnap = await getDoc(userDocRef);
      } catch (err) {
        handleFirestoreError(err, OperationType.GET, `users/${uid}`);
      }

      const resolvedName = (
        options?.displayName ||
        user.displayName ||
        localProfile.name ||
        (user.email ? user.email.split('@')[0] : 'AIT Student')
      ).slice(0, 120);

      if (!userSnap.exists()) {
        const role: 'student' | 'teacher' | 'admin' = adminExists
          ? 'admin'
          : options?.intendedRole === 'teacher'
          ? 'teacher'
          : 'student';

        const approvalStatus = role === 'teacher' ? 'pending' : 'active';
        const branch: AllowedBranch = options?.branch || localProfile.branch || 'AI/ML';

        const newUserDoc: PlatformUser = {
          uid,
          displayName: resolvedName,
          role,
          approvalStatus,
          branch,
          usn: (options?.usn || localProfile.usn || '').slice(0, 32),
          division: (localProfile.division || 'LH - 03 (Administrative Block)').slice(0, 80),
          college: (localProfile.college || 'Adichunchanagiri Institute of Technology, Chikkamagaluru').slice(0, 160),
          activeSemester: localProfile.activeSemester === 2 ? 2 : 1,
          dailyGoalMinutes: localProfile.dailyGoalMinutes || 120,
          institutionId: 'ait-chikkamagaluru',
          migrationCompleted: false,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };

        const batch = writeBatch(db);
        batch.set(userDocRef, newUserDoc);
        batch.set(privateDocRef, {
          uid,
          email: (user.email || `${uid}@dhronisync4.local`).toLowerCase().slice(0, 200),
          emailVerified: Boolean(user.emailVerified),
          notificationPreferences: DEFAULT_NOTIFICATION_PREFS,
          updatedAt: serverTimestamp(),
        });

        if (role === 'teacher') {
          batch.set(teacherAppRef, {
            uid,
            displayName: resolvedName,
            email: (user.email || `${uid}@dhronisync4.local`).toLowerCase().slice(0, 200),
            department: (options?.teacherMeta?.department || 'Computer Science & Engineering').slice(0, 120),
            designation: (options?.teacherMeta?.designation || 'Assistant Professor').slice(0, 100),
            employeeId: (options?.teacherMeta?.employeeId || '').slice(0, 64),
            requestedBranches: [branch],
            status: 'pending',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }

        try {
          await batch.commit();
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, `users/${uid}`);
        }
      } else if (adminExists && userSnap.data()?.role !== 'admin') {
        try {
          await setDoc(
            userDocRef,
            {
              role: 'admin',
              approvalStatus: 'active',
              updatedAt: serverTimestamp(),
            },
            { merge: true }
          );
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
        }
      }

      // Fetch latest synced state
      try {
        const [freshUserSnap, privateSnap, teacherAppSnap] = await Promise.all([
          getDoc(userDocRef),
          getDoc(privateDocRef),
          getDoc(teacherAppRef),
        ]);

        if (freshUserSnap.exists()) {
          setPlatformUser(freshUserSnap.data() as PlatformUser);
        }
        if (privateSnap.exists()) {
          setPrivateProfile(privateSnap.data() as UserPrivateProfile);
        } else if (user.email) {
          const fallbackPrivate: UserPrivateProfile = {
            uid,
            email: user.email.toLowerCase().slice(0, 200),
            emailVerified: Boolean(user.emailVerified),
            notificationPreferences: DEFAULT_NOTIFICATION_PREFS,
            updatedAt: serverTimestamp(),
          };
          await setDoc(privateDocRef, fallbackPrivate);
          setPrivateProfile(fallbackPrivate);
        }
        setTeacherApplication(teacherAppSnap.exists() ? (teacherAppSnap.data() as TeacherApplication) : null);
        setIsAdmin(adminExists || freshUserSnap.data()?.role === 'admin');
      } catch (err) {
        handleFirestoreError(err, OperationType.GET, `users/${uid}`);
      }
    },
    []
  );

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (!user) {
        setPlatformUser(null);
        setPrivateProfile(null);
        setTeacherApplication(null);
        setIsAdmin(false);
        setAuthReady(true);
        return;
      }

      try {
        await loadOrProvisionAccount(user);
      } catch (err) {
        console.error('Account hydration error:', err);
      } finally {
        setAuthReady(true);
      }
    });

    return () => unsubscribe();
  }, [loadOrProvisionAccount]);

  const signInWithGoogle = async (
    intendedRole: 'student' | 'teacher' = 'student',
    teacherMeta?: TeacherSignupMeta
  ) => {
    setAuthError(null);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      await loadOrProvisionAccount(cred.user, { intendedRole, teacherMeta });
    } catch (err) {
      const friendly = mapFirebaseAuthError(err);
      setAuthError(friendly);
      throw new Error(friendly);
    }
  };

  const signInWithEmail = async (email: string, password: string) => {
    setAuthError(null);
    try {
      const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
      await loadOrProvisionAccount(cred.user);
    } catch (err) {
      const friendly = mapFirebaseAuthError(err);
      setAuthError(friendly);
      throw new Error(friendly);
    }
  };

  const registerWithEmail = async ({
    email,
    password,
    displayName,
    branch,
    usn,
    role,
    teacherMeta,
  }: {
    email: string;
    password: string;
    displayName: string;
    branch: AllowedBranch;
    usn?: string;
    role: 'student' | 'teacher';
    teacherMeta?: TeacherSignupMeta;
  }) => {
    setAuthError(null);
    try {
      const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
      if (displayName.trim()) {
        await updateProfile(cred.user, { displayName: displayName.trim().slice(0, 120) });
      }
      try {
        await sendEmailVerification(cred.user);
      } catch {
        // Verification email best-effort
      }
      await loadOrProvisionAccount(cred.user, {
        intendedRole: role,
        teacherMeta,
        branch,
        usn,
        displayName,
      });
    } catch (err) {
      const friendly = mapFirebaseAuthError(err);
      setAuthError(friendly);
      throw new Error(friendly);
    }
  };

  const resendVerificationEmail = async () => {
    if (!auth.currentUser) return;
    setAuthError(null);
    try {
      await sendEmailVerification(auth.currentUser);
    } catch (err) {
      const friendly = mapFirebaseAuthError(err);
      setAuthError(friendly);
      throw new Error(friendly);
    }
  };

  const requestPasswordReset = async (email: string) => {
    setAuthError(null);
    try {
      await sendPasswordResetEmail(auth, email.trim());
    } catch (err) {
      const friendly = mapFirebaseAuthError(err);
      setAuthError(friendly);
      throw new Error(friendly);
    }
  };

  const logout = async () => {
    setAuthError(null);
    await signOut(auth);
  };

  const refreshAccount = async () => {
    if (!auth.currentUser) return;
    await auth.currentUser.reload();
    await loadOrProvisionAccount(auth.currentUser);
  };

  const getIdToken = async () => {
    if (!auth.currentUser) return null;
    return auth.currentUser.getIdToken();
  };

  const isApprovedTeacher =
    Boolean(platformUser) &&
    ((platformUser?.role === 'teacher' && platformUser?.approvalStatus === 'active') || isAdmin);

  return (
    <AuthContext.Provider
      value={{
        authReady,
        firebaseUser,
        platformUser,
        privateProfile,
        teacherApplication,
        isAdmin,
        isApprovedTeacher,
        authError,
        clearAuthError: () => setAuthError(null),
        signInWithGoogle,
        signInWithEmail,
        registerWithEmail,
        resendVerificationEmail,
        requestPasswordReset,
        logout,
        refreshAccount,
        getIdToken,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return ctx;
}
