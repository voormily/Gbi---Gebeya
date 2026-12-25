/**
 * Reusable Empty State Component (`EmptyState.jsx`)
 *
 * Displays a centered icon, heading, description, and optional primary CTA rendered either
 * as a React Router `<Link>` (`actionTo`) or a `<button>` (`onAction`).
 */
import { Link } from 'react-router-dom';

export default function EmptyState({
  icon = 'inventory_2',
  title = 'Nothing here yet',
  description = 'Check back soon or explore other items in the campus marketplace.',
  actionLabel,
  actionTo,
  onAction,
}) {
  return (
    <div className="empty-state">
      <span className="material-symbols-rounded" aria-hidden="true">
        {icon}
      </span>
      <h2>{title}</h2>
      <p>{description}</p>
      {actionLabel && actionTo ? (
        <Link to={actionTo} className="btn btn-primary">
          {actionLabel}
        </Link>
      ) : null}
      {actionLabel && onAction && !actionTo ? (
        <button type="button" className="btn btn-primary" onClick={onAction}>
          {actionLabel}
        </button>
      ) : null}
    </div>
  );
}
