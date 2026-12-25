/**
 * `useAuth` Hook (`useAuth.js`)
 *
 * Convenience wrapper around `AuthContext` that throws a clear error if used outside `<AuthProvider>`.
 */
import { useContext } from 'react';
import { AuthContext } from './authContext.js';

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider.');
  }
  return ctx;
}
