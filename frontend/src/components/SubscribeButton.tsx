import { useEffect, useRef, useState } from 'react';
import axios from 'axios';
import { User } from '../types/user';
import { getEnv } from '../utils/Env';
import './SubscribeButton.css';

interface SubscriptionState {
  subscribers: number;
  subscribedByCurrentUser: boolean;
}

interface SubscribeButtonProps {
  channelId: string;
  user?: User | null;
  onLoginClick?: () => void;
  onSubscribersChange?: (subscribers: number) => void;
}

export default function SubscribeButton(props: SubscribeButtonProps) {
  if (props.user?.id === props.channelId) return null;
  // Changing account or channel discards pending requests and the previous subscription state.
  return <SubscriptionControl key={`${props.channelId}:${props.user?.id ?? 'guest'}`} {...props} />;
}

function SubscriptionControl({ channelId, user, onLoginClick, onSubscribersChange }: SubscribeButtonProps) {
  const [subscribed, setSubscribed] = useState(false);
  const [loading, setLoading] = useState(Boolean(user));
  const [updating, setUpdating] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const alive = useRef(true);
  const busy = useRef(false);
  const onCount = useRef(onSubscribersChange);
  onCount.current = onSubscribersChange;
  const url = `${getEnv().API_BASE_URL}/users/${channelId}/subscription`;
  const userId = user?.id;

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  useEffect(() => {
    if (!userId) return;
    let active = true;
    setLoading(true);
    setError('');
    setLoadError(false);
    axios
      .get<SubscriptionState>(url, { withCredentials: true })
      .then(({ data }) => {
        if (!active) return;
        setSubscribed(data.subscribedByCurrentUser);
        onCount.current?.(data.subscribers);
      })
      .catch(() => {
        if (!active) return;
        setError('Could not load subscription status.');
        setLoadError(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [url, userId, attempt]);

  const toggle = async () => {
    if (!user) {
      onLoginClick?.();
      return;
    }
    if (busy.current || loading || loadError) return;
    busy.current = true;
    setUpdating(true);
    setError('');
    try {
      const { data } = subscribed
        ? await axios.delete<SubscriptionState>(url, { withCredentials: true })
        : await axios.put<SubscriptionState>(url, null, { withCredentials: true });
      if (!alive.current) return;
      setSubscribed(data.subscribedByCurrentUser);
      onCount.current?.(data.subscribers);
    } catch (requestError) {
      if (!alive.current) return;
      setError('Could not update subscription. Please try again.');
      if (axios.isAxiosError(requestError) && requestError.response?.status === 401) onLoginClick?.();
    } finally {
      busy.current = false;
      if (alive.current) setUpdating(false);
    }
  };

  return (
    <div className="subscription-control">
      <button
        type="button"
        className={`subscribe-button${subscribed ? ' subscribe-button--active' : ''}`}
        aria-pressed={subscribed}
        aria-busy={loading || updating}
        disabled={loading || updating || loadError}
        onClick={toggle}
      >
        {loading ? 'Loading subscription…' : updating ? 'Saving…' : subscribed ? 'Subscribed' : 'Subscribe'}
      </button>
      {error && (
        <p className="subscription-error" role="alert">
          {error}
        </p>
      )}
      {loadError && (
        <button type="button" className="subscription-retry" onClick={() => setAttempt((value) => value + 1)}>
          Retry
        </button>
      )}
    </div>
  );
}
