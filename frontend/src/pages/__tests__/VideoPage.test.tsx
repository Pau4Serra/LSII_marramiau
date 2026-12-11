import axios from 'axios';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import '@testing-library/jest-dom';
import VideoPage from '../VideoPage';
import { User } from '../../types/user';
import { Video } from '../../types/video';

jest.mock('axios');
let mockVideos: Video[] = [];
jest.mock('../../useAllVideos', () => ({
  useAllVideos: () => ({ value: mockVideos }),
}));
jest.mock('../../components/CommentSection', () => ({
  __esModule: true,
  default: () => <div />,
}));

const user: User = {
  id: 'user-1',
  name: 'Taylor',
  channelName: 'Taylor Channel',
  subscribers: 0,
  email: 'taylor@example.com',
};

const video = {
  id: 'video-1',
  title: 'Test video',
  likeCount: 4,
  videoUrl: 'https://example.com/video.mp4',
};

describe('VideoPage likes', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest
      .mocked(axios.get)
      .mockResolvedValueOnce({ data: video })
      .mockResolvedValueOnce({ data: { likeCount: 4, likedByCurrentUser: false } });
  });

  it('loads persistent like state and persists like and unlike changes', async () => {
    jest.mocked(axios.put).mockResolvedValueOnce({ data: { likeCount: 5, likedByCurrentUser: true } });
    jest.mocked(axios.delete).mockResolvedValueOnce({ data: { likeCount: 4, likedByCurrentUser: false } });

    render(<VideoPage videoId="video-1" user={user} />);

    const likeButton = await screen.findByRole('button', { name: 'Like video' });
    await waitFor(() => expect(likeButton).toHaveTextContent('4'));

    fireEvent.click(likeButton);
    const unlikeButton = await screen.findByRole('button', { name: 'Unlike video' });
    expect(unlikeButton).toHaveAttribute('aria-pressed', 'true');
    expect(unlikeButton).toHaveTextContent('5');
    expect(axios.put).toHaveBeenCalledWith('other/videos/video-1/like', null, { withCredentials: true });

    fireEvent.click(unlikeButton);
    const likedAgainButton = await screen.findByRole('button', { name: 'Like video' });
    expect(likedAgainButton).toHaveAttribute('aria-pressed', 'false');
    expect(likedAgainButton).toHaveTextContent('4');
    expect(axios.delete).toHaveBeenCalledWith('other/videos/video-1/like', { withCredentials: true });
  });

  it('asks logged-out visitors to log in instead of changing likes', async () => {
    const onLoginClick = jest.fn();
    render(<VideoPage videoId="video-1" user={null} onLoginClick={onLoginClick} />);

    fireEvent.click(await screen.findByRole('button', { name: 'Like video' }));

    expect(onLoginClick).toHaveBeenCalledTimes(1);
    expect(axios.put).not.toHaveBeenCalled();
    expect(axios.delete).not.toHaveBeenCalled();
  });

  it('shows an error when the persisted like request fails', async () => {
    jest.mocked(axios.put).mockRejectedValueOnce(new Error('request failed'));
    render(<VideoPage videoId="video-1" user={user} />);

    fireEvent.click(await screen.findByRole('button', { name: 'Like video' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not update the video like.');
  });
});

describe('VideoPage autoplay', () => {
  beforeEach(() => {
    jest
      .mocked(axios.get)
      .mockResolvedValueOnce({ data: video })
      .mockResolvedValueOnce({ data: { likeCount: 4, likedByCurrentUser: false } });
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('starts playing the video with sound when the page opens', async () => {
    const play = jest.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
    const { container } = render(<VideoPage videoId="video-1" user={user} />);

    await waitFor(() => expect(play).toHaveBeenCalledTimes(1));
    const player = container.querySelector('video') as HTMLVideoElement;
    expect(player).toHaveAttribute('autoplay');
    expect(player.muted).toBe(false);
  });

  it('falls back to muted autoplay when the browser blocks playback with sound', async () => {
    const play = jest
      .spyOn(HTMLMediaElement.prototype, 'play')
      .mockRejectedValueOnce(new DOMException('blocked', 'NotAllowedError'))
      .mockResolvedValueOnce(undefined);
    const { container } = render(<VideoPage videoId="video-1" user={user} />);

    await waitFor(() => expect(play).toHaveBeenCalledTimes(2));
    const player = container.querySelector('video') as HTMLVideoElement;
    expect(player.muted).toBe(true);
  });
});

describe('VideoPage back button', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.mocked(axios.get).mockResolvedValue({ data: video });
  });

  it('shows a decorative left arrow before the "Back to videos" text', () => {
    render(<VideoPage videoId="video-1" user={user} />);

    const backButton = screen.getByRole('button', { name: 'Back to videos' });
    const arrow = screen.getByTestId('back-arrow-icon');
    expect(backButton).toContainElement(arrow);
    expect(backButton.firstElementChild).toBe(arrow);
    expect(arrow).toHaveAttribute('aria-hidden', 'true');
  });
});

