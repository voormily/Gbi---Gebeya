/**
 * Authentication & Profile Service (`authService.js`)
 *
 * Wraps all Supabase Auth operations and current-user profile updates.
 * Every exported async function returns `{ data, error }` via `withClient`/`ok`/`fail`.
 *
 * Key responsibilities:
 * - Email/password auth: `signUp` (optional `captchaToken` + `emailRedirectTo`), `signIn`, `signOut`.
 * - Verification & recovery: `verifyEmailOtp`, `resendVerificationEmail`, `requestPasswordReset`, `updatePassword`.
 * - OAuth: `signInWithGoogle`.
 * - Session & profile: `getCurrentSession`, `getCurrentProfile`, `updateProfile`, `updateProfileImage`,
 *   `changePassword` (re-authenticates with current password first), and `onAuthStateChange`.
 *
 * Note: Phone numbers are validated and normalized with Ethiopian phone rules (`src/utils/validation.js`).
 */
import { ROUTES } from '../utils/routes.js';
import { normalizeEthiopianPhone, validateEthiopianPhone } from '../utils/validation.js';
import {
  fail,
  getAuthenticatedUserId,
  isValidEmail,
  normalizeError,
  ok,
  validatePasswordStrength,
  withClient,
} from './serviceHelpers.js';
import { supabase } from './supabaseClient.js';

function getAuthRedirectUrl(path) {
  if (typeof window === 'undefined' || !window.location?.origin) {
    return undefined;
  }
  return `${window.location.origin}${path}`;
}

export async function signUp({
  email,
  password,
  fullName,
  phone = '',
  campusLocation = '',
  captchaToken = undefined,
}) {
  const cleanEmail = String(email || '').trim().toLowerCase();
  const cleanName = String(fullName || '').trim();

  if (!cleanName || cleanName.length < 2) {
    return fail('Full name must be at least 2 characters.');
  }
  if (!isValidEmail(cleanEmail)) {
    return fail('Please provide a valid email address.');
  }
  const passwordError = validatePasswordStrength(password);
  if (passwordError) return fail(passwordError);

  return withClient(async (client) => {
    const emailRedirectTo = getAuthRedirectUrl(ROUTES.LOGIN);
    const { data, error } = await client.auth.signUp({
      email: cleanEmail,
      password,
      options: {
        data: { full_name: cleanName },
        ...(emailRedirectTo ? { emailRedirectTo } : {}),
        ...(captchaToken ? { captchaToken } : {}),
      },
    });

    if (error) return normalizeError(error, 'Registration failed.');

    if (data?.session && data?.user && (phone || campusLocation)) {
      await client
        .from('profiles')
        .update({
          phone: phone ? phone.trim() : null,
          campus_location: campusLocation ? campusLocation.trim() : null,
        })
        .eq('id', data.user.id);
    }

    return ok({ user: data.user, session: data.session });
  });
}

export async function verifyEmailOtp({ email, token }) {
  const cleanEmail = String(email || '').trim().toLowerCase();
  const cleanToken = String(token || '').replace(/\s+/g, '');

  if (!isValidEmail(cleanEmail)) {
    return fail('Please provide a valid email address.');
  }
  if (!/^\d{6,10}$/.test(cleanToken)) {
    return fail('Please enter the numeric verification code from your email.');
  }

  return withClient(async (client) => {
    const { data, error } = await client.auth.verifyOtp({
      email: cleanEmail,
      token: cleanToken,
      type: 'signup',
    });
    if (error) return normalizeError(error, 'Invalid or expired verification code.');
    return ok({ user: data?.user ?? null, session: data?.session ?? null });
  });
}

export async function resendVerificationEmail({ email, captchaToken = undefined }) {
  const cleanEmail = String(email || '').trim().toLowerCase();
  if (!isValidEmail(cleanEmail)) {
    return fail('Please provide a valid email address.');
  }

  return withClient(async (client) => {
    const emailRedirectTo = getAuthRedirectUrl(ROUTES.LOGIN);
    const options = {
      ...(emailRedirectTo ? { emailRedirectTo } : {}),
      ...(captchaToken ? { captchaToken } : {}),
    };
    const { error } = await client.auth.resend({
      type: 'signup',
      email: cleanEmail,
      options: Object.keys(options).length > 0 ? options : undefined,
    });
    if (error) return normalizeError(error, 'Unable to resend verification email.');
    return ok(true);
  });
}

export async function requestPasswordReset({ email, captchaToken = undefined }) {
  const cleanEmail = String(email || '').trim().toLowerCase();
  if (!isValidEmail(cleanEmail)) {
    return fail('Please provide a valid email address.');
  }

  return withClient(async (client) => {
    const redirectTo = getAuthRedirectUrl(ROUTES.RESET_PASSWORD);
    const options = {
      ...(redirectTo ? { redirectTo } : {}),
      ...(captchaToken ? { captchaToken } : {}),
    };
    const { error } = await client.auth.resetPasswordForEmail(
      cleanEmail,
      Object.keys(options).length > 0 ? options : undefined
    );
    if (error) return normalizeError(error, 'Unable to send password reset email.');
    return ok(true);
  });
}

