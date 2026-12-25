/**
 * Email Verification, Password Reset & Google OAuth Test Suite
 *
 * Covers both `authService` unit behavior and end-to-end auth page flows with a mocked Supabase client:
 * - `signUp`: passes `emailRedirectTo`, skips profile updates when no session is returned, and forwards `captchaToken`.
 * - `captchaToken` forwarding across `signUp`, `signIn`, `resendVerificationEmail`, and `requestPasswordReset`.
 * - `verifyEmailOtp`: validates numeric codes and normalizes email/whitespace before calling `supabase.auth.verifyOtp`.
 * - `resendVerificationEmail` & `requestPasswordReset`: verify correct redirect URLs (`/login` and `/reset-password`).
 * - `updatePassword`: enforces matching confirmation and minimum strength rules before calling `updateUser`.
 * - `RegisterPage` -> `VerifyEmailPage`: redirects after signup with an active resend cooldown button.
 * - `VerifyEmailPage`: verifies OTP codes, refreshes the user profile, redirects home, and starts resend cooldown.
 * - `LoginPage`: links to `/forgot-password` and shows code-entry link + resend cooldown on `email_not_confirmed`.
 * - `ForgotPasswordPage`: submits and renders a neutral confirmation message.
 * - `ResetPasswordPage`: handles both missing/expired recovery sessions and valid password updates.
 * - `signInWithGoogle` & `LoginPage` Google button: initiate OAuth sign-in with the expected redirect URL.
 */
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthContext } from '../features/auth/authContext.js';
import ForgotPasswordPage from '../pages/ForgotPasswordPage.jsx';
import LoginPage from '../pages/LoginPage.jsx';
import RegisterPage from '../pages/RegisterPage.jsx';
import ResetPasswordPage from '../pages/ResetPasswordPage.jsx';
import VerifyEmailPage from '../pages/VerifyEmailPage.jsx';

const mockSupabase = vi.hoisted(() => ({
  auth: {
    signUp: vi.fn(),
    signInWithOAuth: vi.fn(),
    verifyOtp: vi.fn(),
    resend: vi.fn(),
    resetPasswordForEmail: vi.fn(),
    updateUser: vi.fn(),
    getSession: vi.fn(),
    onAuthStateChange: vi.fn(() => ({ data: { subscription: { unsubscribe: vi.fn() } } })),
  },
  from: vi.fn(),
}));

vi.mock('../services/supabaseClient.js', () => ({
  supabase: mockSupabase,
  isSupabaseConfigured: true,
  requireSupabase: () => ({ client: mockSupabase, error: null }),
}));

vi.mock('../utils/turnstile.js', () => ({
  TURNSTILE_SITE_KEY: '',
  isTurnstileConfigured: false,
}));

vi.mock('../components/common/TurnstileWidget.jsx', () => ({
  default: () => null,
}));

import {
  requestPasswordReset,
  resendVerificationEmail,
  signIn,
  signInWithGoogle,
  signUp,
  updatePassword,
  verifyEmailOtp,
} from '../services/authService.js';

function makeAuthValue(overrides = {}) {
  return {
    user: null,
    profile: null,
    loading: false,
    isAuthenticated: false,
    isAdmin: false,
    isApprovedSeller: false,
    signUp: vi.fn(),
    signIn: vi.fn(),
    signOut: vi.fn(),
    refreshProfile: vi.fn().mockResolvedValue(null),
    ...overrides,
  };
}

