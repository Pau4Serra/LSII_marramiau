import { useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import Navbar from '../components/Navbar';
import AnalyticsChart from '../components/AnalyticsChart';
import { formatChartDate } from '../utils/chartDate';
import {
  ChartPoint,
  VideoAnalyticsSummary,
  VideoLikesResponse,
  VideoStatus,
  VideoViewsResponse,
} from '../types/analytics';
import { Comment } from '../types/comment';
import { User } from '../types/user';
import { getEnv } from '../utils/Env';
import './AnalyticsPage.css';

type Metric = 'views' | 'likes' | 'comments';

interface AnalyticsPageProps {
  videoId: string;
  user: User | null;
  onLoginClick?: () => void;
  darkMode?: boolean;
  onToggleTheme?: () => void;
  onSearch?: (query: string) => void;
  onProfileClick?: () => void;
  onVideoClick?: (video: { id: string }) => void;
}

const RANGES = [7, 28, 90];

const METRICS: { key: Metric; label: string; unit: string }[] = [
  { key: 'views', label: 'Views', unit: 'view' },
  { key: 'likes', label: 'Likes', unit: 'like' },
  { key: 'comments', label: 'Comments', unit: 'comment' },
];

const STATUS_LABELS: Record<VideoStatus, string> = {
  PENDING: 'Pending',
  ACTIVE: 'Active',
  REMOVED: 'Removed',
};

// Data local en format ISO (AAAA-MM-DD), sense passar per UTC
const toIsoDate = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

const addDays = (date: Date, days: number) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);

// Interval de dies: "from" inclòs i "to" exclòs, com espera el backend
const buildRange = (days: number) => {
  const to = addDays(new Date(), 1);
  const from = addDays(to, -days);
  const dates = Array.from({ length: days }, (_, index) => toIsoDate(addDays(from, index)));
  return { from: toIsoDate(from), to: toIsoDate(to), dates };
};

const browserTimezone = () => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
};

// Compta comentaris i respostes per dia a partir de la seva data de creació
const countCommentsByDay = (comments: Comment[], dates: string[]): ChartPoint[] => {
  const counts = new Map(dates.map((date) => [date, 0]));
  const visit = (list: Comment[]) =>
    list.forEach((comment) => {
      const day = toIsoDate(new Date(comment.createdAt));
      if (counts.has(day)) counts.set(day, (counts.get(day) ?? 0) + 1);
      visit(comment.replies ?? []);
    });
  visit(comments);
  return dates.map((date) => ({ date, value: counts.get(date) ?? 0 }));
};

const resolveMediaUrl = (url: string) =>
  url.startsWith('http') ? url : `${getEnv().MEDIA_BASE_URL}${url.replace(/^\/media/, '')}`;

const formatNumber = (value: number) => value.toLocaleString('en-US');

const formatDate = (value?: string) =>
  value ? new Date(value).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' }) : 'Unknown';