export async function updatePassword({ newPassword, confirmPassword }) {
  const passwordError = validatePasswordStrength(newPassword);
  if (passwordError) return fail(passwordError);
  if (newPassword !== confirmPassword) {
    return fail('Password confirmation does not match.');
  }

  return withClient(async (client) => {
    const { error } = await client.auth.updateUser({ password: newPassword });
    if (error) return normalizeError(error, 'Unable to update password.');
    return ok(true);
  });
}

export async function signIn({ email, password, captchaToken = undefined }) {
  const cleanEmail = String(email || '').trim().toLowerCase();
  if (!isValidEmail(cleanEmail)) return fail('Please enter a valid email address.');
  if (!password) return fail('Password is required.');

  return withClient(async (client) => {
    const { data, error } = await client.auth.signInWithPassword({
      email: cleanEmail,
      password,
      ...(captchaToken ? { options: { captchaToken } } : {}),
    });
    if (error) return normalizeError(error, 'Invalid email or password.');

    const { data: profile, error: profileError } = await client
      .from('profiles')
      .select('*')
      .eq('id', data.user.id)
      .maybeSingle();

    if (profileError) return normalizeError(profileError, 'Unable to load user profile.');

    return ok({ user: data.user, session: data.session, profile });
  });
}

export async function signInWithGoogle({ redirectPath = ROUTES.HOME } = {}) {
  return withClient(async (client) => {
    const redirectTo = getAuthRedirectUrl(redirectPath);
    const { data, error } = await client.auth.signInWithOAuth({
      provider: 'google',
      options: redirectTo ? { redirectTo } : undefined,
    });
    if (error) return normalizeError(error, 'Unable to start Google sign-in.');
    return ok(data);
  });
}

export async function signOut() {
  return withClient(async (client) => {
    const { error } = await client.auth.signOut();
    if (error) return normalizeError(error, 'Failed to sign out.');
    return ok(true);
  });
}

export async function getCurrentSession() {
  return withClient(async (client) => {
    const { data, error } = await client.auth.getSession();
    if (error) return normalizeError(error, 'Unable to retrieve session.');
    return ok(data.session);
  });
}

export async function getCurrentProfile() {
  return withClient(async (client) => {
    const { userId, error: authError } = await getAuthenticatedUserId(client);
    if (authError) return authError;

    const { data, error } = await client
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .maybeSingle();

    if (error) return normalizeError(error, 'Unable to fetch profile.');
    if (!data) return fail('User profile not found.');
    return ok(data);
  });
}

export async function updateProfile({ fullName, phone, campusLocation, profileImageUrl }) {
  const cleanName = String(fullName || '').trim();
  if (cleanName.length < 2) {
    return fail('Full name must be at least 2 characters.');
  }

  const phoneError = validateEthiopianPhone(phone, { required: false });
  if (phoneError) {
    return fail(phoneError);
  }

  return withClient(async (client) => {
    const { userId, error: authError } = await getAuthenticatedUserId(client);
    if (authError) return authError;

    const cleanPhone = String(phone || '').trim();
    const payload = {
      full_name: cleanName,
      phone: cleanPhone ? normalizeEthiopianPhone(cleanPhone) : null,
      campus_location: campusLocation ? String(campusLocation).trim() : null,
    };
    if (profileImageUrl !== undefined) {
      payload.profile_image_url = profileImageUrl || null;
    }

    const { data, error } = await client
      .from('profiles')
      .update(payload)
      .eq('id', userId)
      .select('*')
      .single();

    if (error) return normalizeError(error, 'Unable to update profile.');
    return ok(data);
  });
}

export async function updateProfileImage(profileImageUrl) {
  return withClient(async (client) => {
    const { userId, error: authError } = await getAuthenticatedUserId(client);
    if (authError) return authError;

    const { data, error } = await client
      .from('profiles')
      .update({ profile_image_url: profileImageUrl || null })
      .eq('id', userId)
      .select('*')
      .single();

    if (error) return normalizeError(error, 'Unable to update profile image.');
    return ok(data);
  });
}

export async function changePassword({ currentPassword, newPassword, confirmPassword }) {
  if (!currentPassword) {
    return fail('Current password is required.');
  }
  const passwordError = validatePasswordStrength(newPassword);
  if (passwordError) return fail(passwordError);
  if (newPassword !== confirmPassword) {
    return fail('Password confirmation does not match.');
  }
  if (newPassword === currentPassword) {
    return fail('New password must be different from your current password.');
  }

  return withClient(async (client) => {
    const { data: userData, error: userError } = await client.auth.getUser();
    const email = userData?.user?.email;
    if (userError || !email) {
      return fail('Authentication required.', userError?.code);
    }

    const { error: verifyError } = await client.auth.signInWithPassword({
      email,
      password: currentPassword,
    });
    if (verifyError) {
      return fail('Current password is incorrect.', verifyError.code);
    }

    const { error } = await client.auth.updateUser({ password: newPassword });
    if (error) return normalizeError(error, 'Unable to update password.');
    return ok(true);
  });
}

export function onAuthStateChange(callback) {
  if (!supabase) {
    return { data: { subscription: { unsubscribe: () => {} } } };
  }
  return supabase.auth.onAuthStateChange(callback);
}
