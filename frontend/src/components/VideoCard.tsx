import { ReactNode, SyntheticEvent } from 'react';
import { Video } from '../types/video';
import { getEnv } from '../utils/Env';
import { channelPath, navigateTo } from '../utils/navigation';
import './VideoCard.css';

interface VideoCardProps {
  video?: Video;
  onClick?: (video: Video) => void;
  // Accions opcionals (p. ex. el menú de tres punts) a la dreta del títol
  actions?: ReactNode;
  // A la pàgina d'un canal no cal repetir el nom del canal a cada targeta
  hideChannel?: boolean;
  showUploadDate?: boolean;
}

const TIME_UNITS: [Intl.RelativeTimeFormatUnit, number][] = [
  ['year', 365 * 24 * 3600],
  ['month', 30 * 24 * 3600],
  ['week', 7 * 24 * 3600],
  ['day', 24 * 3600],
  ['hour', 3600],
  ['minute', 60],
];

export const formatTimeAgo = (date?: string, now: Date = new Date()): string => {
  if (!date) return '';
  const time = new Date(date).getTime();
  if (isNaN(time)) return '';
  const seconds = Math.max(0, Math.floor((now.getTime() - time) / 1000));
  for (const [unit, unitSeconds] of TIME_UNITS) {
    const value = Math.floor(seconds / unitSeconds);
    if (value >= 1) return `${value} ${unit}${value === 1 ? '' : 's'} ago`;
  }
  return 'just now';
};

export const formatDuration = (seconds?: number | string): string => {
  if (seconds === undefined || seconds === null || seconds === '') return '';
  const num = typeof seconds === 'string' ? Number(seconds) : seconds;
  if (isNaN(num) || num < 0) return '';

  const totalSeconds = Math.floor(num);
  const hrs = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = totalSeconds % 60;
  const formattedSecs = secs.toString().padStart(2, '0');

  if (hrs > 0) {
    const formattedMins = mins.toString().padStart(2, '0');
    return `${hrs}:${formattedMins}:${formattedSecs}`;
  }
  return `${mins}:${formattedSecs}`;
};

export const formatViews = (views?: number | string): string => {
  if (views === undefined || views === null || views === '') return '';
  const num = typeof views === 'string' ? Number(views) : views;
  if (isNaN(num)) return String(views);

  if (num >= 1_000_000_000) {
    const formatted = (num / 1_000_000_000).toFixed(1).replace(/\.0$/, '');
    return `${formatted} B`;
  }
  if (num >= 1_000_000) {
    const formatted = (num / 1_000_000).toFixed(1).replace(/\.0$/, '');
    return `${formatted} M`;
  }
  if (num >= 1_000) {
    const formatted = (num / 1_000).toFixed(1).replace(/\.0$/, '');
    return `${formatted} K`;
  }
  return String(num);
};

export const VideoCard = ({ video, onClick, actions, hideChannel = false, showUploadDate = false }: VideoCardProps) => {
  const isPlaceholder = !video || (!video.title && !video.thumbnail);

  if (isPlaceholder) {
    return (
      <div className="video-card video-card--placeholder" aria-hidden="true">
        <div className="video-thumbnail-placeholder" />
        <div className="video-details-placeholder">
          <div className="video-title-placeholder" />
        </div>
      </div>
    );
  }

  const durationText = formatDuration(video.duration);
  const channelName = hideChannel ? undefined : video.channelName;
  const uploadedText = showUploadDate ? formatTimeAgo(video.uploadDate ?? video.createdAt) : '';
  const channelId = video.channelId;

  const openChannel = (event: SyntheticEvent) => {
    // El clic al nom del canal no ha d'obrir el vídeo
    event.stopPropagation();
    if (channelId) navigateTo(channelPath(channelId));
  };

  return (
    <div
      className="video-card"
      onClick={() => onClick && video && onClick(video)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.target !== e.currentTarget) return;
        if ((e.key === 'Enter' || e.key === ' ') && onClick && video) {
          onClick(video);
        }
      }}
    >
      <div className="video-thumbnail-wrapper">
        {video.thumbnail ? (
          <img src={getThumbnailSrc(video.thumbnail)} alt={video.title} className="video-thumbnail-img" />
        ) : (
          <div className="video-thumbnail-fallback" />
        )}
        {durationText && <span className="video-duration">{durationText}</span>}
      </div>
      <div className={`video-details${actions ? ' video-details--with-actions' : ''}`}>
        <div className="video-text">
          <h3 className="video-title" title={video.title}>
            {video.title}
          </h3>
          {(channelName || video.viewsCount !== undefined || uploadedText) && (
            <div className="video-metadata">
              {channelName &&
                (channelId ? (
                  <span
                    className="video-channel video-channel--link"
                    role="link"
                    tabIndex={0}
                    aria-label={`Go to ${channelName} channel`}
                    onClick={openChannel}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') openChannel(event);
                    }}
                  >
                    {channelName}
                  </span>
                ) : (
                  <span className="video-channel">{channelName}</span>
                ))}
              {video.viewsCount !== undefined && (
                <span className="video-views">{formatViews(video.viewsCount)} views</span>
              )}
              {uploadedText && <span className="video-upload-date">{uploadedText}</span>}
            </div>
          )}
        </div>
        {actions}
      </div>
    </div>
  );
};

export default VideoCard;

const getThumbnailSrc = (thumb?: string) => {
  if (!thumb) return undefined;
  if (thumb.startsWith('http://') || thumb.startsWith('https://')) return thumb;
  return `${getEnv().MEDIA_BASE_URL}${thumb.replace(/^\/media/, '')}`;
};
