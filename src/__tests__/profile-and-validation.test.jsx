/**
 * Profile Avatar, Password Validation & Error Masking Test Suite (GGB-23, GGB-28, GGB-48)
 *
 * Covers account profile helpers, password/query validation, and safe error handling:
 * - `getUserInitials` & `extractStoragePathFromUrl`: deriving fallback initials and parsing avatar storage paths.
 * - `ProfilePage`: rendering initials fallback, toggling password visibility, and rejecting invalid avatar file types.
 * - `ProfilePage`: confirming and removing an existing profile photo (updating profile + deleting from storage).
 * - `changePassword`: rejecting missing current password and matching old/new password before calling Supabase.
 * - `listPublicProducts`: rejecting non-numeric min/max prices and invalid pagination limits.
 * - `normalizeError`: masking internal Supabase, bucket, SQL, migration, and RLS error details while preserving safe messages.
 * - `ProfilePage`: rolling back/deleting an uploaded avatar when saving the profile image URL fails.
 */
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthContext } from '../features/auth/authContext.js';
import ProfilePage from '../pages/ProfilePage.jsx';
import { changePassword } from '../services/authService.js';
import { listPublicProducts } from '../services/productService.js';
import { normalizeError } from '../services/serviceHelpers.js';
import { extractStoragePathFromUrl } from '../services/storageService.js';
import { getUserInitials } from '../utils/roles.js';

vi.mock('../services/authService.js', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    updateProfile: vi.fn().mockResolvedValue({ data: {}, error: null }),
    updateProfileImage: vi.fn().mockResolvedValue({ data: {}, error: null }),
  };
});

vi.mock('../services/storageService.js', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    uploadProfileImage: vi.fn().mockResolvedValue({
      data: {
        path: 'u1/avatar/pic.png',
        publicUrl: 'https://example.supabase.co/storage/v1/object/public/profile-avatars/u1/avatar/pic.png',
      },
      error: null,
    }),
    deleteProfileImage: vi.fn().mockResolvedValue({ data: true, error: null }),
  };
});

const baseProfileAuth = {
  user: { id: 'u1', email: 'dawit@example.com' },
  profile: {
    id: 'u1',
    full_name: 'Dawit Alemayehu',
    email: 'dawit@example.com',
    role: 'buyer',
    seller_status: 'none',
    account_status: 'active',
    phone: '0911000000',
    campus_location: 'Main Campus',
    profile_image_url: null,
  },
  loading: false,
  isAuthenticated: true,
  isAdmin: false,
  isApprovedSeller: false,
  signUp: vi.fn(),
  signIn: vi.fn(),
  signOut: vi.fn(),
  refreshProfile: vi.fn().mockResolvedValue(null),
};

