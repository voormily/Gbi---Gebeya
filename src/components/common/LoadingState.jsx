/**
 * Accessible Loading Spinner (`LoadingState.jsx`)
 *
 * Renders a polite live-region spinner with an optional status message while async data loads.
 */
export default function LoadingState({ message = 'Loading...' }) {
  return (
    <div className="loading-state" role="status" aria-live="polite">
      <div className="loading-spinner" aria-hidden="true" />
      <p>{message}</p>
    </div>
  );
}
