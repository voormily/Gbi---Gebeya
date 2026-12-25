/**
 * Dismissible Error Alert Banner (`ErrorBanner.jsx`)
 *
 * Renders an accessible `role="alert"` error box when `message` is non-empty,
 * with an optional "Dismiss" button wired to `onDismiss`.
 */
export default function ErrorBanner({ message, onDismiss }) {
  if (!message) return null;

  return (
    <div className="error-banner" role="alert">
      <div className="error-banner__content">
        <span className="material-symbols-rounded" aria-hidden="true">
          error
        </span>
        <span>{message}</span>
      </div>
      {onDismiss ? (
        <button
          type="button"
          className="btn btn-sm btn-outline"
          onClick={onDismiss}
          aria-label="Dismiss error"
        >
          Dismiss
        </button>
      ) : null}
    </div>
  );
}
