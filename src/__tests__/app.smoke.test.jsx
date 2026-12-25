/**
 * Application Smoke Test (GGB-75)
 *
 * Performs a lightweight end-to-end render check of the root `<App />` component:
 * - Verifies GBI Gebeya branding, the hero heading ("Everything You Need on Campus"),
 *   and primary Marketplace navigation render cleanly without runtime crashes.
 *
 * Auth, category, and product services are stubbed to simulate an unauthenticated initial load.
 */
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import App from '../App.jsx';

vi.mock('../services/authService.js', () => ({
  getCurrentSession: vi.fn().mockResolvedValue({ data: null, error: null }),
  getCurrentProfile: vi.fn().mockResolvedValue({ data: null, error: null }),
  onAuthStateChange: vi.fn().mockReturnValue({ data: { subscription: { unsubscribe: vi.fn() } } }),
  signIn: vi.fn(),
  signOut: vi.fn(),
  signUp: vi.fn(),
}));

vi.mock('../services/categoryService.js', () => ({
  listCategories: vi.fn().mockResolvedValue({ data: [], error: null }),
}));

vi.mock('../services/productService.js', () => ({
  listPublicProducts: vi.fn().mockResolvedValue({ data: [], error: null }),
}));

describe('App smoke test (GGB-75)', () => {
  it('renders GBI Gebeya branding and marketplace navigation without crashing', async () => {
    render(<App />);

    expect(await screen.findByRole('heading', { name: /Everything You Need on Campus/i })).toBeInTheDocument();
    expect(screen.getAllByText(/GBI/i).length).toBeGreaterThan(0);
    expect(screen.getByRole('link', { name: /^Marketplace$/i })).toBeInTheDocument();
  });
});
