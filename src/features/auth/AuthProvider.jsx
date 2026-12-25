/**
 * Authentication State Provider (`AuthProvider.jsx`)
 *
 * Restores the current Supabase session on mount, subscribes to auth state changes,
 * fetches the matching `public.profiles` row, and exposes derived role flags via `AuthContext`:
 * - `isAuthenticated`: both `user` and `profile` are loaded.
 * - `isSuspended`: `profile.account_status === 'suspended'` (triggers `<BannedAccountScreen />`).
 * - `isAdmin`: active admin account.
 * - `isApprovedSeller`: active non-admin account with `seller_status === 'approved'`.
 * - Actions: `signUp`, `signIn`, `signOut`, and `refreshProfile`.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { AuthContext } from './authContext.js';
import {
  getCurrentProfile,
  getCurrentSession,
  onAuthStateChange,
  signIn as signInService,
  signOut as signOutService,
  signUp as signUpService,
} from '../../services/authService.js';

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadProfile = useCallback(async () => {
    const { data, error } = await getCurrentProfile();
    if (error || !data) {
      setProfile(null);
      return null;
    }
    setProfile(data);
    return data;
  }, []);

  useEffect(() => {
    let active = true;

    async function initAuth() {
      const { data: session } = await getCurrentSession();
      if (!active) return;

      if (session?.user) {
        setUser(session.user);
        await loadProfile();
      } else {
        setUser(null);
        setProfile(null);
      }
      if (active) setLoading(false);
    }

    initAuth();

    const { data: listener } = onAuthStateChange(async (_event, session) => {
      if (!active) return;
      if (session?.user) {
        setUser(session.user);
        await loadProfile();
      } else {
        setUser(null);
        setProfile(null);
      }
      if (active) setLoading(false);
    });

    return () => {
      active = false;
      listener?.subscription?.unsubscribe();
    };
  }, [loadProfile]);

  const signUp = useCallback(async (payload) => {
    const result = await signUpService(payload);
    if (!result.error && result.data?.session?.user) {
      setUser(result.data.session.user);
      await loadProfile();
    }
    return result;
  }, [loadProfile]);

  const signIn = useCallback(async (payload) => {
    const result = await signInService(payload);
    if (!result.error && result.data) {
      setUser(result.data.user);
      setProfile(result.data.profile ?? null);
    }
    return result;
  }, []);

  const signOut = useCallback(async () => {
    const result = await signOutService();
    if (!result.error) {
      setUser(null);
      setProfile(null);
    }
    return result;
  }, []);

  const value = useMemo(
    () => ({
      user,
      profile,
      loading,
      isAuthenticated: Boolean(user && profile),
      isSuspended: profile?.account_status === 'suspended',
      isAdmin: profile?.role === 'admin' && profile?.account_status === 'active',
      isApprovedSeller:
        profile?.role !== 'admin' &&
        profile?.seller_status === 'approved' &&
        profile?.account_status === 'active',
      signUp,
      signIn,
      signOut,
      refreshProfile: loadProfile,
    }),
    [user, profile, loading, signUp, signIn, signOut, loadProfile]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
