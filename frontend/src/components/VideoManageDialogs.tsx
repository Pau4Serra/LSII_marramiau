import { ChangeEvent, FormEvent, ReactNode, useEffect, useRef, useState } from 'react';
import { Video } from '../types/video';
import VideoMetadataFields from './VideoMetadataFields';
import { THUMBNAIL_TYPE, resolveMediaUrl } from '../utils/videoThumbnail';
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

export interface VideoDetailsChanges {
  title: string;
  description: string;
  categories: string[];
  tags: string[];
  // Nova miniatura WEBP escollida pel propietari, o null si es conserva l'actual
  thumbnail: File | null;
}

interface EditVideoDialogProps {
  video: Video;
  saving: boolean;
  error: string;
  onSave: (details: VideoDetailsChanges) => void;
  onCancel: () => void;
}

export function EditVideoDialog({ video, saving, error, onSave, onCancel }: EditVideoDialogProps) {
  const [title, setTitle] = useState(video.title);
  const [description, setDescription] = useState(video.description ?? '');
  const [category, setCategory] = useState<string | null>(video.categories?.[0] ?? null);
  const [tags, setTags] = useState(video.tags ?? []);
  const [newThumbnail, setNewThumbnail] = useState<{ file: File; preview: string } | null>(null);
  const [thumbnailError, setThumbnailError] = useState('');
  const thumbnailInputRef = useRef<HTMLInputElement>(null);

  // Allibera la URL temporal de la previsualització quan es canvia o es tanca el diàleg
  useEffect(() => {
    if (!newThumbnail) return;
    return () => URL.revokeObjectURL(newThumbnail.preview);
  }, [newThumbnail]);

  const handleThumbnailChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] ?? null;
    event.target.value = '';
    if (!file) return;
    if (file.type !== THUMBNAIL_TYPE) {
      setThumbnailError('Only WEBP images can be used as thumbnails.');
      return;
    }
    setThumbnailError('');
    setNewThumbnail({ file, preview: URL.createObjectURL(file) });
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!title.trim()) return;
    onSave({
      title: title.trim(),
      description,
      categories: category ? [category] : [],
      tags,
      thumbnail: newThumbnail?.file ?? null,
    });
  };

  const thumbnailSrc = newThumbnail?.preview ?? (video.thumbnail ? resolveMediaUrl(video.thumbnail) : '');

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
        <VideoMetadataFields
          idPrefix="edit-video"
          category={category}
          tags={tags}
          disabled={saving}
          onCategoryChange={setCategory}
          onTagsChange={setTags}
        />
        <span className="video-dialog-label" id="edit-video-thumbnail-heading">
          Thumbnail
        </span>
        <div className="video-dialog-thumbnail" role="group" aria-labelledby="edit-video-thumbnail-heading">
          {thumbnailSrc ? (
            <img
              src={thumbnailSrc}
              alt={newThumbnail ? 'New thumbnail preview' : 'Current thumbnail'}
              className="video-dialog-thumbnail-preview"
            />
          ) : (
            <div className="video-dialog-thumbnail-preview video-dialog-thumbnail-empty">No thumbnail</div>
          )}
          <div className="video-dialog-thumbnail-actions">
            <input
              ref={thumbnailInputRef}
              id="edit-video-thumbnail"
              type="file"
              accept={THUMBNAIL_TYPE}
              aria-label="Choose a new WEBP thumbnail"
              onChange={handleThumbnailChange}
              disabled={saving}
              hidden
            />
            <button
              type="button"
              className="video-dialog-secondary"
              onClick={() => thumbnailInputRef.current?.click()}
              disabled={saving}
            >
              Change thumbnail
            </button>
            {newThumbnail && (
              <button
                type="button"
                className="video-dialog-link"
                onClick={() => setNewThumbnail(null)}
                disabled={saving}
              >
                Keep current thumbnail
              </button>
            )}
            <p className="video-dialog-hint">
              {newThumbnail ? newThumbnail.file.name : 'WEBP image. It replaces the current one when you save.'}
            </p>
          </div>
        </div>
        {thumbnailError && (
          <p className="video-dialog-error" role="alert">
            {thumbnailError}
          </p>
        )}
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
