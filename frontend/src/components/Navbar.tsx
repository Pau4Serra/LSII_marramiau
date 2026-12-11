import { useState } from 'react';
import { User } from '../types/user';
import UserMenu from './UserMenu';
import { navigateTo } from '../utils/navigation';
import './Navbar.css';

interface NavbarProps {
  user?: User | null;
  onSearch?: (query: string) => void;
  onLoginClick?: () => void;
  // Obre la pàgina de perfil des de l'opció "Edit profile" del menú de l'avatar
  onProfileClick?: () => void;
  darkMode?: boolean;
  onToggleTheme?: () => void;
}

export const Navbar = ({
  user,
  onSearch,
  onLoginClick,
  onProfileClick,
  darkMode = false,
  onToggleTheme,
}: NavbarProps) => {
  const [query, setQuery] = useState('');

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (onSearch) {
      onSearch(query);
    }
  };

  return (
    <header className="navbar-header">
      <div className="navbar-container">
        {/* Left: Brand Logo & Name */}
        <div className="navbar-brand">
          <a href="/" className="navbar-logo-link">
            <img src="/protube-logo-no-bg.png" alt="ProTube Logo" className="navbar-logo" />
            <span className="navbar-brand-name">ProTube</span>
          </a>
        </div>

        {/* Center: Search Bar (expands responsively) */}
        <form className="navbar-search-form" onSubmit={handleSearchSubmit}>
          <div className="navbar-search-wrapper">
            <input
              type="text"
              className="navbar-search-input"
              placeholder="Search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label="Search"
            />
            <button type="submit" className="navbar-search-btn" aria-label="Search button">
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="search-icon"
              >
                <circle cx="11" cy="11" r="8" />
                <line x1="21" y1="21" x2="16.65" y2="16.65" />
              </svg>
            </button>
          </div>
        </form>

        {/* Right: Auth / Profile */}
        <div className="navbar-right">
          {/* Botó de pujar vídeo, només amb sessió iniciada (com el "Create" de YouTube).
              Es diu "Upload" perquè no es confongui amb el botó "Upload video" de les pàgines */}
          {user && (
            <button
              type="button"
              className="navbar-upload-btn"
              aria-label="Upload"
              title="Upload video"
              onClick={() => navigateTo('/upload')}
            >
              <svg className="navbar-upload-icon" viewBox="0 0 24 24" aria-hidden="true">
                <rect x="2.5" y="6" width="13" height="12" rx="2.5" />
                <path d="m15.5 10.5 5.2-3v9l-5.2-3" />
                <path d="M9 9.5v5M6.5 12h5" />
              </svg>
              <span className="navbar-upload-label">Upload</span>
            </button>
          )}
          <button
            type="button"
            className="navbar-theme-toggle"
            aria-label={darkMode ? 'Enable light mode' : 'Enable dark mode'}
            aria-pressed={darkMode}
            onClick={onToggleTheme}
          >
            {darkMode ? (
              <svg className="navbar-theme-icon" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M20.9 13A8.5 8.5 0 0 1 11 3.1 8.5 8.5 0 1 0 20.9 13Z" />
              </svg>
            ) : (
              <svg className="navbar-theme-icon" viewBox="0 0 24 24" aria-hidden="true">
                <circle cx="12" cy="12" r="4" />
                <path d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42" />
              </svg>
            )}
          </button>
          {/* Sense sessió només es mostra el botó d'iniciar sessió, sense el cercle del perfil */}
          {user ? (
            <UserMenu user={user} onEditProfile={onProfileClick} />
          ) : (
            <button type="button" className="navbar-login-btn" onClick={onLoginClick}>
              Log in
            </button>
          )}
        </div>
      </div>
    </header>
  );
};

export default Navbar;
