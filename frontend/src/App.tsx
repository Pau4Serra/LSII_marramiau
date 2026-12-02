import { useEffect, useState } from 'react';
import './App.css';
import Navbar from './components/Navbar';
import VideoGrid from './components/VideoGrid';
import NoSearchResults from './components/NoSearchResults';
import { useAllVideos } from './useAllVideos';
import VideoPage from './pages/VideoPage';
import ProfilePage from './pages/ProfilePage';
import UploadPage from './pages/UploadPage';
import { getEnv } from './utils/Env';
import { getSavedProfile } from './utils/profileStorage';
import { getSavedTheme, saveTheme } from './utils/themeStorage';
import { User } from './types/user';
import axios from 'axios';

const THEME_STORAGE_KEY = 'protube-dark-mode';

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
}) {
  // Si la cerca ha acabat i no ha retornat cap vídeo, es mostra l'estat buit en lloc de la graella
  const showNoResults = loading === 'success' && videos.length === 0 && Boolean(searchQuery?.trim());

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
        {showNoResults ? (
          <NoSearchResults query={searchQuery} />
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
  const { value: videos, loading, searchQuery, searchVideos } = useAllVideos();

  useEffect(() => {
    localStorage.setItem(THEME_STORAGE_KEY, String(darkMode));
  }, [darkMode]);

  useEffect(() => {
    const handlePopState = () => setPath(window.location.pathname);
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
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

        const restoredUser = { ...response.data, ...savedProfile };
        setCurrentUser(restoredUser);
        if (response.data.name !== savedProfile.name || (response.data.lastname ?? '') !== savedProfile.lastname) {
          try {
            const restored = await axios.patch<User>(
              `${getEnv().API_BASE_URL}/users/${response.data.id}`,
              restoredUser,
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

  const handleVideoUploaded = () => {
    // Refresca el llistat de la portada perquè el vídeo nou aparegui a ProTube
    searchVideos();
    handleProfileClick();
  };

  const handleProfileUpdate = (updatedUser: User) => setCurrentUser(updatedUser);

  const handleLogout = () => {
    setCurrentUser(null);
    window.history.pushState({}, '', '/');
    setPath('/');
  };

  const toggleTheme = () => {
    const nextDarkMode = !darkMode;
    setDarkMode(nextDarkMode);
    if (currentUser) saveTheme(currentUser.id, nextDarkMode);
  };
  const videoMatch = path.match(/^\/videos\/([^/]+)$/);

  return (
    <div className={`App${darkMode ? ' App--dark' : ''}`}>
      {path === '/profile' ? (
        <ProfilePage
          user={currentUser}
          onProfileUpdate={handleProfileUpdate}
          onLoginClick={handleLoginClick}
          darkMode={darkMode}
          onToggleTheme={toggleTheme}
          onSearch={handleSearch}
          onProfileClick={handleProfileClick}
          onLogout={handleLogout}
          onVideoClick={handleVideoClick}
          onUploadClick={handleUploadClick}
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
        />
      )}
    </div>
  );
}

export default App;
