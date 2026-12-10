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
  channelName: 'Taylor Channel',
  subscribers: 42,
  email: 'taylor@example.com',
};

const ownVideos = [{ id: 'own-video', title: 'My video', description: 'Old description', channelName: 'Taylor' }];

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
  onVideosChanged: jest.fn(),
};

const openVideoAction = async (action: 'Edit details' | 'Delete video') => {
  fireEvent.click(await screen.findByRole('button', { name: 'More actions for My video' }));
  fireEvent.click(screen.getByRole('menuitem', { name: action }));
  if (action === 'Edit details') await screen.findByRole('option', { name: 'Select a category' });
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
    expect(screen.getByLabelText('Channel name')).toHaveValue('Taylor Channel');
    expect(screen.getByText('42 subscribers')).toBeInTheDocument();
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
    expect(getSavedProfile(user.id)).toEqual({ name: 'Alex', lastname: 'Jones', channelName: 'Taylor Channel' });
    expect(mockedAxios.patch).toHaveBeenCalledWith(
      'other/users/user-1',
      { name: 'Alex', lastname: 'Jones', channelName: 'Taylor Channel' },
      { withCredentials: true }
    );
  });

  it('saves the channel name independently from personal names without sending subscribers', async () => {
    mockedAxios.patch.mockResolvedValueOnce({ data: { ...user, channelName: 'My new channel' } });
    render(<ProfilePage {...defaultProps} />);
    fireEvent.change(screen.getByLabelText('Channel name'), { target: { value: ' My new channel ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByText('Profile saved.')).toBeInTheDocument();
    expect(mockedAxios.patch).toHaveBeenCalledWith(
      'other/users/user-1',
      { name: 'Taylor', lastname: 'Smith', channelName: 'My new channel' },
      { withCredentials: true }
    );
    expect(defaultProps.onProfileUpdate).toHaveBeenCalledWith({ ...user, channelName: 'My new channel' });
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

  it('edits the title and description of an uploaded video', async () => {
    mockedAxios.patch.mockResolvedValueOnce({
      data: { id: 'own-video', title: 'New title', description: 'New description', channelName: 'Taylor' },
    });
    render(<ProfilePage {...defaultProps} />);

    await openVideoAction('Edit details');
    const dialog = screen.getByRole('dialog', { name: 'Edit video details' });
    expect(screen.getByLabelText('Title')).toHaveValue('My video');
    expect(screen.getByLabelText('Description')).toHaveValue('Old description');

    fireEvent.change(screen.getByLabelText('Title'), { target: { value: '  New title ' } });
    fireEvent.change(screen.getByLabelText('Description'), { target: { value: 'New description' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByText('New title')).toBeInTheDocument();
    expect(dialog).not.toBeInTheDocument();
    expect(mockedAxios.patch).toHaveBeenCalledWith(
      'other/videos/own-video/metadata',
      { title: 'New title', description: 'New description', categories: [], tags: [] },
      { withCredentials: true }
    );
    expect(defaultProps.onVideosChanged).toHaveBeenCalledTimes(1);
  });

  it('keeps the edit dialog open with an error when saving fails', async () => {
    mockedAxios.patch.mockRejectedValueOnce(new Error('Forbidden'));
    render(<ProfilePage {...defaultProps} />);

    await openVideoAction('Edit details');
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The video details could not be saved. Please try again.'
    );
    expect(screen.getByRole('dialog', { name: 'Edit video details' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByText('My video')).toBeInTheDocument();
  });

  it('replaces the thumbnail of an uploaded video from the edit dialog', async () => {
    URL.createObjectURL = jest.fn(() => 'blob:new-thumbnail');
    URL.revokeObjectURL = jest.fn();
    mockAccountVideos([{ ...ownVideos[0], thumbnail: '/media/own-video/thumbnail.webp' }]);
    mockedAxios.patch
      .mockResolvedValueOnce({
        data: { id: 'own-video', title: 'My video', thumbnail: '/media/own-video/thumbnail.webp' },
      })
      .mockResolvedValueOnce({ data: { id: 'own-video', thumbnail: '/media/own-video/thumbnail.webp' } });
    render(<ProfilePage {...defaultProps} />);

    await openVideoAction('Edit details');
    const file = new File(['webp'], 'cover.webp', { type: 'image/webp' });
    fireEvent.change(screen.getByLabelText('Choose a new WEBP thumbnail'), { target: { files: [file] } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    const [endpoint, body, config] = mockedAxios.patch.mock.calls[1];
    expect(endpoint).toBe('other/videos/own-video/thumbnail');
    expect(((body as FormData).get('thumbnail') as File).name).toBe(file.name);
    expect(config).toEqual({ withCredentials: true });
    // La nova URL porta un paràmetre de versió perquè el navegador no reutilitzi la imatge antiga
    expect(screen.getByRole('img', { name: 'My video' }).getAttribute('src')).toMatch(
      /^development\/own-video\/thumbnail\.webp\?v=\d+$/
    );
    expect(defaultProps.onVideosChanged).toHaveBeenCalledTimes(1);
  });

  it('keeps the dialog open when the details save but the thumbnail fails', async () => {
    URL.createObjectURL = jest.fn(() => 'blob:new-thumbnail');
    URL.revokeObjectURL = jest.fn();
    mockedAxios.patch
      .mockResolvedValueOnce({ data: { id: 'own-video', title: 'New title', description: 'Old description' } })
      .mockRejectedValueOnce(new Error('Unsupported media type'));
    render(<ProfilePage {...defaultProps} />);

    await openVideoAction('Edit details');
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'New title' } });
    fireEvent.change(screen.getByLabelText('Choose a new WEBP thumbnail'), {
      target: { files: [new File(['webp'], 'cover.webp', { type: 'image/webp' })] },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The details were saved, but the thumbnail could not be updated. Please try again.'
    );
    expect(screen.getByRole('dialog', { name: 'Edit video details' })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'New thumbnail preview' })).toBeInTheDocument();
    expect(screen.getByText('New title')).toBeInTheDocument();
    expect(defaultProps.onVideosChanged).toHaveBeenCalledTimes(1);
  });

  it('does not upload the thumbnail when saving the details fails', async () => {
    URL.createObjectURL = jest.fn(() => 'blob:new-thumbnail');
    URL.revokeObjectURL = jest.fn();
    mockedAxios.patch.mockRejectedValueOnce(new Error('Forbidden'));
    render(<ProfilePage {...defaultProps} />);

    await openVideoAction('Edit details');
    fireEvent.change(screen.getByLabelText('Choose a new WEBP thumbnail'), {
      target: { files: [new File(['webp'], 'cover.webp', { type: 'image/webp' })] },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The video details could not be saved. Please try again.'
    );
    expect(mockedAxios.patch).toHaveBeenCalledTimes(1);
    expect(defaultProps.onVideosChanged).not.toHaveBeenCalled();
  });

  it('deletes an uploaded video after confirmation', async () => {
    mockedAxios.patch.mockResolvedValueOnce({ data: 'Video deleted successfully' });
    render(<ProfilePage {...defaultProps} />);

    await openVideoAction('Delete video');
    expect(screen.getByRole('dialog', { name: 'Delete video?' })).toHaveTextContent('“My video” will be removed');
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));

    expect(await screen.findByText('You haven’t uploaded any videos yet.')).toBeInTheDocument();
    expect(mockedAxios.patch).toHaveBeenCalledWith('other/videos/own-video', null, { withCredentials: true });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(defaultProps.onVideosChanged).toHaveBeenCalledTimes(1);
  });

  it('does not delete the video when the user cancels', async () => {
    render(<ProfilePage {...defaultProps} />);

    await openVideoAction('Delete video');
    fireEvent.keyDown(document, { key: 'Escape' });

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(mockedAxios.patch).not.toHaveBeenCalled();
    expect(screen.getByText('My video')).toBeInTheDocument();
  });

  it('opens the analytics page of an uploaded video from its menu', async () => {
    const onViewAnalytics = jest.fn();
    render(<ProfilePage {...defaultProps} onVideoClick={jest.fn()} onViewAnalytics={onViewAnalytics} />);

    fireEvent.click(await screen.findByRole('button', { name: 'More actions for My video' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'View analytics' }));

    expect(onViewAnalytics).toHaveBeenCalledWith(ownVideos[0]);
  });

  it('shows an error when the video cannot be deleted', async () => {
    mockedAxios.patch.mockRejectedValueOnce(new Error('Network error'));
    render(<ProfilePage {...defaultProps} />);

    await openVideoAction('Delete video');
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('The video could not be deleted. Please try again.');
    expect(screen.getByText('My video', { selector: 'h3' })).toBeInTheDocument();
  });
});