describe('Email verification & password reset flows', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.sessionStorage.clear();
    mockSupabase.auth.getSession.mockResolvedValue({ data: { session: null }, error: null });
    mockSupabase.auth.onAuthStateChange.mockReturnValue({
      data: { subscription: { unsubscribe: vi.fn() } },
    });
  });

  it('passes emailRedirectTo and skips profile update when signUp returns no session', async () => {
    const mockUpdate = vi.fn();
    mockSupabase.from.mockReturnValue({ update: mockUpdate });
    mockSupabase.auth.signUp.mockResolvedValue({
      data: { user: { id: 'u1' }, session: null },
      error: null,
    });

    const result = await signUp({
      email: 'student@example.edu',
      password: 'Password1',
      fullName: 'Abebe Kebede',
      phone: '0911000000',
      campusLocation: 'Main Campus',
    });

    expect(result.error).toBeNull();
    expect(mockSupabase.auth.signUp).toHaveBeenCalledWith(
      expect.objectContaining({
        email: 'student@example.edu',
        options: expect.objectContaining({
          emailRedirectTo: `${window.location.origin}/login`,
        }),
      })
    );
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it('forwards captchaToken cleanly across auth email endpoints', async () => {
    mockSupabase.auth.signUp.mockResolvedValue({
      data: { user: { id: 'u1' }, session: null },
      error: null,
    });
    mockSupabase.auth.resend.mockResolvedValue({ error: null });
    mockSupabase.auth.resetPasswordForEmail.mockResolvedValue({ error: null });
    mockSupabase.auth.signInWithPassword = vi.fn().mockResolvedValue({
      data: { user: { id: 'u1' }, session: { access_token: 'tok' } },
      error: null,
    });
    mockSupabase.from.mockReturnValue({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({ data: { id: 'u1', account_status: 'active' }, error: null }),
        }),
      }),
    });

    await signUp({
      email: 'botcheck@example.edu',
      password: 'Password1',
      fullName: 'Test User',
      captchaToken: 'tok-signup',
    });
    expect(mockSupabase.auth.signUp).toHaveBeenCalledWith(
      expect.objectContaining({
        options: expect.objectContaining({ captchaToken: 'tok-signup' }),
      })
    );

    await signIn({ email: 'botcheck@example.edu', password: 'Password1', captchaToken: 'tok-login' });
    expect(mockSupabase.auth.signInWithPassword).toHaveBeenCalledWith(
      expect.objectContaining({ options: { captchaToken: 'tok-login' } })
    );

    await resendVerificationEmail({ email: 'botcheck@example.edu', captchaToken: 'tok-resend' });
    expect(mockSupabase.auth.resend).toHaveBeenCalledWith(
      expect.objectContaining({
        options: expect.objectContaining({ captchaToken: 'tok-resend' }),
      })
    );

    await requestPasswordReset({ email: 'botcheck@example.edu', captchaToken: 'tok-reset' });
    expect(mockSupabase.auth.resetPasswordForEmail).toHaveBeenCalledWith(
      'botcheck@example.edu',
      expect.objectContaining({ captchaToken: 'tok-reset' })
    );
  });

  it('validates and verifies email OTP codes via Supabase verifyOtp', async () => {
    const bad = await verifyEmailOtp({ email: 'student@example.edu', token: '12ab' });
    expect(bad.error?.message).toMatch(/numeric verification code/i);

    mockSupabase.auth.verifyOtp.mockResolvedValue({
      data: { user: { id: 'u1' }, session: { access_token: 'tok' } },
      error: null,
    });

    const good = await verifyEmailOtp({ email: 'Student@Example.edu', token: '123 456' });
    expect(good.error).toBeNull();
    expect(mockSupabase.auth.verifyOtp).toHaveBeenCalledWith({
      email: 'student@example.edu',
      token: '123456',
      type: 'signup',
    });
  });

  it('resends signup verification email with login redirect', async () => {
    mockSupabase.auth.resend.mockResolvedValue({ error: null });

    const res = await resendVerificationEmail({ email: 'Student@Example.edu' });

    expect(res.data).toBe(true);
    expect(mockSupabase.auth.resend).toHaveBeenCalledWith({
      type: 'signup',
      email: 'student@example.edu',
      options: { emailRedirectTo: `${window.location.origin}/login` },
    });
  });

  it('sends password reset email pointing to /reset-password', async () => {
    mockSupabase.auth.resetPasswordForEmail.mockResolvedValue({ error: null });

    const res = await requestPasswordReset({ email: 'student@example.edu' });

    expect(res.data).toBe(true);
    expect(mockSupabase.auth.resetPasswordForEmail).toHaveBeenCalledWith('student@example.edu', {
      redirectTo: `${window.location.origin}/reset-password`,
    });
  });

  it('validates password strength and confirmation in updatePassword', async () => {
    const mismatch = await updatePassword({ newPassword: 'Password1', confirmPassword: 'Password2' });
    expect(mismatch.error?.message).toMatch(/do not match|does not match/i);

    const weak = await updatePassword({ newPassword: 'short', confirmPassword: 'short' });
    expect(weak.error?.message).toMatch(/8 characters/i);

    mockSupabase.auth.updateUser.mockResolvedValue({ error: null });
    const okRes = await updatePassword({ newPassword: 'Password1', confirmPassword: 'Password1' });
    expect(okRes.data).toBe(true);
  });

  it('redirects RegisterPage to /verify-email with an active resend cooldown', async () => {
    const authValue = makeAuthValue({
      signUp: vi.fn().mockResolvedValue({ data: { user: { id: 'u1' }, session: null }, error: null }),
    });

    render(
      <AuthContext.Provider value={authValue}>
        <MemoryRouter initialEntries={['/register']}>
          <Routes>
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/verify-email" element={<VerifyEmailPage />} />
          </Routes>
        </MemoryRouter>
      </AuthContext.Provider>
    );

    fireEvent.change(screen.getByLabelText(/^Name$/i), { target: { value: 'Selam Tadesse' } });
    fireEvent.change(screen.getByLabelText(/Email Address/i), { target: { value: 'selam@example.edu' } });
    fireEvent.change(screen.getByLabelText(/^Password$/i), { target: { value: 'Password1' } });
    fireEvent.change(screen.getByLabelText(/Confirm Password/i), { target: { value: 'Password1' } });
    fireEvent.click(screen.getByRole('button', { name: /Create Account/i }));

    expect(await screen.findByRole('heading', { name: /Verify your email/i })).toBeInTheDocument();
    expect(screen.getByLabelText(/Email Address/i)).toHaveValue('selam@example.edu');
    expect(screen.getByRole('button', { name: /Resend code in/i })).toBeDisabled();
  });

  it('verifies code on VerifyEmailPage and starts cooldown on resend', async () => {
    const refreshProfile = vi.fn().mockResolvedValue(null);
    const authValue = makeAuthValue({ refreshProfile });
    mockSupabase.auth.resend.mockResolvedValue({ error: null });
    mockSupabase.auth.verifyOtp.mockResolvedValue({
      data: { user: { id: 'u1' }, session: { access_token: 'tok' } },
      error: null,
    });

    render(
      <AuthContext.Provider value={authValue}>
        <MemoryRouter initialEntries={['/verify-email?email=selam@example.edu']}>
          <Routes>
            <Route path="/verify-email" element={<VerifyEmailPage />} />
            <Route path="/" element={<div>Home Destination</div>} />
          </Routes>
        </MemoryRouter>
      </AuthContext.Provider>
    );

    const resendBtn = screen.getByRole('button', { name: /Resend verification code/i });
    fireEvent.click(resendBtn);
    await waitFor(() => {
      expect(mockSupabase.auth.resend).toHaveBeenCalledTimes(1);
    });
    expect(await screen.findByRole('button', { name: /Resend code in/i })).toBeDisabled();

    fireEvent.change(screen.getByLabelText(/Verification Code/i), { target: { value: '654321' } });
    fireEvent.click(screen.getByRole('button', { name: /Verify Email/i }));

    expect(await screen.findByText('Home Destination')).toBeInTheDocument();
    expect(refreshProfile).toHaveBeenCalledTimes(1);
  });

  it('links Forgot password and offers code entry + resend with cooldown on unconfirmed login', async () => {
    const authValue = makeAuthValue({
      signIn: vi.fn().mockResolvedValue({
        data: null,
        error: { message: 'Email not confirmed', code: 'email_not_confirmed' },
      }),
    });
    mockSupabase.auth.resend.mockResolvedValue({ error: null });

    render(
      <AuthContext.Provider value={authValue}>
        <MemoryRouter initialEntries={['/login']}>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />
            <Route path="/verify-email" element={<VerifyEmailPage />} />
          </Routes>
        </MemoryRouter>
      </AuthContext.Provider>
    );

    expect(screen.getByRole('link', { name: /Forgot password\?/i })).toHaveAttribute(
      'href',
      '/forgot-password'
    );

    fireEvent.change(screen.getByLabelText(/Email Address/i), { target: { value: 'selam@example.edu' } });
    fireEvent.change(screen.getByLabelText(/^Password$/i), { target: { value: 'Password1' } });
    fireEvent.click(screen.getByRole('button', { name: /Sign In/i }));

    expect(await screen.findByRole('link', { name: /Enter verification code/i })).toHaveAttribute(
      'href',
      '/verify-email?email=selam%40example.edu'
    );

    const resendBtn = screen.getByRole('button', { name: /Resend verification code/i });
    fireEvent.click(resendBtn);

    await waitFor(() => {
      expect(mockSupabase.auth.resend).toHaveBeenCalledTimes(1);
    });
    expect(await screen.findByRole('button', { name: /Resend code in/i })).toBeDisabled();
  });

  it('submits ForgotPasswordPage and renders neutral success message', async () => {
    mockSupabase.auth.resetPasswordForEmail.mockResolvedValue({ error: null });

    render(
      <MemoryRouter>
        <ForgotPasswordPage />
      </MemoryRouter>
    );

    fireEvent.change(screen.getByLabelText(/Email Address/i), { target: { value: 'user@example.edu' } });
    fireEvent.click(screen.getByRole('button', { name: /Send Reset Link/i }));

    expect(
      await screen.findByText(/If an account exists for user@example.edu/i)
    ).toBeInTheDocument();
  });

  it('handles missing and active recovery sessions on ResetPasswordPage', async () => {
    const { unmount } = render(
      <MemoryRouter>
        <ResetPasswordPage />
      </MemoryRouter>
    );

    expect(
      await screen.findByText(/invalid or has expired/i)
    ).toBeInTheDocument();
    unmount();

    mockSupabase.auth.getSession.mockResolvedValue({
      data: { session: { user: { id: 'u1' } } },
      error: null,
    });
    mockSupabase.auth.updateUser.mockResolvedValue({ error: null });

    render(
      <MemoryRouter>
        <ResetPasswordPage />
      </MemoryRouter>
    );

    const newPwd = await screen.findByLabelText(/^New Password$/i);
    fireEvent.change(newPwd, { target: { value: 'NewPassword1' } });
    fireEvent.change(screen.getByLabelText(/Confirm New Password/i), {
      target: { value: 'NewPassword1' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Update Password/i }));

    expect(await screen.findByText(/Your password has been updated/i)).toBeInTheDocument();
  });

  it('starts Google OAuth sign-in from signInWithGoogle and LoginPage button', async () => {
    mockSupabase.auth.signInWithOAuth.mockResolvedValue({
      data: { provider: 'google', url: 'https://accounts.google.com/o/oauth2/auth' },
      error: null,
    });

    const direct = await signInWithGoogle({ redirectPath: '/sell' });
    expect(direct.error).toBeNull();
    expect(mockSupabase.auth.signInWithOAuth).toHaveBeenCalledWith({
      provider: 'google',
      options: { redirectTo: `${window.location.origin}/sell` },
    });

    mockSupabase.auth.signInWithOAuth.mockClear();

    render(
      <AuthContext.Provider value={makeAuthValue()}>
        <MemoryRouter initialEntries={['/login']}>
          <LoginPage />
        </MemoryRouter>
      </AuthContext.Provider>
    );

    fireEvent.click(screen.getByRole('button', { name: /Continue with Google/i }));

    await waitFor(() => {
      expect(mockSupabase.auth.signInWithOAuth).toHaveBeenCalledWith({
        provider: 'google',
        options: { redirectTo: `${window.location.origin}/` },
      });
    });
  });
});
