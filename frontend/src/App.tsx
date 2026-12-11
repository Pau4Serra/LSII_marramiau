import { useEffect, useState } from 'react';
import './App.css';
import Navbar from './components/Navbar';
import VideoGrid from './components/VideoGrid';
import NoSearchResults from './components/NoSearchResults';
import CategoryFilter from './components/CategoryFilter';
import LogoLoader from './components/LogoLoader';
import { useCategories } from './useCategories';
import { useAllVideos } from './useAllVideos';
import VideoPage from './pages/VideoPage';
import ProfilePage from './pages/ProfilePage';
import UploadPage from './pages/UploadPage';
import AnalyticsPage from './pages/AnalyticsPage';
import ChannelPage from './pages/ChannelPage';
import SubscriptionsPage from './pages/SubscriptionsPage';
import { getEnv } from './utils/Env';
import { getSavedProfile } from './utils/profileStorage';
import { getSavedTheme, saveTheme } from './utils/themeStorage';
import { LOGOUT_EVENT } from './utils/session';
import { User } from './types/user';
import axios from 'axios';

const THEME_STORAGE_KEY = 'protube-dark-mode';
const STARTUP_POLL_INTERVAL_MS = 200;
const STARTUP_RETRY_INTERVAL_MS = 1000;
const STARTUP_REQUEST_TIMEOUT_MS = 10000;

function HomePage({
  user,
  onLoginClick,
  darkMode,
  onToggleTheme,
  onSearch,
  onProfileClick,
  videos,
  loading,
  searchQuery,
  category,
  onCategoryChange,
}: {
  user: User | null;
  onLoginClick: () => void;
  darkMode: boolean;
  onToggleTheme: () => void;
  onSearch: (query: string) => void;
  onProfileClick: () => void;
  videos: ReturnType<typeof useAllVideos>['value'];
  loading: ReturnType<typeof useAllVideos>['loading'];
  searchQuery?: string;
  category: string | null;
  onCategoryChange: (category: string | null) => void;
}) {
  const categories = useCategories();
  const categoryLabel = categories.find((item) => item.code === category)?.label ?? category ?? undefined;
  // Si la cerca ha acabat i no ha retornat cap vídeo, es mostra l'estat buit en lloc de la graella
  const showNoResults =
    loading === 'success' && videos.length === 0 && (Boolean(searchQuery?.trim()) || Boolean(category));

  return (
    <>
      <Navbar
        user={user}
        onSearch={onSearch}
        onLoginClick={onLoginClick}
        darkMode={darkMode}
        onToggleTheme={onToggleTheme}
        onProfileClick={onProfileClick}
      />
      <main className="App-main">
        <CategoryFilter categories={categories} selected={category} onSelect={onCategoryChange} />
        {showNoResults ? (
          <NoSearchResults query={searchQuery} category={categoryLabel} />
        ) : (
          <VideoGrid
            videos={videos.length > 0 ? videos : undefined}
            loading={loading === 'loading'}
            onVideoClick={(video) => {
              window.history.pushState({}, '', `/videos/${video.id}`);
              window.dispatchEvent(new PopStateEvent('popstate'));
            }}
          />
        )}
      </main>
    </>
  );
}

