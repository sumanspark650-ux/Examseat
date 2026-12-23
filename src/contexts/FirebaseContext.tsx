import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import {
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  User,
} from 'firebase/auth';
import { auth, googleProvider } from '../firebase';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  checkIsAdmin,
  upsertUserProfile,
} from '../services/firestoreService';

export type PortalMode = 'admin' | 'student';

interface FirebaseContextValue {
  user: User | null;
  authReady: boolean;
  isAdmin: boolean;
  roleLoading: boolean;
  portalMode: PortalMode | null;
  isSigningIn: boolean;
  authError: string | null;
  clearAuthError: () => void;
  signInAsAdmin: () => Promise<void>;
  signInAsAdminWithCredentials: (userId: string, password: string) => Promise<void>;
  sendAdminPasswordReset: (userId: string) => Promise<boolean>;
  signInAsStudent: () => Promise<void>;
  switchPortalMode: (mode: PortalMode) => void;
  signOutUser: () => Promise<void>;
}

const FirebaseContext = createContext<FirebaseContextValue | undefined>(undefined);

const PORTAL_PREF_KEY = 'examseat_portal_mode';

export const FirebaseProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [roleLoading, setRoleLoading] = useState(false);
  const [portalMode, setPortalMode] = useState<PortalMode | null>(null);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const preferredPortalRef = useRef<PortalMode | null>(null);
  const syncedUidRef = useRef<string | null>(null);
  const inFlightUidRef = useRef<string | null>(null);

  const resolveRoleAndPortal = async (nextUser: User) => {
    // Prevent duplicate concurrent role/profile resolutions for the same user
    if (inFlightUidRef.current === nextUser.uid) {
      return;
    }
    inFlightUidRef.current = nextUser.uid;
    setRoleLoading(true);

    try {
      // 1. Refresh user state when signing in to the Admin Portal so newly verified emails unlock immediately
      const emailLower = (nextUser.email || '').toLowerCase();
      const targetPref =
        preferredPortalRef.current ||
        (localStorage.getItem(PORTAL_PREF_KEY) as PortalMode | null);

      if (targetPref === 'admin' && emailLower === BOOTSTRAPPED_ADMIN_EMAIL && !nextUser.emailVerified) {
        try {
          await nextUser.reload();
          await nextUser.getIdToken(true);
        } catch (reloadErr) {
          console.warn('Could not refresh auth state:', reloadErr);
        }
      }

      const activeUser = auth.currentUser || nextUser;
      setUser(activeUser);

      // Determine role first so profile sync issues can never block admin access
      const adminStatus = await checkIsAdmin(activeUser);
      setIsAdmin(adminStatus);

      const savedPref =
        preferredPortalRef.current ||
        (localStorage.getItem(PORTAL_PREF_KEY) as PortalMode | null) ||
        (adminStatus ? 'admin' : 'student');
      preferredPortalRef.current = null;

      if (savedPref === 'admin' && adminStatus) {
        setAuthError(null);
        setPortalMode('admin');
        localStorage.setItem(PORTAL_PREF_KEY, 'admin');
      } else if (savedPref === 'admin' && !adminStatus) {
        // Never send an Admin sign-in attempt into the Student Portal
        if (!activeUser.emailVerified && emailLower === BOOTSTRAPPED_ADMIN_EMAIL) {
          try {
            await sendEmailVerification(activeUser);
            setAuthError(
              `A verification link has been sent to ${activeUser.email}. Open that link in your email inbox once, then click Continue as Admin and sign in again to open the Admin Portal.`
            );
          } catch {
            setAuthError(
              `Please verify ${activeUser.email} in your email inbox before opening the Admin Portal, then sign in again.`
            );
          }
        } else {
          setAuthError(
            `Only ${BOOTSTRAPPED_ADMIN_EMAIL} can access the Admin Portal. Signed out of ${activeUser.email || 'this account'}.`
          );
        }
        localStorage.removeItem(PORTAL_PREF_KEY);
        setPortalMode(null);
        await signOut(auth);
        return;
      } else {
        setPortalMode(savedPref);
        localStorage.setItem(PORTAL_PREF_KEY, savedPref);
      }

      // 2. Sync user profile once per session without racing concurrent calls
      if (syncedUidRef.current !== nextUser.uid) {
        try {
          await upsertUserProfile(nextUser);
          syncedUidRef.current = nextUser.uid;
        } catch (profileErr) {
          console.error('Failed to sync user profile:', profileErr);
        }
      }
    } catch (err) {
      console.error('Failed to resolve user role:', err);
      setIsAdmin(false);
      setPortalMode('student');
    } finally {
      inFlightUidRef.current = null;
      setRoleLoading(false);
    }
  };

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (nextUser) {
        await resolveRoleAndPortal(nextUser);
      } else {
        syncedUidRef.current = null;
        inFlightUidRef.current = null;
        preferredPortalRef.current = null;
        setIsAdmin(false);
        setPortalMode(null);
        setRoleLoading(false);
      }
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  const signInWithPortal = async (target: PortalMode) => {
    setAuthError(null);
    setIsSigningIn(true);
    preferredPortalRef.current = target;
    localStorage.setItem(PORTAL_PREF_KEY, target);
    try {
      await signInWithPopup(auth, googleProvider);
      // Role and profile sync are handled solely by onAuthStateChanged to prevent duplicate races
    } catch (err: unknown) {
      preferredPortalRef.current = null;
      const code = (err as { code?: string })?.code;
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setAuthError(null);
      } else if (code === 'auth/popup-blocked') {
        setAuthError('Pop-up was blocked by your browser. Please allow pop-ups and try again.');
      } else {
        setAuthError(err instanceof Error ? err.message : 'Unable to sign in with Google.');
      }
    } finally {
      setIsSigningIn(false);
    }
  };

  const signInAsAdminWithCredentials = async (userId: string, password: string) => {
    const email = userId.trim().toLowerCase();
    if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
      setAuthError('Please enter a valid Admin User ID (email address).');
      return;
    }
    if (email !== BOOTSTRAPPED_ADMIN_EMAIL) {
      setAuthError(
        `Only the authorized Admin account (${BOOTSTRAPPED_ADMIN_EMAIL}) is allowed to sign in here.`
      );
      return;
    }
    if (!password) {
      setAuthError('Please enter your admin password.');
      return;
    }

    setAuthError(null);
    setIsSigningIn(true);
    preferredPortalRef.current = 'admin';
    localStorage.setItem(PORTAL_PREF_KEY, 'admin');
    try {
      const cred = await signInWithEmailAndPassword(auth, email, password);
      await cred.user.reload();
      await cred.user.getIdToken(true);
    } catch (err: unknown) {
      preferredPortalRef.current = null;
      const code = (err as { code?: string })?.code;
      if (
        code === 'auth/invalid-credential' ||
        code === 'auth/wrong-password' ||
        code === 'auth/user-not-found'
      ) {
        setAuthError(
          'Invalid Admin password. Make sure this password is set for sumanspark650@gmail.com in Firebase Console (or click "Forgot / Set Password?" to create/reset it).'
        );
      } else if (code === 'auth/invalid-email') {
        setAuthError('Please enter a valid email address as the Admin User ID.');
      } else if (code === 'auth/operation-not-allowed') {
        setAuthError(
          'Email/Password sign-in is not enabled yet in Firebase Console. Enable it under Authentication → Sign-in method, or use Google Sign-In below.'
        );
      } else if (code === 'auth/too-many-requests') {
        setAuthError('Too many failed sign-in attempts. Please wait a moment and try again.');
      } else if (code === 'auth/network-request-failed') {
        setAuthError('Network error while signing in. Check your connection and try again.');
      } else {
        setAuthError(err instanceof Error ? err.message : 'Unable to sign in with User ID and password.');
      }
    } finally {
      setIsSigningIn(false);
    }
  };

  const sendAdminPasswordReset = async (userId: string): Promise<boolean> => {
    const email = userId.trim().toLowerCase();
    if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
      setAuthError('Enter your Admin User ID (email address) first, then click Forgot / Set Password.');
      return false;
    }
    if (email !== BOOTSTRAPPED_ADMIN_EMAIL) {
      setAuthError(
        `Password reset is restricted to the authorized Admin account (${BOOTSTRAPPED_ADMIN_EMAIL}).`
      );
      return false;
    }
    setAuthError(null);
    setIsSigningIn(true);
    try {
      await sendPasswordResetEmail(auth, email);
      return true;
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code;
      if (code === 'auth/invalid-email') {
        setAuthError('Please enter a valid email address as the Admin User ID.');
      } else if (code === 'auth/too-many-requests') {
        setAuthError('Too many requests. Please wait a moment and try again.');
      } else if (code === 'auth/network-request-failed') {
        setAuthError('Network error while sending the reset email. Check your connection and try again.');
      } else {
        setAuthError(err instanceof Error ? err.message : 'Unable to send password reset email.');
      }
      return false;
    } finally {
      setIsSigningIn(false);
    }
  };

  const switchPortalMode = (mode: PortalMode) => {
    if (mode === 'admin' && !isAdmin) {
      setAuthError('Admin privileges are required to access the Admin Dashboard.');
      return;
    }
    setAuthError(null);
    setPortalMode(mode);
    localStorage.setItem(PORTAL_PREF_KEY, mode);
  };

  const signOutUser = async () => {
    setAuthError(null);
    try {
      localStorage.removeItem(PORTAL_PREF_KEY);
      syncedUidRef.current = null;
      inFlightUidRef.current = null;
      preferredPortalRef.current = null;
      await signOut(auth);
    } catch (err: unknown) {
      setAuthError(err instanceof Error ? err.message : 'Unable to sign out.');
    }
  };

  return (
    <FirebaseContext.Provider
      value={{
        user,
        authReady,
        isAdmin,
        roleLoading,
        portalMode,
        isSigningIn,
        authError,
        clearAuthError: () => setAuthError(null),
        signInAsAdmin: () => signInWithPortal('admin'),
        signInAsAdminWithCredentials,
        sendAdminPasswordReset,
        signInAsStudent: () => signInWithPortal('student'),
        switchPortalMode,
        signOutUser,
      }}
    >
      {children}
    </FirebaseContext.Provider>
  );
};

export function useFirebase(): FirebaseContextValue {
  const ctx = useContext(FirebaseContext);
  if (!ctx) {
    throw new Error('useFirebase must be used inside a FirebaseProvider');
  }
  return ctx;
}
