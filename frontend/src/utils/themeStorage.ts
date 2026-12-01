const ACCOUNT_THEME_STORAGE_KEY = 'protube-account-dark-mode:';

export function getSavedTheme(userId: string): boolean | null {
  const savedTheme = localStorage.getItem(`${ACCOUNT_THEME_STORAGE_KEY}${userId}`);
  if (savedTheme === 'true') return true;
  if (savedTheme === 'false') return false;
  return null;
}

export function saveTheme(userId: string, darkMode: boolean): void {
  localStorage.setItem(`${ACCOUNT_THEME_STORAGE_KEY}${userId}`, String(darkMode));
}
