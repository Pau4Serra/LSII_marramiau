import { ChangeEvent, FormEvent, useEffect, useRef, useState } from 'react';
import axios from 'axios';
import Navbar from '../components/Navbar';
import VideoMetadataFields from '../components/VideoMetadataFields';
import { User } from '../types/user';
import { Video } from '../types/video';
import { getEnv } from '../utils/Env';
import { MAX_TITLE_LENGTH, MAX_VIDEO_SIZE_BYTES, TOO_LARGE_MESSAGE, uploadErrorMessage } from '../utils/uploadErrors';
import './UploadPage.css';

// El backend només accepta vídeos MP4 i miniatures WEBP (POST /videos/upload, multipart)
const ACCEPTED_VIDEO_TYPE = 'video/mp4';
const THUMBNAIL_TYPE = 'image/webp';

const formatList = (items: string[]) =>
  items.length <= 1 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;

interface UploadPageProps {
  user: User | null;
  onLoginClick: () => void;
  onProfileClick: () => void;
  onSearch: (query: string) => void;
  darkMode: boolean;
  onToggleTheme: () => void;
  onUploaded: (video: Video) => void;
}

export default function UploadPage({
  user,
  onLoginClick,
  onProfileClick,
  onSearch,
  darkMode,
  onToggleTheme,
  onUploaded,
}: UploadPageProps) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<string | null>(null);
  const [tags, setTags] = useState<string[]>([]);
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [duration, setDuration] = useState<number | null>(null);
  const [thumbnailPreview, setThumbnailPreview] = useState('');
  const [thumbnailBlob, setThumbnailBlob] = useState<Blob | null>(null);
  const [customThumbnail, setCustomThumbnail] = useState<{ file: File; preview: string } | null>(null);
  const [durationError, setDurationError] = useState('');
  const [fileError, setFileError] = useState('');
  const [thumbnailError, setThumbnailError] = useState('');
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const thumbnailInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!customThumbnail) {
      return;
    }

    return () => URL.revokeObjectURL(customThumbnail.preview);
  }, [customThumbnail]);

  useEffect(() => {
    if (!videoFile) {
      setDuration(null);
      setThumbnailPreview('');
      setThumbnailBlob(null);
      setThumbnailError('');
      setDurationError('');
      return;
    }

    const objectUrl = URL.createObjectURL(videoFile);
    const video = document.createElement('video');
    video.preload = 'auto';
    video.onloadedmetadata = () => {
      if (Number.isFinite(video.duration) && video.duration > 0) {
        setDuration(Math.ceil(video.duration));
        setDurationError('');
      } else {
        setDuration(null);
        setDurationError('Could not read the duration from this video.');
      }
    };
    video.onloadeddata = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
        const context = canvas.getContext('2d');
        if (!context || canvas.width === 0 || canvas.height === 0) {
          setThumbnailPreview('');
          return;
        }
        context.drawImage(video, 0, 0, canvas.width, canvas.height);
        setThumbnailPreview(canvas.toDataURL('image/jpeg'));
        // La miniatura que s'envia al backend ha de ser WEBP
        canvas.toBlob(
          (blob) => {
            const valid = blob !== null && blob.type === THUMBNAIL_TYPE;
            setThumbnailBlob(valid ? blob : null);
            setThumbnailError(valid ? '' : 'Could not create a thumbnail for this video.');
          },
          THUMBNAIL_TYPE,
          0.85
        );
      } catch {
        setThumbnailPreview('');
        setThumbnailBlob(null);
        setThumbnailError('Could not create a thumbnail for this video.');
      }
    };
    video.onerror = () => {
      setDuration(null);
      setDurationError('Could not read the duration from this video.');
      setThumbnailPreview('');
      setThumbnailBlob(null);
      setThumbnailError('Could not create a thumbnail for this video.');
    };
    video.src = objectUrl;

    return () => {
      video.onloadedmetadata = null;
      video.onloadeddata = null;
      video.onerror = null;
      URL.revokeObjectURL(objectUrl);
    };
  }, [videoFile]);

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] ?? null;
    setDuration(null);
    setDurationError('');
    setUploadError('');
    setThumbnailBlob(null);
    setThumbnailPreview('');
    setCustomThumbnail(null);
    setThumbnailError('');
    if (file && file.type !== ACCEPTED_VIDEO_TYPE) {
      setFileError('Only MP4 videos can be uploaded.');
      // Buida l'input perquè no mostri el nom d'un fitxer rebutjat
      event.target.value = '';
      setVideoFile(null);
      return;
    }
    if (file && file.size === 0) {
      setFileError('This file is empty. Please choose another video.');
      // Buida l'input perquè no mostri el nom d'un fitxer rebutjat
      event.target.value = '';
      setVideoFile(null);
      return;
    }
    if (file && file.size > MAX_VIDEO_SIZE_BYTES) {
      setFileError(TOO_LARGE_MESSAGE);
      // Buida l'input perquè no mostri el nom d'un fitxer rebutjat
      event.target.value = '';
      setVideoFile(null);
      return;
    }
    setFileError('');
    setVideoFile(file);
  };

  const handleThumbnailChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] ?? null;
    event.target.value = '';
    if (!file) return;
    if (file.type !== THUMBNAIL_TYPE) {
      setThumbnailError('Only WEBP images can be used as thumbnails.');
      return;
    }

    setCustomThumbnail({ file, preview: URL.createObjectURL(file) });
    setThumbnailError('');
  };

  const selectedThumbnail = customThumbnail?.file ?? thumbnailBlob;
  const canUpload =
    Boolean(user) &&
    Boolean(videoFile) &&
    duration !== null &&
    selectedThumbnail !== null &&
    title.trim() !== '' &&
    description.trim() !== '' &&
    !uploading;

  // Explica per què el botó està desactivat
  const missingFields = [
    !videoFile && 'a video file',
    title.trim() === '' && 'a title',
    description.trim() === '' && 'a description',
    videoFile && selectedThumbnail === null && !thumbnailError && 'a thumbnail (still being prepared)',
  ].filter((field): field is string => Boolean(field));
  const missingFieldsMessage =
    user && !uploading && missingFields.length > 0 ? `To upload, add ${formatList(missingFields)}.` : '';

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!canUpload || !videoFile || !selectedThumbnail || duration === null) return;

    const metadata = {
      title: title.trim(),
      duration,
      meta: {
        description: description.trim(),
        categories: category ? [category] : [],
        tags,
      },
    };
    const formData = new FormData();
    // La part "metadata" s'ha d'enviar com a JSON perquè Spring la pugui deserialitzar
    formData.append('metadata', new Blob([JSON.stringify(metadata)], { type: 'application/json' }));
    formData.append('file', videoFile, videoFile.name);
    formData.append('thumbnail', selectedThumbnail, customThumbnail?.file.name ?? 'thumbnail.webp');

    setUploading(true);
    setUploadError('');
    setUploadProgress(0);
    try {
      const response = await axios.post<Video>(`${getEnv().API_BASE_URL}/videos/upload`, formData, {
        withCredentials: true,
        // Amb aquesta capçalera Spring Security respon 401 en lloc de redirigir a Google
        headers: { 'X-Requested-With': 'XMLHttpRequest' },
        onUploadProgress: (event) => {
          if (event.total) setUploadProgress(Math.round((event.loaded / event.total) * 100));
        },
      });
      onUploaded(response.data);
    } catch (error) {
      setUploadError(uploadErrorMessage(error));
      setUploading(false);
      setUploadProgress(null);
    }
  };

  return (
    <>
      <Navbar
        user={user}
        onLoginClick={onLoginClick}
        onProfileClick={onProfileClick}
        onSearch={onSearch}
        darkMode={darkMode}
        onToggleTheme={onToggleTheme}
      />
      <main className="upload-page">
        <button type="button" className="upload-back-button" onClick={onProfileClick}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M19 12H5m7 7-7-7 7-7" />
          </svg>
          Back to profile
        </button>
        <h1>Upload a video</h1>
        {!user && (
          <p className="upload-login-message" role="status">
            Log in to upload videos.
          </p>
        )}
        <form className="upload-form" onSubmit={handleSubmit}>
          <section className="upload-file-panel" aria-labelledby="upload-file-heading">
            <h2 id="upload-file-heading">Video file</h2>
            <label htmlFor="upload-video-file" className="upload-file-label">
              Choose a video file
            </label>
            <input
              id="upload-video-file"
              name="file"
              type="file"
              accept={ACCEPTED_VIDEO_TYPE}
              onChange={handleFileChange}
              disabled={uploading}
              required
            />
            <input type="hidden" name="duration" value={duration ?? ''} />
            <input
              ref={thumbnailInputRef}
              id="upload-thumbnail-file"
              name="thumbnailFile"
              type="file"
              accept={THUMBNAIL_TYPE}
              onChange={handleThumbnailChange}
              disabled={!videoFile || uploading}
              hidden
            />

            {videoFile && <p className="upload-selected-file">{videoFile.name}</p>}
            <button
              type="button"
              className="upload-thumbnail-picker"
              onClick={() => thumbnailInputRef.current?.click()}
              disabled={!videoFile || uploading}
              aria-label="Choose a WEBP thumbnail"
            >
              {customThumbnail?.preview || thumbnailPreview ? (
                <img
                  className="upload-thumbnail-preview"
                  src={customThumbnail?.preview || thumbnailPreview}
                  alt="Video thumbnail preview"
                />
              ) : (
                <span className="upload-thumbnail-placeholder" role="img" aria-label="Video thumbnail preview">
                  {videoFile ? 'Preparing thumbnail preview…' : 'Thumbnail preview will appear here'}
                </span>
              )}
            </button>
            <p className="upload-thumbnail-hint">Click the thumbnail to choose an optional WEBP image.</p>
            {fileError && (
              <p className="upload-error" role="alert">
                {fileError}
              </p>
            )}
            {thumbnailError && (
              <p className="upload-error" role="alert">
                {thumbnailError}
              </p>
            )}
            {durationError && (
              <p id="upload-duration-error" className="upload-error" role="alert">
                {durationError}
              </p>
            )}
          </section>

          <section className="upload-details-panel" aria-label="Video details">
            <label htmlFor="upload-title">Video title</label>
            <input
              id="upload-title"
              name="title"
              type="text"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              maxLength={MAX_TITLE_LENGTH}
              disabled={uploading}
              required
            />
            {title.length >= MAX_TITLE_LENGTH && (
              <p className="upload-field-hint">Titles can be up to {MAX_TITLE_LENGTH} characters.</p>
            )}

            <label htmlFor="upload-description">Description</label>
            <textarea
              id="upload-description"
              name="description"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              rows={8}
              disabled={uploading}
              required
            />
            <VideoMetadataFields
              idPrefix="upload"
              category={category}
              tags={tags}
              disabled={uploading}
              onCategoryChange={setCategory}
              onTagsChange={setTags}
            />
          </section>

          <button type="submit" className="upload-submit-button" disabled={!canUpload}>
            {uploading ? 'Uploading...' : 'Upload video'}
          </button>
          {missingFieldsMessage && <p className="upload-missing-hint">{missingFieldsMessage}</p>}
          {uploading && uploadProgress !== null && (
            <div className="upload-progress">
              <progress max={100} value={uploadProgress} aria-label="Upload progress" />
              <span>{uploadProgress < 100 ? `${uploadProgress}%` : 'Processing video...'}</span>
            </div>
          )}
          {uploadError && (
            <p className="upload-error upload-submit-error" role="alert">
              {uploadError}
            </p>
          )}
        </form>
      </main>
    </>
  );
}
