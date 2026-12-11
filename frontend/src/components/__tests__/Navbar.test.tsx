import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import Navbar from '../Navbar';
import { User } from '../../types/user';

describe('Navbar component', () => {
  it('renders branding, search bar and login button when user is not logged in', () => {
    render(<Navbar />);

    expect(screen.getByAltText('ProTube Logo')).toBeInTheDocument();
    expect(screen.getByText('ProTube')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('Search')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /search button/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /log in/i })).toBeInTheDocument();
    // Sense sessió no es mostra el cercle del perfil
    expect(screen.queryByLabelText('User avatar')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Open account menu' })).not.toBeInTheDocument();
    expect(document.querySelector('.navbar-avatar-placeholder')).not.toBeInTheDocument();
  });

  it('handles search input and form submission', () => {
    const handleSearch = jest.fn();
    render(<Navbar onSearch={handleSearch} />);

    const input = screen.getByLabelText('Search');
    fireEvent.change(input, { target: { value: 'cat videos' } });
    expect(input).toHaveValue('cat videos');

    const searchBtn = screen.getByRole('button', { name: /search button/i });
    fireEvent.click(searchBtn);
    expect(handleSearch).toHaveBeenCalledWith('cat videos');
  });

  it('handles login button click', () => {
    const handleLogin = jest.fn();
    render(<Navbar onLoginClick={handleLogin} />);

    const loginBtn = screen.getByRole('button', { name: /log in/i });
    fireEvent.click(loginBtn);
    expect(handleLogin).toHaveBeenCalledTimes(1);
  });

  it('shows a sun in light mode and switches theme when clicked', () => {
    const handleThemeToggle = jest.fn();
    const { rerender } = render(<Navbar onToggleTheme={handleThemeToggle} />);

    const lightModeButton = screen.getByRole('button', { name: 'Enable dark mode' });
    expect(lightModeButton.querySelector('svg')).toHaveAttribute('viewBox', '0 0 24 24');
    expect(lightModeButton.querySelector('circle')).toBeInTheDocument();
    fireEvent.click(lightModeButton);
    expect(handleThemeToggle).toHaveBeenCalledTimes(1);

    rerender(<Navbar darkMode onToggleTheme={handleThemeToggle} />);
    const darkModeButton = screen.getByRole('button', { name: 'Enable light mode' });
    expect(darkModeButton.querySelector('circle')).not.toBeInTheDocument();
    expect(darkModeButton.querySelector('path')).toBeInTheDocument();
    fireEvent.click(darkModeButton);
    expect(handleThemeToggle).toHaveBeenCalledTimes(2);
  });

  it('renders user profile avatar image and hides login button when user is logged in with picture', () => {
    const mockUser: User = {
      id: '123',
      name: 'John Doe',
      channelName: 'John Channel',
      subscribers: 0,
      email: 'john@example.com',
      pictureUrl: 'https://example.com/avatar.jpg',
    };

    render(<Navbar user={mockUser} />);

    expect(screen.queryByRole('button', { name: /log in/i })).not.toBeInTheDocument();
    const avatarImg = screen.getByAltText('John Doe');
    expect(avatarImg).toBeInTheDocument();
    expect(avatarImg).toHaveAttribute('src', 'https://example.com/avatar.jpg');
    expect(avatarImg).toHaveAttribute('referrerPolicy', 'no-referrer');
  });

  it('opens the account menu and goes to the profile from Edit profile', () => {
    const handleProfileClick = jest.fn();
    const mockUser: User = {
      id: '123',
      name: 'John',
      channelName: 'John Channel',
      subscribers: 0,
      email: 'john@example.com',
      pictureUrl: 'https://example.com/avatar.jpg',
    };

    render(<Navbar user={mockUser} onProfileClick={handleProfileClick} />);

    // Clicar l'avatar ja no obre el perfil directament: obre el menú
    fireEvent.click(screen.getByRole('button', { name: 'Open account menu' }));
    expect(handleProfileClick).not.toHaveBeenCalled();
    expect(screen.getByRole('menu', { name: 'Account' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('menuitem', { name: 'Edit profile' }));
    expect(handleProfileClick).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('renders avatar placeholder and hides login button when user has no pictureUrl', () => {
    const mockUser: User = {
      id: '456',
      name: 'Jane Doe',
      channelName: 'Jane Channel',
      subscribers: 0,
      email: 'jane@example.com',
    };

    render(<Navbar user={mockUser} />);

    expect(screen.queryByRole('button', { name: /log in/i })).not.toBeInTheDocument();
    const profileButton = screen.getByRole('button', { name: 'Open account menu' });
    expect(profileButton.querySelector('.navbar-avatar-placeholder')).toBeInTheDocument();
  });

  it('hides the Upload video button when the user is not logged in', () => {
    render(<Navbar />);

    expect(screen.queryByRole('button', { name: 'Upload' })).not.toBeInTheDocument();
  });

  it('shows the Upload video button between the search bar and the theme toggle and opens the upload page', () => {
    const mockUser: User = {
      id: '123',
      name: 'John',
      channelName: 'John Channel',
      subscribers: 0,
      email: 'john@example.com',
    };
    const handlePopState = jest.fn();
    window.addEventListener('popstate', handlePopState);
    window.history.pushState({}, '', '/');

    render(<Navbar user={mockUser} />);

    const uploadButton = screen.getByRole('button', { name: 'Upload' });
    expect(uploadButton).toHaveTextContent('Upload');
    // Ha d'anar just abans del toggle de tema, a la part dreta de la navbar
    expect(uploadButton.nextElementSibling).toBe(screen.getByRole('button', { name: 'Enable dark mode' }));

    fireEvent.click(uploadButton);
    expect(window.location.pathname).toBe('/upload');
    expect(handlePopState).toHaveBeenCalledTimes(1);

    window.removeEventListener('popstate', handlePopState);
    window.history.pushState({}, '', '/');
  });
});
