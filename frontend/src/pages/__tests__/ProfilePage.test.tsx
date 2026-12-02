import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import axios from 'axios';
import ProfilePage from '../ProfilePage';
import { User } from '../../types/user';
import { getSavedProfile } from '../../utils/profileStorage';

jest.mock('axios');

const mockedAxios = axios as jest.Mocked<typeof axios>;

const user: User = {
  id: 'user-1',
  name: 'Taylor',
  lastname: 'Smith',
  email: 'taylor@example.com',
};

const ownVideos = [{ id: 'own-video', title: 'My video', channelName: 'Taylor' }];

// Respon segons l'endpoint: vídeos propis o vídeos amb m'agrada
const mockAccountVideos = (videos = ownVideos) => {
  mockedAxios.get.mockImplementation((url: string) =>
    Promise.resolve({ data: url.endsWith('/users/me/videos') ? videos : [] })
  );
};

const defaultProps = {
  user,
  onProfileUpdate: jest.fn(),
  onLoginClick: jest.fn(),
  darkMode: false,
  onToggleTheme: jest.fn(),
  onSearch: jest.fn(),
  onProfileClick: jest.fn(),
  onLogout: jest.fn(),
  onUploadClick: jest.fn(),
};

describe('ProfilePage', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockAccountVideos();
  });

  it('shows editable profile fields, the user’s uploaded videos, and actions', async () => {
    render(<ProfilePage {...defaultProps} />);

    expect(screen.getByRole('heading', { name: 'Profile' })).toBeInTheDocument();
    expect(screen.getByLabelText('Name')).toHaveValue('Taylor');
    expect(screen.getByLabelText('Surname')).toHaveValue('Smith');
    expect(screen.getByRole('heading', { name: 'Your videos' })).toBeInTheDocument();
    expect(await screen.findByText('My video')).toBeInTheDocument();
    expect(mockedAxios.get).toHaveBeenCalledWith('other/users/me/videos', { withCredentials: true });
    expect(screen.getByRole('button', { name: 'Upload video' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Log out' })).toBeInTheDocument();
  });

  it('shows an empty state when the user has not uploaded videos', async () => {
    mockAccountVideos([]);
    render(<ProfilePage {...defaultProps} />);

    expect(await screen.findByText('You haven’t uploaded any videos yet.')).toBeInTheDocument();
  });

  it('shows an error when the user’s videos cannot be loaded', async () => {
    mockedAxios.get.mockImplementation((url: string) =>
      url.endsWith('/users/me/videos') ? Promise.reject(new Error('Network error')) : Promise.resolve({ data: [] })
    );
    render(<ProfilePage {...defaultProps} />);

    expect(await screen.findByRole('alert')).toHaveTextContent('Your videos could not be loaded. Please try again.');
  });

  it('opens the upload page from the Upload video button', async () => {
    render(<ProfilePage {...defaultProps} />);
    await screen.findByText('My video');

    fireEvent.click(screen.getByRole('button', { name: 'Upload video' }));
    expect(defaultProps.onUploadClick).toHaveBeenCalledTimes(1);
  });

  it('allows editing the profile fields', () => {
    render(<ProfilePage {...defaultProps} />);

    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Alex' } });
    expect(screen.getByLabelText('Name')).toHaveValue('Alex');
  });

  it('stores the saved profile locally for restoration after OAuth login', async () => {
    mockedAxios.patch.mockResolvedValueOnce({
      data: { ...user, name: 'Alex', lastname: 'Jones' },
    });
    render(<ProfilePage {...defaultProps} />);

    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Alex' } });
    fireEvent.change(screen.getByLabelText('Surname'), { target: { value: 'Jones' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByText('Profile saved.')).toBeInTheDocument();
    expect(getSavedProfile(user.id)).toEqual({ name: 'Alex', lastname: 'Jones' });
  });

  it('logs out through the backend and notifies the parent', async () => {
    mockedAxios.post.mockResolvedValueOnce({ status: 204 });
    render(<ProfilePage {...defaultProps} />);

    fireEvent.click(screen.getByRole('button', { name: 'Log out' }));

    await waitFor(() => expect(defaultProps.onLogout).toHaveBeenCalledTimes(1));
    expect(mockedAxios.post).toHaveBeenCalledWith('other/auth/logout', null, { withCredentials: true });
  });

  it('shows an error and keeps the user logged in when logout fails', async () => {
    mockedAxios.post.mockRejectedValueOnce(new Error('Network error'));
    render(<ProfilePage {...defaultProps} />);

    fireEvent.click(screen.getByRole('button', { name: 'Log out' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('You could not be logged out. Please try again.');
    expect(defaultProps.onLogout).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Log out' })).toBeEnabled();
  });
});
