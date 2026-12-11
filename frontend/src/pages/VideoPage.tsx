import { useCallback, useEffect, useRef, useState } from 'react';
import axios from 'axios';
import Navbar from '../components/Navbar';
import VideoCard from '../components/VideoCard';
import CommentSection from '../components/CommentSection';
import VideoActionsMenu from '../components/VideoActionsMenu';
import ChannelAvatar from '../components/ChannelAvatar';
import SubscribeButton from '../components/SubscribeButton';
import { channelPath, navigateTo } from '../utils/navigation';
import { DeleteVideoDialog, EditVideoDialog, VideoDetailsChanges } from '../components/VideoManageDialogs';
import { updateVideoThumbnail } from '../utils/videoThumbnail';
import { getEnv } from '../utils/Env';
import { useAllVideos } from '../useAllVideos';
import { getRecommendations } from '../utils/videoOrder';
import { PublicUser, User } from '../types/user';
import { Video } from '../types/video';
import './VideoPage.css';

interface VideoDetails {
  id: string;
  title: string;
  description?: string;
  thumbnail?: string;
  channelId?: string;
  channelName?: string;
  viewsCount?: number;
  likeCount?: number;
  categories?: string[];
  tags?: string[];
  uploadDate?: string;
  videoUrl: string;
}

interface VideoLikeState {
  likeCount: number;
  likedByCurrentUser: boolean;
}

interface VideoPageProps {
  videoId: string;
  user?: User | null;
  onLoginClick?: () => void;
  darkMode?: boolean;
  onToggleTheme?: () => void;
  onSearch?: (query: string) => void;
  onProfileClick?: () => void;
  // Avisa l'App quan el propietari edita o elimina el vídeo, per refrescar la portada
  onVideosChanged?: () => void;
}

const resolveMediaUrl = (url: string) => {
  if (url.startsWith('http')) {
    return url;
  }

  return `${getEnv().MEDIA_BASE_URL}${url.replace(/^\/media/, '')}`;
};

const formatCount = (count: number) => {
  if (count >= 1_000_000) {
    return `${Number((count / 1_000_000).toFixed(1))}M`;
  }

  if (count >= 1_000) {
    return `${Number((count / 1_000).toFixed(1))}k`;
  }

  return count.toString();
};

