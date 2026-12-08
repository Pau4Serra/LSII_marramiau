import { FormEvent, useCallback, useEffect, useState } from 'react';
import axios from 'axios';
import Navbar from '../components/Navbar';
import VideoGrid from '../components/VideoGrid';
import VideoActionsMenu from '../components/VideoActionsMenu';
import { DeleteVideoDialog, EditVideoDialog, VideoDetailsChanges } from '../components/VideoManageDialogs';
import { updateVideoThumbnail } from '../utils/videoThumbnail';
import { User } from '../types/user';
import { Video } from '../types/video';
import { getEnv } from '../utils/Env';
import { saveProfile } from '../utils/profileStorage';
import './ProfilePage.css';

interface ProfilePageProps {
  user: User | null;
  onProfileUpdate: (user: User) => void;
  onLoginClick: () => void;
  darkMode: boolean;
  onToggleTheme: () => void;
  onSearch: (query: string) => void;
  onProfileClick: () => void;
  onLogout: () => void;
  onVideoClick: (video: Video) => void;
  onUploadClick: () => void;
  // Obre la pàgina d'analítiques d'un vídeo propi
  onViewAnalytics?: (video: Video) => void;
  // Avisa l'App quan un vídeo propi s'edita o s'elimina, per refrescar la portada
  onVideosChanged?: () => void;
}

