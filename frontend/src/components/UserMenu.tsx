import { KeyboardEvent, useEffect, useRef, useState } from 'react';
import { User } from '../types/user';
import { channelPath, navigateTo } from '../utils/navigation';
import { logout } from '../utils/session';
import './UserMenu.css';

interface UserMenuProps {
  user: User;
  // Obre la pàgina de perfil, on es poden editar el nom i el nom del canal
  onEditProfile?: () => void;
}

const Avatar = ({ user, className }: { user: User; className: string }) =>
  user.pictureUrl ? (
    <img src={user.pictureUrl} alt={user.name || 'User avatar'} className={className} referrerPolicy="no-referrer" />
  ) : (
    <span className={`${className} navbar-avatar-placeholder`} aria-hidden="true" />
  );

// Menú desplegable de l'avatar de la navbar: veure el canal, editar el perfil o tancar la sessió
export default function UserMenu({ user, onEditProfile }: UserMenuProps) {
  const [open, setOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const close = (returnFocus = false) => {
    setOpen(false);
    setLogoutError('');
    if (returnFocus) toggleRef.current?.focus();
  };

  useEffect(() => {
    if (!open) return;
    // En obrir el menú, el focus va a la primera opció perquè es pugui fer servir amb el teclat
    menuRef.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
    const handleOutsideClick = (event: MouseEvent) => {
      if (containerRef.current?.contains(event.target as Node)) return;
      setOpen(false);
      setLogoutError('');
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [open]);

  const handleMenuKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      close(true);
      return;
    }
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const items = Array.from(menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? []);
    const current = items.indexOf(document.activeElement as HTMLElement);
    const next =
      event.key === 'Home'
        ? 0
        : event.key === 'End'
          ? items.length - 1
          : (current + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
    items[next]?.focus();
  };

  const handleViewChannel = () => {
    close();
    navigateTo(channelPath(user.id));
  };

  const handleEditProfile = () => {
    close();
    onEditProfile?.();
  };

  const handleLogout = async () => {
    setLoggingOut(true);
    setLogoutError('');
    try {
      await logout();
    } catch {
      setLogoutError('You could not be logged out. Please try again.');
    } finally {
      setLoggingOut(false);
    }
  };

  return (
    <div className="user-menu" ref={containerRef}>
      <button
        type="button"
        ref={toggleRef}
        className={`navbar-profile-btn${open ? ' navbar-profile-btn--open' : ''}`}
        aria-label="Open account menu"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => (open ? close() : setOpen(true))}
      >
        <Avatar user={user} className="navbar-avatar-img" />
      </button>
      {open && (
        <div className="user-menu-panel" role="menu" aria-label="Account" ref={menuRef} onKeyDown={handleMenuKeyDown}>
          <div className="user-menu-header">
            <Avatar user={user} className="user-menu-avatar" />
            <div className="user-menu-identity">
              <span className="user-menu-name">{user.name || user.channelName}</span>
              <span className="user-menu-channel">@{user.channelName}</span>
            </div>
          </div>
          <hr className="user-menu-divider" />
          <button type="button" role="menuitem" className="user-menu-item" onClick={handleViewChannel}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <rect x="3" y="5" width="18" height="14" rx="3" />
              <path d="m10 9 5 3-5 3z" />
            </svg>
            View channel
          </button>
          <button type="button" role="menuitem" className="user-menu-item" onClick={handleEditProfile}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M12 20h9" />
              <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
            </svg>
            Edit profile
          </button>
          <button
            type="button"
            role="menuitem"
            className="user-menu-item"
            onClick={() => {
              close();
              navigateTo('/subscriptions');
            }}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <rect x="3" y="7" width="18" height="14" rx="3" />
              <path d="M7 3h10M5 5h14m-4 7 4 3-4 3z" />
            </svg>
            Subscriptions
          </button>
          <hr className="user-menu-divider" />
          <button
            type="button"
            role="menuitem"
            className="user-menu-logout"
            onClick={handleLogout}
            disabled={loggingOut}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
              <path d="m16 17 5-5-5-5" />
              <path d="M21 12H9" />
            </svg>
            {loggingOut ? 'Logging out...' : 'Log out'}
          </button>
          {logoutError && (
            <p className="user-menu-error" role="alert">
              {logoutError}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
