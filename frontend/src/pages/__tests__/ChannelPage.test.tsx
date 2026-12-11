import axios from 'axios';
import { fireEvent, render, screen, within } from '@testing-library/react';
import '@testing-library/jest-dom';
import ChannelPage from '../ChannelPage';

jest.mock('axios');

const channel = {
  id: 'channel-1',
  channelName: 'Marc Travels',
  pictureUrl: 'https://example.com/me.png',
  subscribers: 1200,
};
const videos = [
  { id: 'video-1', title: 'Sunset timelapse', channelId: 'channel-1', channelName: 'Marc Travels', viewsCount: 10 },
  { id: 'video-2', title: 'Street food tour', channelId: 'channel-1', channelName: 'Marc Travels', viewsCount: 3 },
];

const mockChannelRequests = (channelData: unknown, videosData: unknown) => {
  jest.mocked(axios.get).mockImplementation((url: string) => {
    if (url.endsWith('/users/channel-1')) return Promise.resolve({ data: channelData });
    if (url.endsWith('/users/channel-1/videos')) return Promise.resolve({ data: videosData });
    return Promise.reject(new Error(`Unexpected request ${url}`));
  });
};

describe('ChannelPage', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('shows the channel, its videos and a subscribe button that opens login for visitors', async () => {
    mockChannelRequests(channel, videos);
    const onVideoClick = jest.fn();
    const onLoginClick = jest.fn();

    const { container } = render(
      <ChannelPage channelId="channel-1" onVideoClick={onVideoClick} onLoginClick={onLoginClick} />
    );

    expect(await screen.findByRole('heading', { level: 1, name: 'Marc Travels' })).toBeInTheDocument();
    expect(screen.getByText(/1.2 K subscribers/)).toHaveTextContent('1.2 K subscribers · 2 videos');
    expect(container.querySelector('img.channel-avatar--large')).toHaveAttribute('src', 'https://example.com/me.png');
    fireEvent.click(screen.getByRole('button', { name: 'Subscribe' }));
    expect(onLoginClick).toHaveBeenCalledTimes(1);
    expect(axios.get).toHaveBeenCalledWith(expect.stringMatching(/\/users\/channel-1$/));
    expect(axios.get).toHaveBeenCalledWith(expect.stringMatching(/\/users\/channel-1\/videos$/));

    const grid = screen.getByRole('region', { name: 'Videos Grid' });
    expect(within(grid).getByText('Sunset timelapse')).toBeInTheDocument();
    // El nom del canal no es repeteix a les targetes
    expect(within(grid).queryByText('Marc Travels')).not.toBeInTheDocument();

    fireEvent.click(within(grid).getByText('Street food tour'));
    expect(onVideoClick).toHaveBeenCalledWith(videos[1]);
  });

  it('uses the channel initial when there is no picture and singular counts', async () => {
    mockChannelRequests({ ...channel, pictureUrl: null, subscribers: 1 }, [videos[0]]);

    render(<ChannelPage channelId="channel-1" />);

    expect(await screen.findByTestId('channel-avatar-default')).toHaveTextContent('M');
    expect(screen.getByText(/1 subscriber/)).toHaveTextContent('1 subscriber · 1 video');
  });

  it('shows an empty state when the channel has no videos', async () => {
    mockChannelRequests({ ...channel, subscribers: 0 }, []);

    render(<ChannelPage channelId="channel-1" />);

    expect(await screen.findByText('This channel hasn’t uploaded any videos yet.')).toBeInTheDocument();
    expect(screen.getByText(/0 subscribers/)).toHaveTextContent('0 subscribers · 0 videos');
  });

  it('shows an error when the channel cannot be loaded', async () => {
    jest.mocked(axios.get).mockRejectedValue(new Error('Not found'));

    render(<ChannelPage channelId="missing" />);

    expect(await screen.findByRole('alert')).toHaveTextContent('This channel does not exist or is unavailable.');
  });

  it('updates the displayed channel count after subscribing', async () => {
    jest.mocked(axios.get).mockImplementation((url: string) => {
      if (url.endsWith('/subscription'))
        return Promise.resolve({ data: { subscribers: 1, subscribedByCurrentUser: false } });
      if (url.endsWith('/videos')) return Promise.resolve({ data: videos });
      return Promise.resolve({ data: { ...channel, subscribers: 1 } });
    });
    jest.mocked(axios.put).mockResolvedValueOnce({ data: { subscribers: 2, subscribedByCurrentUser: true } });
    render(
      <ChannelPage
        channelId="channel-1"
        user={{ id: 'viewer', name: 'Viewer', channelName: 'Viewer', email: 'v@example.test', subscribers: 0 }}
      />
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Subscribe' }));
    expect(await screen.findByRole('button', { name: 'Subscribed' })).toBeInTheDocument();
    expect(screen.getByText(/2 subscribers/)).toBeInTheDocument();
    expect(axios.put).toHaveBeenCalledWith('other/users/channel-1/subscription', null, { withCredentials: true });
  });
});