export default function ProfilePage({
  user,
  onProfileUpdate,
  onLoginClick,
  darkMode,
  onToggleTheme,
  onSearch,
  onProfileClick,
  onLogout,
  onVideoClick,
  onUploadClick,
  onViewAnalytics,
  onVideosChanged,
}: ProfilePageProps) {
  const [name, setName] = useState(user?.name ?? '');
  const [lastname, setLastname] = useState(user?.lastname ?? '');
  const [channelName, setChannelName] = useState(user?.channelName ?? '');
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [saved, setSaved] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState('');
  const [likedVideos, setLikedVideos] = useState<Video[]>([]);
  const [likedVideosLoading, setLikedVideosLoading] = useState(true);
  const [likedVideosError, setLikedVideosError] = useState('');
  const [ownVideos, setOwnVideos] = useState<Video[]>([]);
  const [ownVideosLoading, setOwnVideosLoading] = useState(true);
  const [ownVideosError, setOwnVideosError] = useState('');
  const [editingVideo, setEditingVideo] = useState<Video | null>(null);
  const [deletingVideo, setDeletingVideo] = useState<Video | null>(null);
  const [videoActionBusy, setVideoActionBusy] = useState(false);
  const [videoActionError, setVideoActionError] = useState('');

  useEffect(() => {
    setName(user?.name ?? '');
    setLastname(user?.lastname ?? '');
    setChannelName(user?.channelName ?? '');
  }, [user]);

  useEffect(() => {
    if (!user) {
      setLikedVideos([]);
      setLikedVideosLoading(false);
      return;
    }

    let active = true;
    const fetchLikedVideos = async () => {
      setLikedVideosLoading(true);
      setLikedVideosError('');
      try {
        const response = await axios.get<Video[]>(`${getEnv().API_BASE_URL}/users/me/liked-videos`, {
          withCredentials: true,
        });
        if (active) setLikedVideos(response.data);
      } catch {
        if (active) setLikedVideosError('Your liked videos could not be loaded. Please try again.');
      } finally {
        if (active) setLikedVideosLoading(false);
      }
    };

    fetchLikedVideos();
    return () => {
      active = false;
    };
  }, [user]);

  useEffect(() => {
    if (!user) {
      setOwnVideos([]);
      setOwnVideosLoading(false);
      return;
    }

    let active = true;
    // Vídeos pujats per l'usuari autenticat (inclou els que acaba de pujar)
    const fetchOwnVideos = async () => {
      setOwnVideosLoading(true);
      setOwnVideosError('');
      try {
        const response = await axios.get<Video[]>(`${getEnv().API_BASE_URL}/users/me/videos`, {
          withCredentials: true,
        });
        if (active) setOwnVideos(response.data);
      } catch {
        if (active) setOwnVideosError('Your videos could not be loaded. Please try again.');
      } finally {
        if (active) setOwnVideosLoading(false);
      }
    };

    fetchOwnVideos();
    return () => {
      active = false;
    };
  }, [user]);

  const openEditDialog = (video: Video) => {
    setVideoActionError('');
    setEditingVideo(video);
  };

  const openDeleteDialog = (video: Video) => {
    setVideoActionError('');
    setDeletingVideo(video);
  };

  const closeVideoDialogs = useCallback(() => {
    setEditingVideo(null);
    setDeletingVideo(null);
    setVideoActionError('');
  }, []);

  const handleVideoSave = async ({ thumbnail, ...details }: VideoDetailsChanges) => {
    if (!editingVideo) return;
    setVideoActionBusy(true);
    setVideoActionError('');
    const replaceVideo = (updated: Video) =>
      setOwnVideos((videos) => videos.map((video) => (video.id === updated.id ? updated : video)));
    let updated: Video;
    try {
      const response = await axios.patch<Video>(
        `${getEnv().API_BASE_URL}/videos/${editingVideo.id}/metadata`,
        details,
        { withCredentials: true }
      );
      updated = { ...editingVideo, ...details, ...response.data };
    } catch {
      setVideoActionError('The video details could not be saved. Please try again.');
      setVideoActionBusy(false);
      return;
    }

    if (thumbnail) {
      try {
        updated = { ...updated, thumbnail: await updateVideoThumbnail(updated.id, thumbnail, updated.thumbnail) };
      } catch {
        // Les dades ja s'han desat: les mostrem i deixem el diàleg obert per tornar a provar la miniatura
        replaceVideo(updated);
        setEditingVideo(updated);
        setVideoActionError('The details were saved, but the thumbnail could not be updated. Please try again.');
        setVideoActionBusy(false);
        onVideosChanged?.();
        return;
      }
    }

    replaceVideo(updated);
    setEditingVideo(null);
    setVideoActionBusy(false);
    onVideosChanged?.();
  };

  const handleVideoDelete = async () => {
    if (!deletingVideo) return;
    setVideoActionBusy(true);
    setVideoActionError('');
    try {
      // El backend fa l'esborrat amb PATCH /videos/{id} (marca el vídeo com a eliminat)
      await axios.patch(`${getEnv().API_BASE_URL}/videos/${deletingVideo.id}`, null, { withCredentials: true });
      setOwnVideos((videos) => videos.filter((video) => video.id !== deletingVideo.id));
      setLikedVideos((videos) => videos.filter((video) => video.id !== deletingVideo.id));
      setDeletingVideo(null);
      onVideosChanged?.();
    } catch {
      setVideoActionError('The video could not be deleted. Please try again.');
    } finally {
      setVideoActionBusy(false);
    }
  };

  const handleProfileSave = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!user) return;

    setSaving(true);
    setSaveError('');
    setSaved(false);
    try {
      const response = await axios.patch<User>(
        `${getEnv().API_BASE_URL}/users/${user.id}`,
        {
          name: name.trim(),
          lastname: lastname.trim(),
          channelName: channelName.trim(),
        },
        { withCredentials: true }
      );
      saveProfile(user.id, {
        name: response.data.name ?? '',
        lastname: response.data.lastname ?? '',
        channelName: response.data.channelName,
      });
      onProfileUpdate(response.data);
      setName(response.data.name ?? '');
      setLastname(response.data.lastname ?? '');
      setChannelName(response.data.channelName);
      setSaved(true);
    } catch {
      setSaveError('Your profile could not be saved. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const handleLogout = async () => {
    setLoggingOut(true);
    setLogoutError('');
    try {
      // El backend invalida la sessió i esborra la cookie JSESSIONID (respon 204)
      await axios.post(`${getEnv().API_BASE_URL}/auth/logout`, null, { withCredentials: true });
      onLogout();
    } catch {
      setLogoutError('You could not be logged out. Please try again.');
      setLoggingOut(false);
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
      <main className="profile-page">
        {!user ? (
          <p role="status">Log in to view your profile.</p>
        ) : (
          <>
            <section className="profile-details" aria-labelledby="profile-heading">
              <h1 id="profile-heading">Profile</h1>
              <form className="profile-form" onSubmit={handleProfileSave}>
                <label htmlFor="profile-name">Name</label>
                <input
                  id="profile-name"
                  name="name"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  maxLength={255}
                />
                <label htmlFor="profile-lastname">Surname</label>
                <input
                  id="profile-lastname"
                  name="lastname"
                  value={lastname}
                  onChange={(event) => setLastname(event.target.value)}
                  maxLength={255}
                />
                <label htmlFor="profile-channel-name">Channel name</label>
                <input
                  id="profile-channel-name"
                  name="channelName"
                  value={channelName}
                  onChange={(event) => setChannelName(event.target.value)}
                  maxLength={255}
                  pattern=".*\S.*"
                  required
                />
                <p>{user.subscribers ?? 0} subscribers</p>
                <button type="submit" className="profile-primary-button" disabled={saving}>
                  {saving ? 'Saving...' : 'Save changes'}
                </button>
                {saved && (
                  <p className="profile-save-message" role="status">
                    Profile saved.
                  </p>
                )}
                {saveError && (
                  <p className="profile-error-message" role="alert">
                    {saveError}
                  </p>
                )}
              </form>
            </section>

            <hr className="profile-divider" />

            <section className="profile-videos" aria-labelledby="profile-videos-heading">
              <div className="profile-videos-header">
                <h2 id="profile-videos-heading">Your videos</h2>
                <button type="button" className="profile-primary-button" onClick={onUploadClick}>
                  Upload video
                </button>
              </div>
              {ownVideosLoading ? (
                <p role="status">Loading your videos, this may take a while...</p>
              ) : ownVideosError ? (
                <p role="alert">{ownVideosError}</p>
              ) : ownVideos.length ? (
                <VideoGrid
                  videos={ownVideos}
                  onVideoClick={onVideoClick}
                  renderActions={(video) => (
                    <VideoActionsMenu
                      videoTitle={video.title}
                      onEdit={() => openEditDialog(video)}
                      onViewAnalytics={onViewAnalytics ? () => onViewAnalytics(video) : undefined}
                      onDelete={() => openDeleteDialog(video)}
                    />
                  )}
                />
              ) : (
                <p className="profile-empty-state">You haven’t uploaded any videos yet.</p>
              )}
            </section>

            <hr className="profile-divider" />

            <section className="profile-videos profile-liked-videos" aria-labelledby="liked-videos-heading">
              <h2 id="liked-videos-heading">Liked videos</h2>
              {likedVideosLoading ? (
                <p role="status">Loading liked videos...</p>
              ) : likedVideosError ? (
                <p role="alert">{likedVideosError}</p>
              ) : likedVideos.length ? (
                <div
                  className="profile-liked-videos-scroll"
                  role="region"
                  aria-label="Liked videos carousel"
                  tabIndex={0}
                >
                  <VideoGrid videos={likedVideos} onVideoClick={onVideoClick} />
                </div>
              ) : (
                <p className="profile-empty-state">You haven’t liked any videos yet.</p>
              )}
            </section>

            <button type="button" className="profile-logout-button" onClick={handleLogout} disabled={loggingOut}>
              {loggingOut ? 'Logging out...' : 'Log out'}
            </button>
            {logoutError && (
              <p className="profile-error-message" role="alert">
                {logoutError}
              </p>
            )}
          </>
        )}
      </main>
      {editingVideo && (
        <EditVideoDialog
          key={editingVideo.id}
          video={editingVideo}
          saving={videoActionBusy}
          error={videoActionError}
          onSave={handleVideoSave}
          onCancel={closeVideoDialogs}
        />
      )}
      {deletingVideo && (
        <DeleteVideoDialog
          video={deletingVideo}
          deleting={videoActionBusy}
          error={videoActionError}
          onConfirm={handleVideoDelete}
          onCancel={closeVideoDialogs}
        />
      )}
    </>
  );
}
