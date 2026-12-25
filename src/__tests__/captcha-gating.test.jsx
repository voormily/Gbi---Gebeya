/**
 * Cloudflare Turnstile CAPTCHA Gating Test Suite
 *
 * Confirms that authentication forms stay locked until the Turnstile security check succeeds:
 * - `LoginPage`: disables both "Sign In" and "Continue with Google" (with helper text) until verified.
 * - `RegisterPage`: disables both "Create Account" and "Sign up with Google" until verified.
 * - `ForgotPasswordPage`: disables "Send Reset Link" until verified.
 *
 * `turnstile.js` is mocked as configured and `TurnstileWidget` is replaced with a button that emits a test token.
 */
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { AuthContext } from '../features/auth/authContext.js';
import ForgotPasswordPage from '../pages/ForgotPasswordPage.jsx';
import LoginPage from '../pages/LoginPage.jsx';
import RegisterPage from '../pages/RegisterPage.jsx';

vi.mock('../utils/turnstile.js', () => ({
  TURNSTILE_SITE_KEY: 'test-site-key',
  isTurnstileConfigured: true,
}));

vi.mock('../components/common/TurnstileWidget.jsx', () => ({
  default: ({ onVerify }) => (
    <button type="button" onClick={() => onVerify('verified-token')}>
      Complete CAPTCHA
    </button>
  ),
}));

vi.mock('../services/authService.js', () => ({
  resendVerificationEmail: vi.fn(),
  requestPasswordReset: vi.fn(),
  signInWithGoogle: vi.fn(),
}));

const AUTH_VALUE = {
  user: null,
  profile: null,
  loading: false,
  isAuthenticated: false,
  isAdmin: false,
  isApprovedSeller: false,
  signIn: vi.fn(),
  signUp: vi.fn(),
};

describe('Turnstile CAPTCHA gating on auth pages', () => {
  it('disables Sign In and Google Sign-In until Turnstile verifies', () => {
    render(
      <AuthContext.Provider value={AUTH_VALUE}>
        <MemoryRouter>
          <LoginPage />
        </MemoryRouter>
      </AuthContext.Provider>
    );

    const signInBtn = screen.getByRole('button', { name: /^Sign In$/i });
    const googleBtn = screen.getByRole('button', { name: /Continue with Google/i });
    expect(signInBtn).toBeDisabled();
    expect(googleBtn).toBeDisabled();
    expect(screen.getByText(/Complete the security check above to continue\./i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Complete CAPTCHA/i }));
    expect(signInBtn).toBeEnabled();
    expect(googleBtn).toBeEnabled();
    expect(
      screen.queryByText(/Complete the security check above to continue\./i)
    ).not.toBeInTheDocument();
  });

  it('disables Create Account and Sign up with Google until Turnstile verifies', () => {
    render(
      <AuthContext.Provider value={AUTH_VALUE}>
        <MemoryRouter>
          <RegisterPage />
        </MemoryRouter>
      </AuthContext.Provider>
    );

    const createBtn = screen.getByRole('button', { name: /Create Account/i });
    const googleBtn = screen.getByRole('button', { name: /Sign up with Google/i });
    expect(createBtn).toBeDisabled();
    expect(googleBtn).toBeDisabled();

    fireEvent.click(screen.getByRole('button', { name: /Complete CAPTCHA/i }));
    expect(createBtn).toBeEnabled();
    expect(googleBtn).toBeEnabled();
  });

  it('disables Send Reset Link until Turnstile verifies', () => {
    render(
      <MemoryRouter>
        <ForgotPasswordPage />
      </MemoryRouter>
    );

    const resetBtn = screen.getByRole('button', { name: /Send Reset Link/i });
    expect(resetBtn).toBeDisabled();

    fireEvent.click(screen.getByRole('button', { name: /Complete CAPTCHA/i }));
    expect(resetBtn).toBeEnabled();
  });
});
