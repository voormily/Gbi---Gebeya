/**
 * Reusable Destructive Confirmation Dialog (`ConfirmDialog.jsx`)
 *
 * Accessible `alertdialog` modal supporting Escape key and backdrop dismissal when not busy.
 * Uses danger button styling (`btn-danger`) and defaults to "Delete" / "Deleting...".
 * Note: For non-destructive actions (like unbanning an account), use a custom primary-styled modal.
 */
import { useEffect } from 'react';

export default function ConfirmDialog({
  open,
  title = 'Are you sure?',
  message = 'This action cannot be undone.',
  confirmLabel = 'Delete',
  cancelLabel = 'Cancel',
  busy = false,
  onConfirm,
  onCancel,
}) {
  useEffect(() => {
    if (!open) return undefined;

    function handleKeyDown(event) {
      if (event.key === 'Escape' && !busy) {
        onCancel?.();
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, busy, onCancel]);

  if (!open) return null;

  return (
    <div
      className="confirm-backdrop"
      role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget && !busy) {
          onCancel?.();
        }
      }}
    >
      <div
        className="confirm-dialog"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-dialog-title"
        aria-describedby="confirm-dialog-desc"
      >
        <div className="confirm-dialog__header">
          <span className="confirm-dialog__icon" aria-hidden="true">
            <span className="material-symbols-rounded">warning</span>
          </span>
          <div>
            <h2 id="confirm-dialog-title" className="confirm-dialog__title">
              {title}
            </h2>
            <p id="confirm-dialog-desc" className="confirm-dialog__message">
              {message}
            </p>
          </div>
        </div>

        <div className="confirm-dialog__actions">
          <button
            type="button"
            className="btn btn-sm btn-outline"
            disabled={busy}
            onClick={onCancel}
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            className="btn btn-sm btn-danger"
            disabled={busy}
            onClick={onConfirm}
          >
            {busy ? 'Deleting...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
