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

  it('shows the channel avatar, name, subscribers and its videos without a subscribe button', async () => {
    mockChannelRequests(channel, videos);
    const onVideoClick = jest.fn();

    const { container } = render(<ChannelPage channelId="channel-1" onVideoClick={onVideoClick} />);

    expect(await screen.findByRole('heading', { level: 1, name: 'Marc Travels' })).toBeInTheDocument();
    expect(screen.getByText(/1.2 K subscribers/)).toHaveTextContent('1.2 K subscribers · 2 videos');
    expect(container.querySelector('img.channel-avatar--large')).toHaveAttribute('src', 'https://example.com/me.png');
    expect(screen.queryByRole('button', { name: /subscribe/i })).not.toBeInTheDocument();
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
});
