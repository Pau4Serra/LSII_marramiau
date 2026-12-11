import axios from 'axios';
import { fireEvent, render, screen, within } from '@testing-library/react';
import VideoPage from '../VideoPage';

jest.mock('axios');
jest.mock('../../useAllVideos', () => ({ useAllVideos: () => ({ value: [] }) }));
jest.mock('../../components/CommentSection', () => ({ __esModule: true, default: () => <div /> }));

const user = { id: 'viewer', name: 'Viewer', channelName: 'Viewer', email: 'v@example.test', subscribers: 0 };

beforeEach(() => {
  jest.resetAllMocks();
  jest.mocked(axios.get).mockImplementation((url: string) => {
    if (url.endsWith('/like')) return Promise.resolve({ data: { likeCount: 0, likedByCurrentUser: false } });
    if (url.endsWith('/subscription'))
      return Promise.resolve({ data: { subscribers: 1, subscribedByCurrentUser: false } });
    if (url.endsWith('/users/channel'))
      return Promise.resolve({ data: { id: 'channel', channelName: 'Creator', subscribers: 1 } });
    if (url.endsWith('/users/me/videos')) return Promise.resolve({ data: [] });
    return Promise.resolve({
      data: {
        id: 'video',
        title: 'Video',
        channelId: 'channel',
        channelName: 'Creator',
        videoUrl: 'https://example.test/video.mp4',
      },
    });
  });
});

it('updates the video channel count after subscribing and unsubscribing', async () => {
  jest.mocked(axios.put).mockResolvedValue({ data: { subscribers: 2, subscribedByCurrentUser: true } });
  jest.mocked(axios.delete).mockResolvedValue({ data: { subscribers: 1, subscribedByCurrentUser: false } });
  render(<VideoPage videoId="video" user={user} />);
  fireEvent.click(await screen.findByRole('button', { name: 'Subscribe' }));
  await screen.findByRole('button', { name: 'Subscribed' });
  const channelLink = screen.getByRole('button', { name: 'Go to Creator channel' });
  expect(within(channelLink).getByText('2 subscribers')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Subscribed' }));
  await screen.findByRole('button', { name: 'Subscribe' });
  expect(within(channelLink).getByText('1 subscriber')).toBeInTheDocument();
});

it('hides the subscription button when viewing a video from the own channel', async () => {
  render(<VideoPage videoId="video" user={{ ...user, id: 'channel' }} />);
  await screen.findByRole('button', { name: 'Go to Creator channel' });
  expect(screen.queryByRole('button', { name: 'Subscribe' })).not.toBeInTheDocument();
  expect(axios.get).not.toHaveBeenCalledWith('other/users/channel/subscription', expect.anything());
});