describe('VideoPage owner actions', () => {
  const ownVideo = { ...video, description: 'Old description', channelName: 'Taylor' };

  // Respon segons l'endpoint; `ownVideos` decideix si l'usuari és el propietari
  const mockVideoRequests = (ownVideos: { id: string }[]) => {
    jest.mocked(axios.get).mockImplementation((url: string) => {
      if (url.endsWith('/users/me/videos')) return Promise.resolve({ data: ownVideos });
      if (url.endsWith('/like')) return Promise.resolve({ data: { likeCount: 4, likedByCurrentUser: false } });
      if (url.endsWith('/categories')) return Promise.resolve({ data: [{ code: 'MUSIC', label: 'Music' }] });
      return Promise.resolve({ data: ownVideo });
    });
  };

  const openAction = async (action: 'Edit details' | 'Delete video') => {
    fireEvent.click(await screen.findByRole('button', { name: 'More actions for Test video' }));
    fireEvent.click(screen.getByRole('menuitem', { name: action }));
    if (action === 'Edit details') await screen.findByRole('option', { name: 'Music' });
  };

  beforeEach(() => {
    jest.clearAllMocks();
    jest.mocked(axios.get).mockReset();
    jest.mocked(axios.patch).mockReset();
  });

  it('does not show the menu to users who do not own the video', async () => {
    mockVideoRequests([{ id: 'another-video' }]);
    render(<VideoPage videoId="video-1" user={user} />);

    expect(await screen.findByRole('heading', { name: 'Test video' })).toBeInTheDocument();
    await waitFor(() => expect(axios.get).toHaveBeenCalledWith('other/users/me/videos', { withCredentials: true }));
    expect(screen.queryByRole('button', { name: /more actions/i })).not.toBeInTheDocument();
  });

  it('does not check ownership for logged-out users', async () => {
    mockVideoRequests([{ id: 'video-1' }]);
    render(<VideoPage videoId="video-1" user={null} />);

    expect(await screen.findByRole('heading', { name: 'Test video' })).toBeInTheDocument();
    expect(axios.get).not.toHaveBeenCalledWith('other/users/me/videos', expect.anything());
    expect(screen.queryByRole('button', { name: /more actions/i })).not.toBeInTheDocument();
  });

  it('lets the owner edit the title and description', async () => {
    mockVideoRequests([{ id: 'video-1' }]);
    jest.mocked(axios.patch).mockResolvedValueOnce({
      data: { ...ownVideo, title: 'New title', description: 'New description' },
    });
    const onVideosChanged = jest.fn();
    render(<VideoPage videoId="video-1" user={user} onVideosChanged={onVideosChanged} />);

    await openAction('Edit details');
    expect(screen.getByLabelText('Title')).toHaveValue('Test video');
    expect(screen.getByLabelText('Description')).toHaveValue('Old description');
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'New title' } });
    fireEvent.change(screen.getByLabelText('Description'), { target: { value: 'New description' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByRole('heading', { name: 'New title' })).toBeInTheDocument();
    expect(axios.patch).toHaveBeenCalledWith(
      'other/videos/video-1/metadata',
      { title: 'New title', description: 'New description', categories: [], tags: [] },
      { withCredentials: true }
    );
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(onVideosChanged).toHaveBeenCalledTimes(1);
  });

  it('lets the owner replace the thumbnail used as the player poster', async () => {
    URL.createObjectURL = jest.fn(() => 'blob:new-thumbnail');
    URL.revokeObjectURL = jest.fn();
    mockVideoRequests([{ id: 'video-1' }]);
    jest
      .mocked(axios.patch)
      .mockResolvedValueOnce({ data: ownVideo })
      .mockResolvedValueOnce({ data: { ...ownVideo, thumbnail: '/media/video-1/thumbnail.webp' } });
    const onVideosChanged = jest.fn();
    const { container } = render(<VideoPage videoId="video-1" user={user} onVideosChanged={onVideosChanged} />);

    await openAction('Edit details');
    const file = new File(['webp'], 'cover.webp', { type: 'image/webp' });
    fireEvent.change(screen.getByLabelText('Choose a new WEBP thumbnail'), { target: { files: [file] } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    const [endpoint, body] = jest.mocked(axios.patch).mock.calls[1];
    expect(endpoint).toBe('other/videos/video-1/thumbnail');
    expect(((body as FormData).get('thumbnail') as File).name).toBe(file.name);
    expect(container.querySelector('video')?.getAttribute('poster')).toMatch(
      /^development\/video-1\/thumbnail\.webp\?v=\d+$/
    );
    expect(onVideosChanged).toHaveBeenCalledTimes(1);
  });

  it('keeps the edit dialog open when the thumbnail cannot be replaced', async () => {
    URL.createObjectURL = jest.fn(() => 'blob:new-thumbnail');
    URL.revokeObjectURL = jest.fn();
    mockVideoRequests([{ id: 'video-1' }]);
    jest.mocked(axios.patch).mockResolvedValueOnce({ data: ownVideo }).mockRejectedValueOnce(new Error('Bad gateway'));
    render(<VideoPage videoId="video-1" user={user} />);

    await openAction('Edit details');
    fireEvent.change(screen.getByLabelText('Choose a new WEBP thumbnail'), {
      target: { files: [new File(['webp'], 'cover.webp', { type: 'image/webp' })] },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The details were saved, but the thumbnail could not be updated. Please try again.'
    );
    expect(screen.getByRole('dialog', { name: 'Edit video details' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled();
  });

  it('lets the owner delete the video and goes back home', async () => {
    mockVideoRequests([{ id: 'video-1' }]);
    jest.mocked(axios.patch).mockResolvedValueOnce({ data: 'Video deleted successfully' });
    const onVideosChanged = jest.fn();
    window.history.pushState({}, '', '/videos/video-1');
    render(<VideoPage videoId="video-1" user={user} onVideosChanged={onVideosChanged} />);

    await openAction('Delete video');
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));

    await waitFor(() => expect(window.location.pathname).toBe('/'));
    expect(axios.patch).toHaveBeenCalledWith('other/videos/video-1', null, { withCredentials: true });
    expect(onVideosChanged).toHaveBeenCalledTimes(1);
  });

  it('lets the owner open the video analytics page', async () => {
    mockVideoRequests([{ id: 'video-1' }]);
    window.history.pushState({}, '', '/videos/video-1');
    const onPopState = jest.fn();
    window.addEventListener('popstate', onPopState);
    render(<VideoPage videoId="video-1" user={user} />);

    fireEvent.click(await screen.findByRole('button', { name: 'More actions for Test video' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'View analytics' }));

    expect(window.location.pathname).toBe('/videos/video-1/analytics');
    expect(onPopState).toHaveBeenCalled();
    window.removeEventListener('popstate', onPopState);
  });

  it('keeps the video and shows an error when deleting fails', async () => {
    mockVideoRequests([{ id: 'video-1' }]);
    jest.mocked(axios.patch).mockRejectedValueOnce(new Error('Network error'));
    window.history.pushState({}, '', '/videos/video-1');
    render(<VideoPage videoId="video-1" user={user} />);

    await openAction('Delete video');
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));

    expect(await screen.findByText('The video could not be deleted. Please try again.')).toBeInTheDocument();
    expect(window.location.pathname).toBe('/videos/video-1');
  });
});

describe('VideoPage views', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.mocked(axios.get).mockReset();
    jest.mocked(axios.post).mockReset();
    jest.mocked(axios.get).mockImplementation((url: string) =>
      Promise.resolve({
        data: url.endsWith('/like') ? { likeCount: 4, likedByCurrentUser: false } : { ...video, viewsCount: 10 },
      })
    );
  });

  it('records one view when the video starts playing and updates the counter', async () => {
    jest.mocked(axios.post).mockResolvedValue({ status: 204 });
    const { container } = render(<VideoPage videoId="video-1" user={null} />);

    expect(await screen.findByText('10 views')).toBeInTheDocument();
    const player = container.querySelector('video') as HTMLVideoElement;
    fireEvent.play(player);

    expect(await screen.findByText('11 views')).toBeInTheDocument();
    expect(axios.post).toHaveBeenCalledWith('other/videos/video-1/views');

    // Pausar i tornar a reproduir no compta una view nova
    fireEvent.pause(player);
    fireEvent.play(player);
    await waitFor(() => expect(axios.post).toHaveBeenCalledTimes(1));
    expect(screen.getByText('11 views')).toBeInTheDocument();
  });

  it('does not record a view before the video plays', async () => {
    render(<VideoPage videoId="video-1" user={null} />);

    expect(await screen.findByText('10 views')).toBeInTheDocument();
    expect(axios.post).not.toHaveBeenCalled();
  });

  it('keeps the counter when the view cannot be recorded', async () => {
    jest.mocked(axios.post).mockRejectedValueOnce(new Error('Network error'));
    const { container } = render(<VideoPage videoId="video-1" user={null} />);

    expect(await screen.findByText('10 views')).toBeInTheDocument();
    fireEvent.play(container.querySelector('video') as HTMLVideoElement);

    await waitFor(() => expect(axios.post).toHaveBeenCalledTimes(1));
    expect(screen.getByText('10 views')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});

describe('VideoPage recommendations', () => {
  afterEach(() => {
    mockVideos = [];
  });

  it('shows videos from the same category first and fills the rest with other videos', async () => {
    mockVideos = [
      { id: 'other-1', title: 'Cooking basics', categories: ['FOOD'] },
      { id: 'video-1', title: 'Test video', categories: ['MUSIC'] },
      { id: 'music-1', title: 'Guitar lesson', categories: ['MUSIC'] },
      { id: 'other-2', title: 'Football highlights', categories: ['SPORTS'] },
      { id: 'music-2', title: 'Piano cover', categories: ['GAMING', 'MUSIC'] },
      { id: 'other-3', title: 'No category video' },
    ];
    jest.mocked(axios.get).mockImplementation((url: string) => {
      if (url.endsWith('/like')) return Promise.resolve({ data: { likeCount: 0, likedByCurrentUser: false } });
      return Promise.resolve({ data: { ...video, categories: ['MUSIC'] } });
    });

    render(<VideoPage videoId="video-1" user={null} />);

    const list = await screen.findByRole('complementary', { name: 'Recommended videos' });
    await waitFor(() => expect(within(list).getAllByRole('heading', { level: 3 })).toHaveLength(5));
    const titles = within(list)
      .getAllByRole('heading', { level: 3 })
      .map((heading) => heading.textContent);

    expect(titles.slice(0, 2).sort()).toEqual(['Guitar lesson', 'Piano cover']);
    expect(titles.slice(2).sort()).toEqual(['Cooking basics', 'Football highlights', 'No category video']);
    expect(titles).not.toContain('Test video');
  });
});

describe('VideoPage channel link', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  const mockRequests = (channelResponse: Promise<unknown>) => {
    jest.mocked(axios.get).mockImplementation((url: string) => {
      if (url.endsWith('/videos/video-1')) {
        return Promise.resolve({ data: { ...video, channelId: 'channel-1', channelName: 'Marc Travels' } });
      }
      if (url.endsWith('/videos/video-1/like'))
        return Promise.resolve({ data: { likeCount: 4, likedByCurrentUser: false } });
      if (url.endsWith('/users/channel-1')) return channelResponse;
      return Promise.reject(new Error(`Unexpected request ${url}`));
    });
  };

  it('shows the channel avatar and subscribers and opens the channel page', async () => {
    mockRequests(
      Promise.resolve({
        data: {
          id: 'channel-1',
          channelName: 'Marc Travels',
          pictureUrl: 'https://example.com/me.png',
          subscribers: 1500,
        },
      })
    );

    render(<VideoPage videoId="video-1" />);

    const channelButton = await screen.findByRole('button', { name: 'Go to Marc Travels channel' });
    expect(await within(channelButton).findByText('1.5k subscribers')).toBeInTheDocument();
    expect(channelButton.querySelector('img')).toHaveAttribute('src', 'https://example.com/me.png');

    fireEvent.click(channelButton);
    expect(window.location.pathname).toBe('/channels/channel-1');
    window.history.pushState({}, '', '/');
  });

  it('keeps the channel link with a default avatar when the channel request fails', async () => {
    mockRequests(Promise.reject(new Error('fail')));

    render(<VideoPage videoId="video-1" />);

    const channelButton = await screen.findByRole('button', { name: 'Go to Marc Travels channel' });
    expect(within(channelButton).getByTestId('channel-avatar-default')).toHaveTextContent('M');
    expect(within(channelButton).queryByText(/subscribers/)).not.toBeInTheDocument();
  });
});
