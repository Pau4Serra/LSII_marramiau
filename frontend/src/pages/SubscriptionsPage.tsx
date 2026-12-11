import { ComponentProps, useEffect, useState } from 'react';
import axios from 'axios';
import Navbar from '../components/Navbar';
import ChannelAvatar from '../components/ChannelAvatar';
import { formatViews } from '../components/VideoCard';
import { PublicUser } from '../types/user';
import { getEnv } from '../utils/Env';
import { channelPath, navigateTo } from '../utils/navigation';
import './SubscriptionsPage.css';

interface SubscriptionsPageData {
  channels: PublicUser[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

type Props = ComponentProps<typeof Navbar>;

export default function SubscriptionsPage(props: Props) {
  return <SubscriptionsContent key={props.user?.id ?? 'guest'} {...props} />;
}

function SubscriptionsContent(props: Props) {
  const [page, setPage] = useState(0);
  const [attempt, setAttempt] = useState(0);
  const [data, setData] = useState<SubscriptionsPageData | null>(null);
  const [error, setError] = useState('');
  const userId = props.user?.id;

  useEffect(() => {
    if (!userId) return;
    let active = true;
    setData(null);
    setError('');
    axios
      .get<SubscriptionsPageData>(`${getEnv().API_BASE_URL}/users/me/subscriptions`, {
        params: { page, size: 20 },
        withCredentials: true,
      })
      .then(({ data: result }) => {
        if (active) setData(result);
      })
      .catch(() => {
        if (active) setError('Could not load your subscriptions. Please try again.');
      });
    return () => {
      active = false;
    };
  }, [userId, page, attempt]);

  return (
    <>
      <Navbar {...props} />
      <main className="subscriptions-page">
        <h1>Subscriptions</h1>
        {!props.user ? (
          <div>
            <p>Log in to see the channels you follow.</p>
            <button type="button" onClick={props.onLoginClick}>
              Log in
            </button>
          </div>
        ) : error ? (
          <div>
            <p role="alert">{error}</p>
            <button type="button" onClick={() => setAttempt((value) => value + 1)}>
              Retry
            </button>
          </div>
        ) : !data ? (
          <p role="status">Loading subscriptions…</p>
        ) : data.totalElements === 0 ? (
          <p>You haven’t subscribed to any channels yet. Open a channel or video and select Subscribe.</p>
        ) : (
          <>
            <p>
              {data.totalElements} {data.totalElements === 1 ? 'channel' : 'channels'} followed
            </p>
            <ul className="subscriptions-list">
              {data.channels.map((channel) => (
                <li key={channel.id}>
                  <a
                    href={channelPath(channel.id)}
                    onClick={(event) => {
                      if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey)
                        return;
                      event.preventDefault();
                      navigateTo(channelPath(channel.id));
                    }}
                  >
                    <ChannelAvatar channelName={channel.channelName} pictureUrl={channel.pictureUrl} />
                    <span>
                      <strong>{channel.channelName}</strong>
                      <span className="subscription-channel-count">
                        {formatViews(channel.subscribers)} {channel.subscribers === 1 ? 'subscriber' : 'subscribers'}
                      </span>
                    </span>
                  </a>
                </li>
              ))}
            </ul>
            <nav className="subscriptions-pagination" aria-label="Subscription pages">
              <button type="button" disabled={page === 0} onClick={() => setPage((value) => value - 1)}>
                Previous
              </button>
              <span>
                Page {data.page + 1} of {data.totalPages}
              </span>
              <button
                type="button"
                disabled={page + 1 >= data.totalPages}
                onClick={() => setPage((value) => value + 1)}
              >
                Next
              </button>
            </nav>
          </>
        )}
      </main>
    </>
  );
}
