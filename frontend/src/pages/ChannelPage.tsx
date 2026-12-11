import { useEffect, useState } from 'react';
import axios from 'axios';
import Navbar from '../components/Navbar';
import VideoGrid from '../components/VideoGrid';
import ChannelAvatar from '../components/ChannelAvatar';
import SubscribeButton from '../components/SubscribeButton';
import { formatViews } from '../components/VideoCard';
import { getEnv } from '../utils/Env';
import { PublicUser, User } from '../types/user';
import { Video } from '../types/video';
import './ChannelPage.css';

interface ChannelPageProps {
  channelId: string;
  user?: User | null;
  onLoginClick?: () => void;
  darkMode?: boolean;
  onToggleTheme?: () => void;
  onSearch?: (query: string) => void;
  onProfileClick?: () => void;
  onVideoClick?: (video: Video) => void;
}

const pluralize = (count: number, singular: string) =>
  `${count === 1 ? '1' : formatViews(count)} ${singular}${count === 1 ? '' : 's'}`;

export default function ChannelPage({
  channelId,
  user,
  onLoginClick,
  darkMode,
  onToggleTheme,
  onSearch,
  onProfileClick,
  onVideoClick,
}: ChannelPageProps) {
  const [channel, setChannel] = useState<PublicUser | null>(null);
  const [videos, setVideos] = useState<Video[] | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setChannel(null);
    setVideos(null);
    setError('');

    const fetchChannel = async () => {
      try {
        // Les dades del canal i els seus vídeos es demanen en paral·lel
        const [channelResponse, videosResponse] = await Promise.all([
          axios.get<PublicUser>(`${getEnv().API_BASE_URL}/users/${channelId}`),
          axios.get<Video[]>(`${getEnv().API_BASE_URL}/users/${channelId}/videos`),
        ]);
        if (!active) return;
        setChannel(channelResponse.data);
        setVideos(videosResponse.data);
      } catch {
        if (active) setError('This channel does not exist or is unavailable.');
      }
    };

    fetchChannel();
    return () => {
      active = false;
    };
  }, [channelId]);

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
      <main className="channel-page">
        {error ? (
          <p className="channel-page-message" role="alert">
            {error}
          </p>
        ) : (
          <>
            <div className="channel-page-top">
              {channel ? (
                <section className="channel-header" aria-labelledby="channel-name">
                  <ChannelAvatar channelName={channel.channelName} pictureUrl={channel.pictureUrl} size="large" />
                  <div className="channel-info">
                    <h1 id="channel-name">{channel.channelName}</h1>
                    <p className="channel-meta">
                      {pluralize(channel.subscribers ?? 0, 'subscriber')}
                      {videos && (
                        <>
                          <span aria-hidden="true"> · </span>
                          {pluralize(videos.length, 'video')}
                        </>
                      )}
                    </p>
                  </div>
                  <SubscribeButton
                    channelId={channelId}
                    user={user}
                    onLoginClick={onLoginClick}
                    onSubscribersChange={(subscribers) =>
                      setChannel((current) => (current?.id === channelId ? { ...current, subscribers } : current))
                    }
                  />
                </section>
              ) : (
                <div className="channel-header channel-header--loading" role="status" aria-label="Loading channel">
                  <span className="channel-header-placeholder-avatar" />
                  <span className="channel-header-placeholder-name" />
                </div>
              )}
              <nav className="channel-tabs" aria-label="Channel sections">
                <span className="channel-tab channel-tab--active" aria-current="page">
                  Videos
                </span>
              </nav>
            </div>
            {videos && videos.length === 0 ? (
              <p className="channel-page-message">This channel hasn’t uploaded any videos yet.</p>
            ) : (
              <VideoGrid
                videos={videos ?? undefined}
                placeholderCount={6}
                onVideoClick={onVideoClick}
                hideChannel
                showUploadDate
              />
            )}
          </>
        )}
      </main>
    </>
  );
}
