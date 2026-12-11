import axios from 'axios';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import App from '../../App';

jest.mock('axios');

// Cap vídeo és de la categoria NEWS, així que aquesta no s'ha de mostrar
const allVideos = [
  { id: 1, title: 'Song video', categories: ['MUSIC'] },
  { id: 2, title: 'Game video', categories: ['GAMING', 'MUSIC'] },
];

// Respon segons la URL: categories, vídeos filtrats per categoria, cerca i llistat complet
const mockApi = () => {
  jest.mocked(axios.get).mockImplementation((url: string) => {
    if (url.endsWith('/users/me')) return Promise.reject(new Error('Unauthorized'));
    if (url.endsWith('/startup/status')) {
      return Promise.resolve({ status: 200, data: { ready: true } });
    }
    if (url.endsWith('/categories')) {
      return Promise.resolve({
        status: 200,
        data: [
          { code: 'MUSIC', label: 'Music' },
          { code: 'GAMING', label: 'Gaming' },
          { code: 'NEWS', label: 'News' },
        ],
      });
    }
    if (url.includes('/search/')) return Promise.resolve({ status: 200, data: [] });
    if (url.endsWith('?category=MUSIC')) return Promise.resolve({ status: 200, data: [allVideos[0]] });
    if (url.endsWith('?category=GAMING')) return Promise.resolve({ status: 200, data: [allVideos[1]] });
    if (url.includes('?category=')) return Promise.resolve({ status: 200, data: [] });
    return Promise.resolve({ status: 200, data: allVideos });
  });
};

const search = (query: string) => {
  fireEvent.change(screen.getByRole('textbox', { name: 'Search' }), { target: { value: query } });
  fireEvent.click(screen.getByRole('button', { name: 'Search button' }));
};

describe('App category filter', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    localStorage.clear();
    window.history.pushState({}, '', '/');
    mockApi();
  });

  it('shows only the categories that have videos below the search bar', async () => {
    render(<App />);

    expect(await screen.findByRole('button', { name: 'Music' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Gaming' })).toHaveAttribute('aria-pressed', 'false');
    expect(screen.queryByRole('button', { name: 'News' })).not.toBeInTheDocument();
    expect(axios.get).toHaveBeenCalledWith('other/categories');
  });

  it('shows only the videos of the selected category and clears the filter on a second click', async () => {
    render(<App />);
    await screen.findByText('Game video');

    fireEvent.click(await screen.findByRole('button', { name: 'Music' }));

    await waitFor(() => expect(screen.queryByText('Game video')).not.toBeInTheDocument());
    expect(screen.getByText('Song video')).toBeInTheDocument();
    expect(axios.get).toHaveBeenCalledWith('other/videos?category=MUSIC');
    expect(screen.getByRole('button', { name: 'Music' })).toHaveAttribute('aria-pressed', 'true');

    fireEvent.click(screen.getByRole('button', { name: 'Music' }));

    expect(await screen.findByText('Game video')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Music' })).toHaveAttribute('aria-pressed', 'false');
  });

  it('only keeps one category selected at a time', async () => {
    render(<App />);
    fireEvent.click(await screen.findByRole('button', { name: 'Music' }));
    await screen.findByRole('button', { name: 'Music', pressed: true });

    fireEvent.click(screen.getByRole('button', { name: 'Gaming' }));

    expect(await screen.findByText('Game video')).toBeInTheDocument();
    expect(screen.queryByText('Song video')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Gaming' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Music' })).toHaveAttribute('aria-pressed', 'false');
  });

  it('shows an empty state when a search finds nothing in the selected category', async () => {
    render(<App />);
    fireEvent.click(await screen.findByRole('button', { name: 'Music' }));
    await screen.findByRole('button', { name: 'Music', pressed: true });

    search('nothing');

    expect(await screen.findByRole('heading', { name: 'No videos found' })).toBeInTheDocument();
    expect(screen.getByText(/We couldn't find any results for/)).toHaveTextContent('"nothing" in Music');
  });

  it('combines the selected category with the search term', async () => {
    render(<App />);
    fireEvent.click(await screen.findByRole('button', { name: 'Music' }));
    await screen.findByRole('button', { name: 'Music', pressed: true });

    search('song');

    // Text search filters the category catalog in the client.
    await waitFor(() => expect(axios.get).toHaveBeenLastCalledWith('other/videos?category=MUSIC'));
    expect(await screen.findByText('Song video')).toBeInTheDocument();
    expect(screen.queryByText('Game video')).not.toBeInTheDocument();
  });
});