function App() {
  const [path, setPath] = useState(window.location.pathname);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [darkMode, setDarkMode] = useState(() => localStorage.getItem(THEME_STORAGE_KEY) === 'true');
  const [startupReady, setStartupReady] = useState(false);
  const { value: videos, loading, searchQuery, searchVideos, category, filterByCategory } = useAllVideos(startupReady);

  useEffect(() => {
    localStorage.setItem(THEME_STORAGE_KEY, String(darkMode));
  }, [darkMode]);

  useEffect(() => {
    const handlePopState = () => setPath(window.location.pathname);
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();
    let timeoutId: ReturnType<typeof setTimeout> | undefined;

    const checkStartupStatus = async () => {
      let retryDelay = STARTUP_POLL_INTERVAL_MS;
      try {
        const response = await axios.get<{ ready: boolean }>(`${getEnv().API_BASE_URL}/startup/status`, {
          timeout: STARTUP_REQUEST_TIMEOUT_MS,
          signal: controller.signal,
        });
        if (cancelled) return;

        if (response.data.ready) {
          setStartupReady(true);
          return;
        }
      } catch (error) {
        if (cancelled) return;
        console.error('Could not check backend startup status.', error);
        retryDelay = STARTUP_RETRY_INTERVAL_MS;
      }

      // Un error transitori no ha d'aturar la comprovació i deixar el loader bloquejat.
      timeoutId = setTimeout(checkStartupStatus, retryDelay);
    };

    checkStartupStatus();
    return () => {
      cancelled = true;
      if (timeoutId !== undefined) clearTimeout(timeoutId);
      controller.abort();
    };
  }, []);

  useEffect(() => {
    const fetchCurrentUser = async () => {
      try {
        const response = await axios.get<User>(`${getEnv().API_BASE_URL}/users/me`, {
          withCredentials: true,
        });
        const savedTheme = getSavedTheme(response.data.id);
        if (savedTheme !== null) setDarkMode(savedTheme);
        const savedProfile = getSavedProfile(response.data.id);
        if (!savedProfile) {
          setCurrentUser(response.data);
          return;
        }

        // The backend owns channel and subscriber data; do not overwrite it with an older local profile.
        const restoredUser = { ...response.data, name: savedProfile.name, lastname: savedProfile.lastname };
        setCurrentUser(restoredUser);
        if (response.data.name !== savedProfile.name || (response.data.lastname ?? '') !== savedProfile.lastname) {
          try {
            const restored = await axios.patch<User>(
              `${getEnv().API_BASE_URL}/users/${response.data.id}`,
              { name: restoredUser.name, lastname: restoredUser.lastname ?? '' },
              { withCredentials: true }
            );
            setCurrentUser(restored.data);
          } catch (error) {
            console.error('Could not restore the saved profile to the account.', error);
          }
        }
      } catch {
        setCurrentUser(null);
      }
    };

    fetchCurrentUser();
  }, []);

  const handleLoginClick = () => {
    const form = document.createElement('form');
    form.method = 'POST';
    form.action = `${getEnv().API_BASE_URL}/auth/login`;
    document.body.appendChild(form);
    form.submit();
  };

  const handleSearch = (query: string) => {
    searchVideos(query);
    if (path !== '/') {
      window.history.pushState({}, '', '/');
      setPath('/');
    }
  };

  const handleProfileClick = () => {
    window.history.pushState({}, '', '/profile');
    setPath('/profile');
  };

  const handleUploadClick = () => {
    window.history.pushState({}, '', '/upload');
    setPath('/upload');
  };

  const handleVideoClick = (video: { id: string | number }) => {
    const videoPath = `/videos/${video.id}`;
    window.history.pushState({}, '', videoPath);
    setPath(videoPath);
  };

  const handleViewAnalytics = (video: { id: string | number }) => {
    const analyticsPath = `/videos/${video.id}/analytics`;
    window.history.pushState({}, '', analyticsPath);
    setPath(analyticsPath);
  };

  const handleVideoUploaded = () => {
    // Refresca el llistat de la portada perquè el vídeo nou aparegui a ProTube
    searchVideos();
    handleProfileClick();
  };

  const handleProfileUpdate = (updatedUser: User) => {
    setCurrentUser(updatedUser);
    if (updatedUser.channelName !== currentUser?.channelName) searchVideos(searchQuery);
  };

  useEffect(() => {
    // El menú de l'avatar tanca la sessió al backend i avisa amb aquest event
    const handleLogout = () => {
      setCurrentUser(null);
      window.history.pushState({}, '', '/');
      setPath('/');
    };
    window.addEventListener(LOGOUT_EVENT, handleLogout);
    return () => window.removeEventListener(LOGOUT_EVENT, handleLogout);
  }, []);

  const toggleTheme = () => {
    const nextDarkMode = !darkMode;
    setDarkMode(nextDarkMode);
    if (currentUser) saveTheme(currentUser.id, nextDarkMode);
  };
  const videoMatch = path.match(/^\/videos\/([^/]+)$/);
  const analyticsMatch = path.match(/^\/videos\/([^/]+)\/analytics$/);
  const channelMatch = path.match(/^\/channels\/([^/]+)$/);

  return (
    <div className={`App${darkMode ? ' App--dark' : ''}`}>
      {!startupReady ? (
        <main className="startup-loading" role="status" aria-label="Loading videos">
          <LogoLoader />
          <p>
            Loading videos, this may take a while
            <span className="startup-loading__dot" aria-hidden="true">
              .
            </span>
            <span className="startup-loading__dot" aria-hidden="true">
              .
            </span>
            <span className="startup-loading__dot" aria-hidden="true">
              .
            </span>
          </p>
        </main>
      ) : path === '/subscriptions' ? (
        <SubscriptionsPage
          user={currentUser}
          onLoginClick={handleLoginClick}
          darkMode={darkMode}
          onToggleTheme={toggleTheme}
          onSearch={handleSearch}
          onProfileClick={handleProfileClick}
        />
      ) : path === '/profile' ? (
        <ProfilePage
          user={currentUser}
          onProfileUpdate={handleProfileUpdate}
          onLoginClick={handleLoginClick}
          darkMode={darkMode}
          onToggleTheme={toggleTheme}
          onSearch={handleSearch}
          onProfileClick={handleProfileClick}
          onVideoClick={handleVideoClick}
          onUploadClick={handleUploadClick}
          onViewAnalytics={handleViewAnalytics}
          onVideosChanged={() => searchVideos()}
        />
      ) : path === '/upload' ? (
        <UploadPage
          user={currentUser}
          onLoginClick={handleLoginClick}
          onProfileClick={handleProfileClick}
          onSearch={handleSearch}
          darkMode={darkMode}
          onToggleTheme={toggleTheme}
          onUploaded={handleVideoUploaded}
        />
      ) : analyticsMatch ? (
        <AnalyticsPage
          videoId={analyticsMatch[1]}
          user={currentUser}
          onLoginClick={handleLoginClick}
          darkMode={darkMode}
          onToggleTheme={toggleTheme}
          onSearch={handleSearch}
          onProfileClick={handleProfileClick}
          onVideoClick={handleVideoClick}
        />
      ) : channelMatch ? (
        <ChannelPage
          channelId={channelMatch[1]}
          user={currentUser}
          onLoginClick={handleLoginClick}
          darkMode={darkMode}
          onToggleTheme={toggleTheme}
          onSearch={handleSearch}
          onProfileClick={handleProfileClick}
          onVideoClick={handleVideoClick}
        />
      ) : videoMatch ? (
        <VideoPage
          videoId={videoMatch[1]}
          user={currentUser}
          onLoginClick={handleLoginClick}
          darkMode={darkMode}
          onToggleTheme={toggleTheme}
          onSearch={handleSearch}
          onProfileClick={handleProfileClick}
          onVideosChanged={() => searchVideos()}
        />
      ) : (
        <HomePage
          user={currentUser}
          onLoginClick={handleLoginClick}
          darkMode={darkMode}
          onToggleTheme={toggleTheme}
          onSearch={handleSearch}
          onProfileClick={handleProfileClick}
          videos={videos}
          loading={loading}
          searchQuery={searchQuery}
          category={category}
          onCategoryChange={filterByCategory}
        />
      )}
    </div>
  );
}

export default App;
