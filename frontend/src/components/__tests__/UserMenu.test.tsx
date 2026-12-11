import axios from 'axios';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import UserMenu from '../UserMenu';
import { LOGOUT_EVENT } from '../../utils/session';
import { User } from '../../types/user';

jest.mock('axios');
const mockedAxios = axios as jest.Mocked<typeof axios>;

const user: User = {
  id: 'user-1',
  name: 'Taylor',
  email: 'taylor@example.com',
  channelName: 'Taylor Channel',
  subscribers: 0,
  pictureUrl: 'https://example.com/taylor.png',
};

const openMenu = () => fireEvent.click(screen.getByRole('button', { name: 'Open account menu' }));

describe('UserMenu', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    window.history.pushState({}, '', '/');
  });

  it('is closed until the avatar is clicked, then shows the user and the account options', () => {
    render(<UserMenu user={user} />);

    const toggle = screen.getByRole('button', { name: 'Open account menu' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();

    openMenu();

    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('menu', { name: 'Account' })).toBeInTheDocument();
    expect(screen.getByText('Taylor')).toBeInTheDocument();
    expect(screen.getByText('@Taylor Channel')).toBeInTheDocument();
    expect(screen.getAllByRole('menuitem').map((item) => item.textContent)).toEqual([
      'View channel',
      'Edit profile',
      'Subscriptions',
      'Log out',
    ]);
    expect(screen.getByRole('menuitem', { name: 'View channel' })).toHaveFocus();
  });

  it('goes to the user channel page from View channel', () => {
    const onPopState = jest.fn();
    window.addEventListener('popstate', onPopState);
    render(<UserMenu user={user} />);

    openMenu();
    fireEvent.click(screen.getByRole('menuitem', { name: 'View channel' }));

    expect(window.location.pathname).toBe('/channels/user-1');
    expect(onPopState).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    window.removeEventListener('popstate', onPopState);
  });

  it('opens the profile page from Edit profile', () => {
    const onEditProfile = jest.fn();
    render(<UserMenu user={user} onEditProfile={onEditProfile} />);

    openMenu();
    fireEvent.click(screen.getByRole('menuitem', { name: 'Edit profile' }));

    expect(onEditProfile).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('logs out through the backend and tells the app', async () => {
    mockedAxios.post.mockResolvedValueOnce({ status: 204 });
    const onLogout = jest.fn();
    window.addEventListener(LOGOUT_EVENT, onLogout);
    render(<UserMenu user={user} />);

    openMenu();
    fireEvent.click(screen.getByRole('menuitem', { name: 'Log out' }));

    await waitFor(() => expect(onLogout).toHaveBeenCalledTimes(1));
    expect(mockedAxios.post).toHaveBeenCalledWith('other/auth/logout', null, { withCredentials: true });
    window.removeEventListener(LOGOUT_EVENT, onLogout);
  });

  it('shows an error and keeps the session when logout fails', async () => {
    mockedAxios.post.mockRejectedValueOnce(new Error('Network error'));
    const onLogout = jest.fn();
    window.addEventListener(LOGOUT_EVENT, onLogout);
    render(<UserMenu user={user} />);

    openMenu();
    fireEvent.click(screen.getByRole('menuitem', { name: 'Log out' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('You could not be logged out. Please try again.');
    expect(onLogout).not.toHaveBeenCalled();
    expect(screen.getByRole('menuitem', { name: 'Log out' })).toBeEnabled();
    window.removeEventListener(LOGOUT_EVENT, onLogout);
  });

  it('closes with Escape and returns focus to the avatar', () => {
    render(<UserMenu user={user} />);

    openMenu();
    fireEvent.keyDown(screen.getByRole('menu'), { key: 'Escape' });

    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Open account menu' })).toHaveFocus();
  });

  it('closes when clicking outside', () => {
    render(
      <div>
        <p>Outside</p>
        <UserMenu user={user} />
      </div>
    );

    openMenu();
    fireEvent.mouseDown(screen.getByText('Outside'));

    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('moves between options with the arrow keys', () => {
    render(<UserMenu user={user} />);

    openMenu();
    const menu = screen.getByRole('menu');
    fireEvent.keyDown(menu, { key: 'ArrowDown' });
    expect(screen.getByRole('menuitem', { name: 'Edit profile' })).toHaveFocus();
    fireEvent.keyDown(menu, { key: 'ArrowDown' });
    expect(screen.getByRole('menuitem', { name: 'Subscriptions' })).toHaveFocus();
    fireEvent.keyDown(menu, { key: 'ArrowDown' });
    expect(screen.getByRole('menuitem', { name: 'Log out' })).toHaveFocus();
    fireEvent.keyDown(menu, { key: 'ArrowDown' });
    expect(screen.getByRole('menuitem', { name: 'View channel' })).toHaveFocus();
    fireEvent.keyDown(menu, { key: 'ArrowUp' });
    expect(screen.getByRole('menuitem', { name: 'Log out' })).toHaveFocus();
  });

  it('opens the subscriptions page and closes the account menu', () => {
    render(<UserMenu user={user} />);
    openMenu();
    fireEvent.click(screen.getByRole('menuitem', { name: 'Subscriptions' }));
    expect(window.location.pathname).toBe('/subscriptions');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('uses the channel name and a placeholder when the user has no name or picture', () => {
    render(<UserMenu user={{ ...user, name: null, pictureUrl: null }} />);

    openMenu();

    expect(screen.getByText('Taylor Channel')).toBeInTheDocument();
    expect(document.querySelectorAll('.navbar-avatar-placeholder')).toHaveLength(2);
  });
});
