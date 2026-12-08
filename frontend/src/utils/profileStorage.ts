export interface SavedProfile {
  name: string;
  lastname: string;
  channelName?: string;
}

const PROFILE_STORAGE_KEY = 'protube-profile:';

export function getSavedProfile(userId: string): SavedProfile | null {
  const key = `${PROFILE_STORAGE_KEY}${userId}`;
  const savedProfile = localStorage.getItem(key);
  if (!savedProfile) return null;

  try {
    const parsed: unknown = JSON.parse(savedProfile);
    if (
      typeof parsed === 'object' &&
      parsed !== null &&
      'name' in parsed &&
      typeof parsed.name === 'string' &&
      'lastname' in parsed &&
      typeof parsed.lastname === 'string'
    ) {
      return {
        name: parsed.name,
        lastname: parsed.lastname,
        ...('channelName' in parsed && typeof parsed.channelName === 'string' && parsed.channelName.trim()
          ? { channelName: parsed.channelName }
          : {}),
      };
    }
  } catch {
    localStorage.removeItem(key);
  }

  return null;
}

export function saveProfile(userId: string, profile: SavedProfile): void {
  localStorage.setItem(`${PROFILE_STORAGE_KEY}${userId}`, JSON.stringify(profile));
}
