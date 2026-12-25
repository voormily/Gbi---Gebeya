/**
 * Vitest Global Test Setup
 *
 * Configures the shared test environment for all suites in `src/__tests__/`:
 * - Registers `@testing-library/jest-dom/vitest` matchers (e.g., `toBeInTheDocument`, `toHaveAttribute`).
 * - Runs React Testing Library `cleanup()` after every test so rendered DOM state never leaks between cases.
 */
import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

afterEach(() => {
  cleanup();
});
