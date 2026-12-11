import axios from 'axios';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import AnalyticsPage from '../AnalyticsPage';
import { User } from '../../types/user';

jest.mock('axios');

const user: User = {
  id: 'user-1',
  name: 'Taylor',
  channelName: 'Taylor Channel',
  subscribers: 0,
  email: 'taylor@example.com',
};

const summary = {
  id: 'video-1',
  title: 'My trip',
  thumbnail: '/media/video-1.webp',
  uploadDate: '2026-11-06T10:00:00Z',
  status: 'ACTIVE',
  viewsCount: 120,
  likeCount: 9,
  commentCount: 3,
};

const today = new Date();
const isoDay = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

// Dos comentaris d'avui (un d'ells resposta) i un de fa molt temps, fora de l'interval
const comments = [
  {
    id: 'c1',
    author: { userId: 'u2', name: 'Alex' },
    content: 'Nice',
    createdAt: today.toISOString(),
    likeCount: 0,
    likedByCurrentUser: false,
    replies: [
      {
        id: 'c2',
        author: { userId: 'u1', name: 'Taylor' },
        content: 'Thanks',
        createdAt: today.toISOString(),
        likeCount: 0,
        likedByCurrentUser: false,
        replies: [],
      },
    ],
  },
  {
    id: 'c3',
    author: { userId: 'u3', name: 'Sam' },
    content: 'Old one',
    createdAt: '2020-01-01T10:00:00Z',
    likeCount: 0,
    likedByCurrentUser: false,
    replies: [],
  },
];

const viewsResponse = (trackingStartedAt = '2020-01-01T00:00:00Z') => ({
  videoId: 'video-1',
  trackingStartedAt,
  timezone: 'UTC',
  points: [
    { date: '2026-12-01', views: 3 },
    { date: '2026-12-02', views: 0 },
    { date: '2026-12-03', views: 5 },
  ],
});

const likesResponse = {
  videoId: 'video-1',
  timezone: 'UTC',
  points: [
    { date: '2026-12-01', likes: 2 },
    { date: '2026-12-02', likes: 0 },
    { date: '2026-12-03', likes: 4 },
  ],
};

// Respon segons l'endpoint; cada clau permet forçar un error o una resposta diferent
const mockRequests = ({
  summaries = [summary] as unknown[],
  views = viewsResponse() as unknown,
  viewsFail = false,
  likesFail = false,
} = {}) => {
  jest.mocked(axios.get).mockImplementation((url: string) => {
    if (url.endsWith('/users/me/video-analytics')) return Promise.resolve({ data: summaries });
    if (url.endsWith('/views')) return viewsFail ? Promise.reject(new Error('fail')) : Promise.resolve({ data: views });
    if (url.endsWith('/likes'))
      return likesFail ? Promise.reject(new Error('fail')) : Promise.resolve({ data: likesResponse });
    if (url.endsWith('/comments')) return Promise.resolve({ data: comments });
    return Promise.reject(new Error(`Unexpected ${url}`));
  });
};