export default function AnalyticsPage({
  videoId,
  user,
  onLoginClick,
  darkMode,
  onToggleTheme,
  onSearch,
  onProfileClick,
  onVideoClick,
}: AnalyticsPageProps) {
  const [metric, setMetric] = useState<Metric>('views');
  const [rangeDays, setRangeDays] = useState(28);
  const [summary, setSummary] = useState<VideoAnalyticsSummary | null>(null);
  const [summaryLoading, setSummaryLoading] = useState(true);
  const [summaryError, setSummaryError] = useState('');
  const [views, setViews] = useState<VideoViewsResponse | null>(null);
  const [viewsError, setViewsError] = useState('');
  const [likes, setLikes] = useState<VideoLikesResponse | null>(null);
  const [likesError, setLikesError] = useState('');
  const [comments, setComments] = useState<Comment[] | null>(null);
  const [commentsError, setCommentsError] = useState('');
  const [seriesLoading, setSeriesLoading] = useState(true);
  const range = useMemo(() => buildRange(rangeDays), [rangeDays]);

  useEffect(() => {
    if (!user) {
      setSummaryLoading(false);
      return;
    }

    let active = true;
    setSummaryLoading(true);
    setSummaryError('');
    // Totals i dades del vídeo: només hi apareixen els vídeos propis
    axios
      .get<VideoAnalyticsSummary[]>(`${getEnv().API_BASE_URL}/users/me/video-analytics`, { withCredentials: true })
      .then((response) => {
        if (!active) return;
        const found = response.data.find((video) => String(video.id) === videoId) ?? null;
        setSummary(found);
        if (!found) setSummaryError('This video is not one of your videos, so its analytics are not available.');
      })
      .catch(() => {
        if (active) setSummaryError('The video analytics could not be loaded. Please try again.');
      })
      .finally(() => {
        if (active) setSummaryLoading(false);
      });

    return () => {
      active = false;
    };
  }, [user, videoId]);

  useEffect(() => {
    if (!user) return;

    let active = true;
    setSeriesLoading(true);
    setViewsError('');
    setLikesError('');
    setCommentsError('');
    const seriesParams = { from: range.from, to: range.to, timezone: browserTimezone() };

    const fetchViews = axios
      .get<VideoViewsResponse>(`${getEnv().API_BASE_URL}/users/me/video-analytics/${videoId}/views`, {
        params: seriesParams,
        withCredentials: true,
      })
      .then((response) => {
        if (active) setViews(response.data);
      })
      .catch(() => {
        if (active) setViewsError('Daily views could not be loaded.');
      });

    const fetchLikes = axios
      .get<VideoLikesResponse>(`${getEnv().API_BASE_URL}/users/me/video-analytics/${videoId}/likes`, {
        params: seriesParams,
        withCredentials: true,
      })
      .then((response) => {
        if (active) setLikes(response.data);
      })
      .catch(() => {
        if (active) setLikesError('Daily likes could not be loaded.');
      });

    const fetchComments = axios
      .get<Comment[]>(`${getEnv().API_BASE_URL}/videos/${videoId}/comments`, { withCredentials: true })
      .then((response) => {
        if (active) setComments(response.data);
      })
      .catch(() => {
        if (active) setCommentsError('Daily comments could not be loaded.');
      });

    Promise.all([fetchViews, fetchLikes, fetchComments]).finally(() => {
      if (active) setSeriesLoading(false);
    });

    return () => {
      active = false;
    };
  }, [user, videoId, range]);

  const viewPoints = useMemo<ChartPoint[]>(
    () => (views ? views.points.map((point) => ({ date: point.date, value: point.views })) : []),
    [views]
  );
  const likePoints = useMemo<ChartPoint[]>(
    () => (likes ? likes.points.map((point) => ({ date: point.date, value: point.likes })) : []),
    [likes]
  );
  const commentPoints = useMemo(
    () => (comments ? countCommentsByDay(comments, range.dates) : []),
    [comments, range.dates]
  );
  const periodTotal = (points: ChartPoint[]) => points.reduce((sum, point) => sum + point.value, 0);

  const totals: Record<Metric, number> = {
    views: summary?.viewsCount ?? 0,
    likes: summary?.likeCount ?? 0,
    comments: summary?.commentCount ?? 0,
  };
  const periodTotals: Record<Metric, number | null> = {
    views: views ? periodTotal(viewPoints) : null,
    likes: likes ? periodTotal(likePoints) : null,
    comments: comments ? periodTotal(commentPoints) : null,
  };

  const selected = METRICS.find((item) => item.key === metric) ?? METRICS[0];
  // Abans de trackingStartedAt el backend no té visites diàries: els zeros d'aquells dies no són fiables
  const trackingStart = views?.trackingStartedAt ? toIsoDate(new Date(views.trackingStartedAt)) : null;
  const showTrackingNote = metric === 'views' && trackingStart !== null && trackingStart > range.from;

  const renderChart = () => {
    if (seriesLoading) return <p role="status">Loading chart...</p>;
    const errors: Record<Metric, string> = { views: viewsError, likes: likesError, comments: commentsError };
    const series: Record<Metric, ChartPoint[]> = { views: viewPoints, likes: likePoints, comments: commentPoints };
    const error = errors[metric];
    if (error) return <p role="alert">{error}</p>;
    return <AnalyticsChart points={series[metric]} unit={selected.unit} unitPlural={`${selected.unit}s`} />;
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
      <main className={`analytics-page analytics-page--${metric}`}>
        <button type="button" className="analytics-back" onClick={onProfileClick}>
          {/* Fletxa cap a l'esquerra, només decorativa */}
          <svg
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
          >
            <line x1="19" y1="12" x2="5" y2="12" />
            <polyline points="12 19 5 12 12 5" />
          </svg>
          Back to profile
        </button>

        {!user ? (
          <p role="status">Log in to view your video analytics.</p>
        ) : summaryLoading ? (
          <p role="status">Loading analytics...</p>
        ) : summaryError || !summary ? (
          <p role="alert">{summaryError}</p>
        ) : (
          <>
            <div className="analytics-header">
              <div>
                <h1>Video analytics</h1>
                <p className="analytics-subtitle">{summary.title}</p>
              </div>
              <label className="analytics-range">
                <span>Period</span>
                <select value={rangeDays} onChange={(event) => setRangeDays(Number(event.target.value))}>
                  {RANGES.map((days) => (
                    <option key={days} value={days}>
                      Last {days} days
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="analytics-tabs" role="tablist" aria-label="Metric">
              {METRICS.map((item) => {
                const period = periodTotals[item.key];
                return (
                  <button
                    key={item.key}
                    type="button"
                    role="tab"
                    id={`analytics-tab-${item.key}`}
                    aria-selected={metric === item.key}
                    aria-controls="analytics-panel"
                    className={`analytics-tab analytics-tab--${item.key}${
                      metric === item.key ? ' analytics-tab--selected' : ''
                    }`}
                    onClick={() => setMetric(item.key)}
                  >
                    <span className="analytics-tab-label">
                      <span className="analytics-tab-dot" aria-hidden="true" />
                      {item.label}
                    </span>
                    <span className="analytics-tab-total">{formatNumber(totals[item.key])}</span>
                    <span className="analytics-tab-period">
                      {period === null ? 'Total since upload' : `${formatNumber(period)} in the last ${rangeDays} days`}
                    </span>
                  </button>
                );
              })}
            </div>

            <section
              id="analytics-panel"
              role="tabpanel"
              aria-labelledby={`analytics-tab-${metric}`}
              className="analytics-chart-panel"
            >
              <h2>{selected.label} per day</h2>
              {renderChart()}
              {metric === 'likes' && !seriesLoading && !likesError && (
                <p className="analytics-note">
                  Only likes with a recorded date are shown per day, so older likes may only count in the total.
                </p>
              )}
              {showTrackingNote && (
                <p className="analytics-note">
                  Daily views are recorded since {formatChartDate(trackingStart)}. Earlier days may show 0 even if the
                  video had views.
                </p>
              )}
            </section>

            <hr className="analytics-divider" />

            <section className="analytics-overview" aria-labelledby="analytics-overview-heading">
              <h2 id="analytics-overview-heading">Video overview</h2>
              <div className="analytics-overview-body">
                <div className="analytics-thumbnail">
                  {summary.thumbnail && <img src={resolveMediaUrl(summary.thumbnail)} alt={summary.title} />}
                </div>
                <div className="analytics-overview-details">
                  <dl>
                    <dt>Title</dt>
                    <dd>{summary.title}</dd>
                    <dt>Upload date</dt>
                    <dd>{formatDate(summary.uploadDate)}</dd>
                    <dt>Status</dt>
                    <dd>
                      <span className={`analytics-status analytics-status--${summary.status.toLowerCase()}`}>
                        {STATUS_LABELS[summary.status] ?? summary.status}
                      </span>
                    </dd>
                  </dl>
                  {summary.status === 'ACTIVE' && onVideoClick && (
                    <button
                      type="button"
                      className="analytics-open-video"
                      onClick={() => onVideoClick({ id: String(summary.id) })}
                    >
                      Open video
                    </button>
                  )}
                </div>
              </div>
            </section>
          </>
        )}
      </main>
    </>
  );
}