export default function VideoPage({
  videoId,
  user,
  onLoginClick,
  darkMode,
  onToggleTheme,
  onSearch,
  onProfileClick,
  onVideosChanged,
}: VideoPageProps) {
  const [video, setVideo] = useState<VideoDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [liked, setLiked] = useState(false);
  const [likeCount, setLikeCount] = useState(0);
  const [likeLoading, setLikeLoading] = useState(true);
  const [likeUpdating, setLikeUpdating] = useState(false);
  const [likeError, setLikeError] = useState('');
  const [isOwner, setIsOwner] = useState(false);
  const [dialog, setDialog] = useState<'edit' | 'delete' | null>(null);
  const [videoActionBusy, setVideoActionBusy] = useState(false);
  const [videoActionError, setVideoActionError] = useState('');
  const [channel, setChannel] = useState<PublicUser | null>(null);
  const { value: videos } = useAllVideos();
  const videoRef = useRef<HTMLVideoElement>(null);
  const userId = user?.id;
  // Vídeo per al qual ja s'ha registrat la view en aquesta visita (evita comptar-la dues vegades)
  const viewRecordedFor = useRef<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    setLiked(false);
    setLikeCount(0);
    setLikeError('');
    setLikeLoading(true);
    setIsOwner(false);
    setDialog(null);

    const fetchVideo = async () => {
      try {
        const response = await axios.get<VideoDetails>(`${getEnv().API_BASE_URL}/videos/${videoId}`);
        if (!active) return;
        setVideo(response.data);
        setLikeCount(response.data.likeCount ?? 0);
      } catch {
        if (active) setError('Video not found or unavailable.');
      } finally {
        if (active) setLoading(false);
      }
    };

    const fetchLikeState = async () => {
      try {
        const response = await axios.get<VideoLikeState>(`${getEnv().API_BASE_URL}/videos/${videoId}/like`, {
          withCredentials: true,
        });
        if (active) {
          setLiked(response.data.likedByCurrentUser);
          setLikeCount(response.data.likeCount);
        }
      } catch {
        if (active) setLikeError('Could not load the video like status.');
      } finally {
        if (active) setLikeLoading(false);
      }
    };

    // Només el propietari veu el menú de tres punts: es comprova amb la llista dels seus vídeos
    const fetchOwnership = async () => {
      if (!userId) return;
      try {
        const response = await axios.get<Video[]>(`${getEnv().API_BASE_URL}/users/me/videos`, {
          withCredentials: true,
        });
        if (active) setIsOwner(response.data.some((ownVideo) => String(ownVideo.id) === videoId));
      } catch {
        if (active) setIsOwner(false);
      }
    };

    fetchVideo();
    fetchLikeState();
    fetchOwnership();
    return () => {
      active = false;
    };
  }, [videoId, userId]);

  const channelId = video?.channelId;

  // Foto i subscriptors del canal; si falla, es mostra igualment el nom amb l'avatar per defecte
  useEffect(() => {
    setChannel(null);
    if (!channelId) return;
    let active = true;
    axios
      .get<PublicUser>(`${getEnv().API_BASE_URL}/users/${channelId}`)
      .then((response) => {
        if (active) setChannel(response.data);
      })
      .catch(() => {
        // Sense dades del canal no cal mostrar cap error
      });
    return () => {
      active = false;
    };
  }, [channelId]);

  // Autoplay en obrir el vídeo: primer amb so; si el navegador ho bloqueja, en silenci.
  useEffect(() => {
    const player = videoRef.current;
    if (!player || loading || error) return;

    const tryPlay = () => {
      try {
        return Promise.resolve(player.play());
      } catch (playError) {
        return Promise.reject(playError);
      }
    };

    tryPlay().catch(() => {
      player.muted = true;
      tryPlay().catch(() => {
        // El navegador no permet l'autoplay: l'usuari pot fer play manualment.
      });
    });
  }, [video, loading, error]);

  const goHome = () => {
    window.history.pushState({}, '', '/');
    window.dispatchEvent(new PopStateEvent('popstate'));
  };

  const openVideo = (id: string | number) => {
    window.history.pushState({}, '', `/videos/${id}`);
    window.dispatchEvent(new PopStateEvent('popstate'));
  };

  // Primer vídeos de la mateixa categoria; si no n'hi ha prou, s'omple amb vídeos aleatoris
  const recommendations = getRecommendations(videos, videoId, video?.categories);

  const openAnalytics = () => {
    window.history.pushState({}, '', `/videos/${videoId}/analytics`);
    window.dispatchEvent(new PopStateEvent('popstate'));
  };

  const openDialog = (kind: 'edit' | 'delete') => {
    setVideoActionError('');
    setDialog(kind);
  };

  const closeDialog = useCallback(() => {
    setDialog(null);
    setVideoActionError('');
  }, []);

  const saveVideoDetails = async ({ thumbnail, ...details }: VideoDetailsChanges) => {
    setVideoActionBusy(true);
    setVideoActionError('');
    try {
      const response = await axios.patch<VideoDetails>(`${getEnv().API_BASE_URL}/videos/${videoId}/metadata`, details, {
        withCredentials: true,
      });
      setVideo((current) => (current ? { ...current, ...details, ...response.data } : current));
    } catch {
      setVideoActionError('The video details could not be saved. Please try again.');
      setVideoActionBusy(false);
      return;
    }

    if (thumbnail) {
      try {
        const thumbnailUrl = await updateVideoThumbnail(videoId, thumbnail, video?.thumbnail);
        setVideo((current) => (current ? { ...current, thumbnail: thumbnailUrl } : current));
      } catch {
        // Les dades ja s'han desat: deixem el diàleg obert per tornar a provar la miniatura
        setVideoActionError('The details were saved, but the thumbnail could not be updated. Please try again.');
        setVideoActionBusy(false);
        onVideosChanged?.();
        return;
      }
    }

    setDialog(null);
    setVideoActionBusy(false);
    onVideosChanged?.();
  };

  const deleteVideo = async () => {
    setVideoActionBusy(true);
    setVideoActionError('');
    try {
      await axios.patch(`${getEnv().API_BASE_URL}/videos/${videoId}`, null, { withCredentials: true });
      setDialog(null);
      onVideosChanged?.();
      goHome();
    } catch {
      setVideoActionError('The video could not be deleted. Please try again.');
    } finally {
      setVideoActionBusy(false);
    }
  };

  // Es registra una view la primera vegada que el vídeo comença a reproduir-se en aquesta visita
  const recordView = async () => {
    if (viewRecordedFor.current === videoId) return;
    viewRecordedFor.current = videoId;
    try {
      await axios.post(`${getEnv().API_BASE_URL}/videos/${videoId}/views`);
      setVideo((current) =>
        current && String(current.id) === videoId ? { ...current, viewsCount: (current.viewsCount ?? 0) + 1 } : current
      );
    } catch {
      // Si falla, no es mostra cap error: només es perd aquesta view
    }
  };

  const toggleLike = async () => {
    if (!user) {
      onLoginClick?.();
      return;
    }
    if (likeLoading || likeUpdating) return;

    setLikeUpdating(true);
    setLikeError('');
    try {
      const likeUrl = `${getEnv().API_BASE_URL}/videos/${videoId}/like`;
      const response = liked
        ? await axios.delete<VideoLikeState>(likeUrl, { withCredentials: true })
        : await axios.put<VideoLikeState>(likeUrl, null, { withCredentials: true });
      setLiked(response.data.likedByCurrentUser);
      setLikeCount(response.data.likeCount);
    } catch {
      setLikeError('Could not update the video like.');
    } finally {
      setLikeUpdating(false);
    }
  };

  return (
    <>
      <Navbar
        user={user}
        onLoginClick={onLoginClick}
        darkMode={darkMode}
        onToggleTheme={onToggleTheme}
        onSearch={onSearch}
        onProfileClick={onProfileClick}
      />
      <main className="video-page">
        <button type="button" className="video-page-back" onClick={goHome}>
          {/* Fletxa cap a l'esquerra, només decorativa */}
          <svg
            className="video-page-back-icon"
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            focusable="false"
            data-testid="back-arrow-icon"
          >
            <line x1="19" y1="12" x2="5" y2="12" />
            <polyline points="12 19 5 12 12 5" />
          </svg>
          Back to videos
        </button>

        {loading && <p role="status">Loading video...</p>}
        {error && <p role="alert">{error}</p>}

        {video && !loading && !error && (
          <div className="video-watch-layout">
            <article className="video-main-column">
              <video
                ref={videoRef}
                className="video-player"
                controls
                autoPlay
                playsInline
                poster={video.thumbnail ? resolveMediaUrl(video.thumbnail) : undefined}
                src={resolveMediaUrl(video.videoUrl)}
                onPlay={recordView}
              >
                Your browser does not support video playback.
              </video>
              <div className="video-title-row">
                <h1>{video.title}</h1>
                <div className="video-engagement" aria-label="Video engagement">
                  <span>{formatCount(video.viewsCount ?? 0)} views</span>
                  <button
                    type="button"
                    className={`like-button${liked ? ' like-button--active' : ''}`}
                    onClick={toggleLike}
                    disabled={likeLoading || likeUpdating}
                    aria-label={liked ? 'Unlike video' : 'Like video'}
                    aria-pressed={liked}
                  >
                    <svg className="like-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                      <path d="M12 21S2.5 15.65 2.5 9.5C2.5 6.5 4.5 4 7 4c2.2 0 3.8 1.2 5 3 1.2-1.8 2.8-3 5-3 2.5 0 4.5 2.5 4.5 5.5C21.5 15.65 12 21 12 21Z" />
                    </svg>
                    <span>{formatCount(likeCount)}</span>
                  </button>
                </div>
              </div>
              {likeError && (
                <p className="video-like-error" role="alert">
                  {likeError}
                </p>
              )}
              <div className="video-owner-row">
                {video.channelName ? (
                  video.channelId ? (
                    <button
                      type="button"
                      className="video-page-channel-link"
                      onClick={() => navigateTo(channelPath(video.channelId!))}
                      aria-label={`Go to ${video.channelName} channel`}
                    >
                      <ChannelAvatar channelName={video.channelName} pictureUrl={channel?.pictureUrl} />
                      <span className="video-page-channel-text">
                        <span className="video-page-channel-name">{video.channelName}</span>
                        {channel && (
                          <span className="video-page-channel-subscribers">
                            {channel.subscribers === 1
                              ? '1 subscriber'
                              : `${formatCount(channel.subscribers ?? 0)} subscribers`}
                          </span>
                        )}
                      </span>
                    </button>
                  ) : (
                    <p className="video-page-channel">{video.channelName}</p>
                  )
                ) : (
                  <span />
                )}
                {video.channelId && (
                  <SubscribeButton
                    channelId={video.channelId}
                    user={user}
                    onLoginClick={onLoginClick}
                    onSubscribersChange={(subscribers) =>
                      setChannel((current) => (current?.id === video.channelId ? { ...current, subscribers } : current))
                    }
                  />
                )}
                {isOwner && (
                  <VideoActionsMenu
                    videoTitle={video.title}
                    onEdit={() => openDialog('edit')}
                    onViewAnalytics={openAnalytics}
                    onDelete={() => openDialog('delete')}
                  />
                )}
              </div>
              <details className="video-description">
                <summary>
                  <span>Description</span>
                  <span className="video-description-preview">{video.description || 'No description available.'}</span>
                </summary>
                <p>{video.description || 'No description available.'}</p>
              </details>
              <CommentSection videoId={videoId} user={user} onLoginClick={onLoginClick} />
            </article>

            <aside className="video-recommendations" aria-label="Recommended videos">
              <h2>More videos</h2>
              <div className="video-recommendation-list">
                {recommendations.map((recommendedVideo) => (
                  <VideoCard
                    key={recommendedVideo.id}
                    video={recommendedVideo}
                    onClick={(selected) => openVideo(selected.id)}
                  />
                ))}
              </div>
            </aside>
          </div>
        )}
      </main>
      {video && dialog === 'edit' && (
        <EditVideoDialog
          video={video}
          saving={videoActionBusy}
          error={videoActionError}
          onSave={saveVideoDetails}
          onCancel={closeDialog}
        />
      )}
      {video && dialog === 'delete' && (
        <DeleteVideoDialog
          video={video}
          deleting={videoActionBusy}
          error={videoActionError}
          onConfirm={deleteVideo}
          onCancel={closeDialog}
        />
      )}
    </>
  );
}