describe('AnalyticsPage', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.mocked(axios.get).mockReset();
  });

  it('shows the totals and the daily views chart by default', async () => {
    mockRequests();
    render(<AnalyticsPage videoId="video-1" user={user} />);

    expect(await screen.findByRole('heading', { name: 'Video analytics' })).toBeInTheDocument();
    const viewsTab = screen.getByRole('tab', { name: /Views/ });
    expect(viewsTab).toHaveAttribute('aria-selected', 'true');
    expect(viewsTab).toHaveTextContent('120');
    expect(screen.getByRole('tab', { name: /Likes/ })).toHaveTextContent('9');
    expect(screen.getByRole('tab', { name: /Comments/ })).toHaveTextContent('3');

    expect(await screen.findByRole('img', { name: /views per day .*8 views in total/ })).toBeInTheDocument();
    expect(viewsTab).toHaveTextContent('8 in the last 28 days');
    expect(screen.getByRole('main')).toHaveClass('analytics-page--views');
  });

  it('asks for the daily views of the selected period in the browser timezone', async () => {
    mockRequests();
    render(<AnalyticsPage videoId="video-1" user={user} />);
    await screen.findByRole('img', { name: /views per day/ });

    const tomorrow = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1);
    const from = new Date(tomorrow.getFullYear(), tomorrow.getMonth(), tomorrow.getDate() - 28);
    expect(axios.get).toHaveBeenCalledWith('other/users/me/video-analytics/video-1/views', {
      params: { from: isoDay(from), to: isoDay(tomorrow), timezone: expect.any(String) },
      withCredentials: true,
    });
    expect(axios.get).toHaveBeenCalledWith('other/users/me/video-analytics/video-1/likes', {
      params: { from: isoDay(from), to: isoDay(tomorrow), timezone: expect.any(String) },
      withCredentials: true,
    });
    expect(axios.get).toHaveBeenCalledWith('other/users/me/video-analytics', { withCredentials: true });

    fireEvent.change(screen.getByRole('combobox', { name: 'Period' }), { target: { value: '7' } });
    const weekFrom = new Date(tomorrow.getFullYear(), tomorrow.getMonth(), tomorrow.getDate() - 7);
    await waitFor(() =>
      expect(axios.get).toHaveBeenCalledWith('other/users/me/video-analytics/video-1/views', {
        params: { from: isoDay(weekFrom), to: isoDay(tomorrow), timezone: expect.any(String) },
        withCredentials: true,
      })
    );
  });

  it('switches to the comments tab and counts comments and replies per day', async () => {
    mockRequests();
    render(<AnalyticsPage videoId="video-1" user={user} />);
    await screen.findByRole('img', { name: /views per day/ });

    fireEvent.click(screen.getByRole('tab', { name: /Comments/ }));

    expect(screen.getByRole('tab', { name: /Comments/ })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tab', { name: /Views/ })).toHaveAttribute('aria-selected', 'false');
    expect(screen.getByRole('main')).toHaveClass('analytics-page--comments');
    expect(screen.getByRole('heading', { name: 'Comments per day' })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /comments per day .*2 comments in total/ })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Comments/ })).toHaveTextContent('2 in the last 28 days');
  });

  it('switches to the likes tab and shows the daily likes chart', async () => {
    mockRequests();
    render(<AnalyticsPage videoId="video-1" user={user} />);
    await screen.findByRole('img', { name: /views per day/ });

    fireEvent.click(screen.getByRole('tab', { name: /Likes/ }));

    expect(screen.getByRole('tab', { name: /Likes/ })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('main')).toHaveClass('analytics-page--likes');
    expect(screen.getByRole('heading', { name: 'Likes per day' })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /likes per day .*6 likes in total/ })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Likes/ })).toHaveTextContent('6 in the last 28 days');
    expect(screen.getByText(/Only likes with a recorded date are shown per day/)).toBeInTheDocument();
  });

  it('shows an error when the daily likes cannot be loaded', async () => {
    mockRequests({ likesFail: true });
    render(<AnalyticsPage videoId="video-1" user={user} />);
    await screen.findByRole('img', { name: /views per day/ });

    fireEvent.click(screen.getByRole('tab', { name: /Likes/ }));

    expect(screen.getByRole('alert')).toHaveTextContent('Daily likes could not be loaded.');
    expect(screen.getByRole('tab', { name: /Likes/ })).toHaveTextContent('Total since upload');
    expect(screen.queryByText(/Only likes with a recorded date/)).not.toBeInTheDocument();
  });

  it('shows the video overview and opens the video', async () => {
    mockRequests();
    const onVideoClick = jest.fn();
    render(<AnalyticsPage videoId="video-1" user={user} onVideoClick={onVideoClick} />);

    const overview = await screen.findByRole('region', { name: 'Video overview' });
    expect(overview).toHaveTextContent('My trip');
    expect(overview).toHaveTextContent('Nov 6, 2026');
    expect(overview).toHaveTextContent('Active');
    expect(screen.getByRole('img', { name: 'My trip' })).toHaveAttribute('src', 'development/video-1.webp');

    fireEvent.click(screen.getByRole('button', { name: 'Open video' }));
    expect(onVideoClick).toHaveBeenCalledWith({ id: 'video-1' });
  });

  it('does not offer to open a removed video', async () => {
    mockRequests({ summaries: [{ ...summary, status: 'REMOVED' }] });
    render(<AnalyticsPage videoId="video-1" user={user} onVideoClick={jest.fn()} />);

    expect(await screen.findByText('Removed')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Open video' })).not.toBeInTheDocument();
  });

  it('warns that views before tracking started are not recorded', async () => {
    mockRequests({ views: viewsResponse(today.toISOString()) });
    render(<AnalyticsPage videoId="video-1" user={user} />);

    expect(await screen.findByText(/Daily views are recorded since/)).toBeInTheDocument();
  });

  it('shows an error when the daily views cannot be loaded', async () => {
    mockRequests({ viewsFail: true });
    render(<AnalyticsPage videoId="video-1" user={user} />);

    expect(await screen.findByRole('alert')).toHaveTextContent('Daily views could not be loaded.');
  });

  it('only shows analytics for the user’s own videos', async () => {
    mockRequests({ summaries: [{ ...summary, id: 'another-video' }] });
    render(<AnalyticsPage videoId="video-1" user={user} />);

    expect(await screen.findByRole('alert')).toHaveTextContent('This video is not one of your videos');
    expect(screen.queryByRole('tablist')).not.toBeInTheDocument();
  });

  it('shows an error when the analytics summary cannot be loaded', async () => {
    jest.mocked(axios.get).mockRejectedValue(new Error('fail'));
    render(<AnalyticsPage videoId="video-1" user={user} />);

    expect(await screen.findByRole('alert')).toHaveTextContent('The video analytics could not be loaded.');
  });

  it('asks logged-out visitors to log in and goes back to the profile', () => {
    const onProfileClick = jest.fn();
    render(<AnalyticsPage videoId="video-1" user={null} onProfileClick={onProfileClick} />);

    expect(screen.getByText('Log in to view your video analytics.')).toBeInTheDocument();
    expect(axios.get).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Back to profile' }));
    expect(onProfileClick).toHaveBeenCalledTimes(1);
  });
});
