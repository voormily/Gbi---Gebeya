/**
 * 404 Not Found Fallback Page (`*`)
 *
 * Renders a friendly `<EmptyState />` with a link back to the Home page for unmatched routes.
 */
import EmptyState from '../components/common/EmptyState.jsx';
import { ROUTES } from '../utils/routes.js';

export default function NotFoundPage() {
  return (
    <section className="page-section container">
      <EmptyState
        icon="explore_off"
        title="Page not found"
        description="The page you requested does not exist or may have moved."
        actionLabel="Back to Home"
        actionTo={ROUTES.HOME}
      />
    </section>
  );
}
