import { FormEvent, ReactNode, useEffect, useState } from 'react';
import { Video } from '../types/video';
import './VideoManageDialogs.css';

interface DialogShellProps {
  titleId: string;
  title: string;
  busy: boolean;
  onCancel: () => void;
  children: ReactNode;
}

// Finestra modal senzilla: es tanca amb Escape o clicant fora, excepte mentre es desa
function DialogShell({ titleId, title, busy, onCancel, children }: DialogShellProps) {
  useEffect(() => {
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !busy) onCancel();
    };
    document.addEventListener('keydown', handleEscape);
    return () => document.removeEventListener('keydown', handleEscape);
  }, [busy, onCancel]);

  return (
    <div
      className="video-dialog-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busy) onCancel();
      }}
    >
      <div className="video-dialog" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <h2 id={titleId}>{title}</h2>
        {children}
      </div>
    </div>
  );
}

interface EditVideoDialogProps {
  video: Video;
  saving: boolean;
  error: string;
  onSave: (details: { title: string; description: string }) => void;
  onCancel: () => void;
}

export function EditVideoDialog({ video, saving, error, onSave, onCancel }: EditVideoDialogProps) {
  const [title, setTitle] = useState(video.title);
  const [description, setDescription] = useState(video.description ?? '');

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!title.trim()) return;
    onSave({ title: title.trim(), description });
  };

  return (
    <DialogShell titleId="edit-video-heading" title="Edit video details" busy={saving} onCancel={onCancel}>
      <form className="video-dialog-form" onSubmit={handleSubmit}>
        <label htmlFor="edit-video-title">Title</label>
        <input
          id="edit-video-title"
          value={title}
          maxLength={255}
          onChange={(event) => setTitle(event.target.value)}
          disabled={saving}
          autoFocus
          required
        />
        <label htmlFor="edit-video-description">Description</label>
        <textarea
          id="edit-video-description"
          value={description}
          maxLength={10000}
          rows={6}
          onChange={(event) => setDescription(event.target.value)}
          disabled={saving}
        />
        {error && (
          <p className="video-dialog-error" role="alert">
            {error}
          </p>
        )}
        <div className="video-dialog-actions">
          <button type="button" className="video-dialog-secondary" onClick={onCancel} disabled={saving}>
            Cancel
          </button>
          <button type="submit" className="video-dialog-primary" disabled={saving || !title.trim()}>
            {saving ? 'Saving...' : 'Save'}
          </button>
        </div>
      </form>
    </DialogShell>
  );
}

interface DeleteVideoDialogProps {
  video: Video;
  deleting: boolean;
  error: string;
  onConfirm: () => void;
  onCancel: () => void;
}

export function DeleteVideoDialog({ video, deleting, error, onConfirm, onCancel }: DeleteVideoDialogProps) {
  return (
    <DialogShell titleId="delete-video-heading" title="Delete video?" busy={deleting} onCancel={onCancel}>
      <p className="video-dialog-text">
        “{video.title}” will be removed from ProTube and from your videos. This can’t be undone.
      </p>
      {error && (
        <p className="video-dialog-error" role="alert">
          {error}
        </p>
      )}
      <div className="video-dialog-actions">
        <button type="button" className="video-dialog-secondary" onClick={onCancel} disabled={deleting}>
          Cancel
        </button>
        <button type="button" className="video-dialog-primary" onClick={onConfirm} disabled={deleting} autoFocus>
          {deleting ? 'Deleting...' : 'Delete'}
        </button>
      </div>
    </DialogShell>
  );
}