describe('Profile avatar, password validation & catalog query checks (GGB-23, GGB-28, GGB-48)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('derives initials and extracts profile avatar storage paths cleanly', () => {
    expect(getUserInitials('Dawit Alemayehu')).toBe('DA');
    expect(getUserInitials('', 'buyer@uni.edu')).toBe('B');
    expect(
      extractStoragePathFromUrl(
        'https://demo.supabase.co/storage/v1/object/public/profile-avatars/u1/avatar/pic.png'
      )
    ).toBe('u1/avatar/pic.png');
  });

  it('renders initials fallback and rejects invalid avatar files in ProfilePage', async () => {
    render(
      <AuthContext.Provider value={baseProfileAuth}>
        <MemoryRouter>
          <ProfilePage />
        </MemoryRouter>
      </AuthContext.Provider>
    );

    expect(screen.getByLabelText('Default profile initials')).toHaveTextContent('DA');
    const currentPwdInput = screen.getByLabelText(/^Current Password$/i);
    expect(currentPwdInput).toHaveAttribute('type', 'password');

    fireEvent.click(screen.getByRole('button', { name: /Show current password/i }));
    expect(currentPwdInput).toHaveAttribute('type', 'text');

    const fileInput = screen.getByLabelText(/Profile Photo/i);
    const badFile = new File(['bad'], 'resume.pdf', { type: 'application/pdf' });
    fireEvent.change(fileInput, { target: { files: [badFile] } });

    expect(await screen.findByText(/Only JPEG, PNG, and WebP images are allowed/i)).toBeInTheDocument();
  });

  it('allows removing an existing profile photo in ProfilePage', async () => {
    const { updateProfileImage } = await import('../services/authService.js');
    const { deleteProfileImage } = await import('../services/storageService.js');

    render(
      <AuthContext.Provider
        value={{
          ...baseProfileAuth,
          profile: {
            ...baseProfileAuth.profile,
            profile_image_url:
              'https://demo.supabase.co/storage/v1/object/public/profile-avatars/u1/avatar/pic.png',
          },
        }}
      >
        <MemoryRouter>
          <ProfilePage />
        </MemoryRouter>
      </AuthContext.Provider>
    );

    fireEvent.click(screen.getByRole('button', { name: /Remove Photo/i }));

    const dialog = await screen.findByRole('alertdialog');
    expect(dialog).toHaveTextContent(/Are you sure you want to remove your profile photo/i);
    const confirmButtons = screen.getAllByRole('button', { name: /Remove Photo/i });
    fireEvent.click(confirmButtons[confirmButtons.length - 1]);

    expect(await screen.findByText(/Profile image removed/i)).toBeInTheDocument();
    expect(updateProfileImage).toHaveBeenCalledWith(null);
    expect(deleteProfileImage).toHaveBeenCalled();
  });

  it('validates current password presence and mismatch before calling Supabase', async () => {
    const missingCurrent = await changePassword({
      currentPassword: '',
      newPassword: 'Password123',
      confirmPassword: 'Password123',
    });
    expect(missingCurrent.error?.message).toMatch(/Current password is required/i);

    const samePassword = await changePassword({
      currentPassword: 'Password123',
      newPassword: 'Password123',
      confirmPassword: 'Password123',
    });
    expect(samePassword.error?.message).toMatch(/must be different/i);
  });

  it('rejects non-numeric price filters and invalid pagination limits in listPublicProducts', async () => {
    const badMin = await listPublicProducts({ minPrice: 'abc' });
    expect(badMin.error?.message).toMatch(/Minimum price must be a valid non-negative number/i);

    const badMax = await listPublicProducts({ maxPrice: 'xyz' });
    expect(badMax.error?.message).toMatch(/Maximum price must be a valid non-negative number/i);

    const badLimit = await listPublicProducts({ limit: 0 });
    expect(badLimit.error?.message).toMatch(/Limit must be an integer/i);
  });

  it('masks internal Supabase, bucket, SQL, and RLS error details from end users', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});

    const bucketErr = normalizeError(
      { message: 'Storage bucket "profile-avatars" not found. Run migration in SQL Editor.' },
      'Photo uploads are temporarily unavailable.'
    );
    expect(bucketErr.error?.message).toBe('Photo uploads are temporarily unavailable.');
    expect(bucketErr.error?.message).not.toMatch(/profile-avatars|bucket|sql|migration|supabase/i);

    const rlsErr = normalizeError(
      { message: 'new row violates row-level security policy for table "profiles"' },
      'You do not have permission to perform this action.'
    );
    expect(rlsErr.error?.message).toBe('You do not have permission to perform this action.');

    const safeErr = normalizeError(
      { message: 'Product title must be at least 2 characters.' },
      'Fallback'
    );
    expect(safeErr.error?.message).toBe('Product title must be at least 2 characters.');

    spy.mockRestore();
  });

  it('cleans up uploaded avatar if saving the profile photo fails', async () => {
    const { updateProfileImage } = await import('../services/authService.js');
    const { deleteProfileImage } = await import('../services/storageService.js');
    updateProfileImage.mockResolvedValueOnce({
      data: null,
      error: { message: 'Unable to update your profile photo right now.' },
    });

    render(
      <AuthContext.Provider value={baseProfileAuth}>
        <MemoryRouter>
          <ProfilePage />
        </MemoryRouter>
      </AuthContext.Provider>
    );

    const fileInput = screen.getByLabelText(/Profile Photo/i);
    const validFile = new File(['img'], 'avatar.png', { type: 'image/png' });
    fireEvent.change(fileInput, { target: { files: [validFile] } });

    expect(await screen.findByText(/Unable to update your profile photo right now/i)).toBeInTheDocument();
    expect(deleteProfileImage).toHaveBeenCalledWith('u1/avatar/pic.png');
  });
});
