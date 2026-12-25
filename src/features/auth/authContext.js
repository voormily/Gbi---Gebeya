/**
 * Auth React Context (`authContext.js`)
 *
 * Kept in its own file so `AuthProvider.jsx` complies with React Fast Refresh rules
 * (exporting components separately from context objects). Consume via `useAuth()`.
 */
import { createContext } from 'react';

export const AuthContext = createContext(null);
