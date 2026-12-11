import axios from 'axios';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import '@testing-library/jest-dom';
import App from '../../App';
import { saveProfile } from '../../utils/profileStorage';
import { getSavedTheme } from '../../utils/themeStorage';

jest.mock('axios');

const mockVideos = [
  { id: 1, title: 'Primer vídeo' },
  { id: 2, title: 'Segon vídeo' },
];

// /users/me falla (sense sessió) i /videos retorna el catàleg complet per filtrar al frontend.
const mockGet = (videos: unknown[] = mockVideos) => {
  jest.mocked(axios.get).mockImplementation((url: string) => {
    if (url.endsWith('/users/me')) {
      return Promise.reject(new Error('Unauthorized'));
    }
    if (url.endsWith('/startup/status')) {
      return Promise.resolve({ status: 200, data: { ready: true } });
    }
    return Promise.resolve({ status: 200, data: videos });
  });
};

const search = (query: string) => {
  fireEvent.change(screen.getByRole('textbox', { name: 'Search' }), { target: { value: query } });
  fireEvent.click(screen.getByRole('button', { name: 'Search button' }));
};

describe('App search results', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    localStorage.clear();
    window.history.pushState({}, '', '/');
  });

  it('restores a locally saved profile after OAuth returns the original name', async () => {
    const oauthUser = {
      id: 'user-1',
      name: 'OAuth Name',
      channelName: 'OAuth Channel',
      subscribers: 25,
      lastname: 'OAuth Surname',
      email: 'user@example.com',
    };
    const savedProfile = { name: 'Custom Name', lastname: 'Custom Surname', channelName: 'Stale local channel' };
    saveProfile(oauthUser.id, savedProfile);
    jest.mocked(axios.get).mockImplementation((url: string) => {
      if (url.endsWith('/startup/status')) {
        return Promise.resolve({ status: 200, data: { ready: true } });
      }
      if (url.endsWith('/users/me')) return Promise.resolve({ status: 200, data: oauthUser });
      return Promise.resolve({ status: 200, data: [] });
    });
    jest.mocked(axios.patch).mockResolvedValue({
      status: 200,
      data: { ...oauthUser, name: savedProfile.name, lastname: savedProfile.lastname },
    });
    window.history.pushState({}, '', '/profile');

    render(<App />);

    await waitFor(() => {
      expect(axios.patch).toHaveBeenCalledWith(
        'other/users/user-1',
        { name: savedProfile.name, lastname: savedProfile.lastname },
        { withCredentials: true }
      );
    });
    expect(await screen.findByLabelText('Name')).toHaveValue('Custom Name');
    expect(await screen.findByLabelText('Channel name')).toHaveValue('OAuth Channel');
    expect(screen.getByText('25 subscribers')).toBeInTheDocument();
  });

  it('logs out from the avatar menu and goes back to the home page as a guest', async () => {
    const user = {
      id: 'user-1',
      name: 'Taylor',
      channelName: 'Taylor Channel',
      subscribers: 0,
      email: 'u@example.com',
    };
    jest.mocked(axios.get).mockImplementation((url: string) => {
      if (url.endsWith('/startup/status')) return Promise.resolve({ status: 200, data: { ready: true } });
      if (url.endsWith('/users/me')) return Promise.resolve({ status: 200, data: user });
      return Promise.resolve({ status: 200, data: [] });
    });
    jest.mocked(axios.post).mockResolvedValueOnce({ status: 204 });
    window.history.pushState({}, '', '/profile');

    render(<App />);

    fireEvent.click(await screen.findByRole('button', { name: 'Open account menu' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Log out' }));

    expect(await screen.findByRole('button', { name: 'Log in' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Open account menu' })).not.toBeInTheDocument();
    expect(window.location.pathname).toBe('/');
    expect(axios.post).toHaveBeenCalledWith('other/auth/logout', null, { withCredentials: true });
  });

  it('restores the account theme even when the logged-out theme is different', async () => {
    const user = {
      id: 'user-1',
      name: 'Taylor',
      lastname: 'Smith',
      email: 'user@example.com',
    };
    jest.mocked(axios.get).mockImplementation((url: string) => {
      if (url.endsWith('/startup/status')) {
        return Promise.resolve({ status: 200, data: { ready: true } });
      }
      if (url.endsWith('/users/me')) return Promise.resolve({ status: 200, data: user });
      return Promise.resolve({ status: 200, data: [] });
    });

    const firstRender = render(<App />);
    const enableDarkMode = await screen.findByRole('button', { name: 'Enable dark mode' });
    fireEvent.click(enableDarkMode);
    expect(getSavedTheme(user.id)).toBe(true);

    firstRender.unmount();
    localStorage.setItem('protube-dark-mode', 'false');
    render(<App />);

    expect(await screen.findByRole('button', { name: 'Enable light mode' })).toBeInTheDocument();
  });

  it('shows the empty state with the searched term when the search returns no videos', async () => {
    mockGet();
    render(<App />);
    expect(await screen.findByText('Primer vídeo')).toBeInTheDocument();

    search('zzzz');

    expect(await screen.findByRole('heading', { name: 'No videos found' })).toBeInTheDocument();
    expect(screen.getByText('"zzzz"')).toBeInTheDocument();
    expect(screen.queryByText('Primer vídeo')).not.toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Videos Grid' })).not.toBeInTheDocument();
    expect(axios.get).toHaveBeenLastCalledWith(expect.stringMatching(/\/videos$/));
  });

  it('keeps the loading page visible until startup is ready, then loads videos', async () => {
    jest.useFakeTimers();
    let statusChecks = 0;
    jest.mocked(axios.get).mockImplementation((url: string) => {
      if (url.endsWith('/startup/status')) {
        statusChecks += 1;
        return Promise.resolve({ status: 200, data: { ready: statusChecks > 1 } });
      }
      if (url.endsWith('/users/me')) return Promise.reject(new Error('Unauthorized'));
      return Promise.resolve({ status: 200, data: mockVideos });
    });

    try {
      render(<App />);
      expect(screen.getByRole('status')).toHaveAccessibleName('Loading videos');
      expect(within(screen.getByRole('status')).getByTestId('logo-loader')).toBeInTheDocument();
      expect(axios.get).not.toHaveBeenCalledWith(expect.stringMatching(/\/videos$/));

      await act(async () => {
        await Promise.resolve();
        await jest.advanceTimersByTimeAsync(200);
      });

      expect(screen.getByText('Primer vídeo')).toBeInTheDocument();
      expect(screen.queryByRole('status')).not.toBeInTheDocument();
      expect(statusChecks).toBe(2);
    } finally {
      jest.useRealTimers();
    }
  });

  it('keeps showing the video grid when the search returns videos', async () => {
    mockGet([...mockVideos, { id: 3, title: 'Resultat de cerca' }]);
    render(<App />);
    await screen.findByText('Primer vídeo');

    search('resultat');

    expect(await screen.findByText('Resultat de cerca')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'No videos found' })).not.toBeInTheDocument();
  });

  it('goes back to the grid after an empty search when searching with an empty term', async () => {
    mockGet();
    render(<App />);
    await screen.findByText('Primer vídeo');

    search('zzzz');
    await screen.findByRole('heading', { name: 'No videos found' });

    search('');

    await waitFor(() => expect(screen.getByText('Primer vídeo')).toBeInTheDocument());
    expect(screen.queryByRole('heading', { name: 'No videos found' })).not.toBeInTheDocument();
  });

  it('matches video tags and descriptions', async () => {
    mockGet([
      { id: 1, title: 'A video', tags: ['cats'], description: 'A playful story' },
      { id: 2, title: 'Another video', tags: ['travel'], description: 'About the ocean' },
    ]);
    render(<App />);
    await screen.findByText('A video');

    search('cats');
    expect(await screen.findByText('A video')).toBeInTheDocument();
    expect(screen.queryByText('Another video')).not.toBeInTheDocument();

    search('ocean');
    expect(await screen.findByText('Another video')).toBeInTheDocument();
    expect(screen.queryByText('A video')).not.toBeInTheDocument();
  });
});
