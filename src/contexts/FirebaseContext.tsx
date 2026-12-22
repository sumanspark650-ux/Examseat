import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import { auth, googleProvider } from '../firebase';
import { checkIsAdmin, upsertUserProfile } from '../services/firestoreService';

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
      // 1. Always determine role first so profile sync issues can never block admin access
      const adminStatus = await checkIsAdmin(nextUser);
      setIsAdmin(adminStatus);

      const savedPref =
        preferredPortalRef.current ||
        (localStorage.getItem(PORTAL_PREF_KEY) as PortalMode | null) ||
        (adminStatus ? 'admin' : 'student');
      preferredPortalRef.current = null;

      if (savedPref === 'admin' && !adminStatus) {
        setPortalMode('student');
        localStorage.setItem(PORTAL_PREF_KEY, 'student');
        setAuthError(
          `Your account (${nextUser.email || 'signed-in user'}) does not have Admin access. You have been signed into the Student Portal instead.`
        );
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
