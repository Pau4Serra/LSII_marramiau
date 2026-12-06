import { Video } from '../types/video';

// Llavor aleatòria generada un cop per càrrega de la pàgina: l'ordre es manté mentre es navega
const SESSION_SEED = Math.floor(Math.random() * 0x100000000);

export const getSessionSeed = () => SESSION_SEED;

// Hash determinista (FNV-1a de 32 bits) d'un text combinat amb la llavor
const hashWithSeed = (text: string, seed: number) => {
  let hash = (0x811c9dc5 ^ seed) >>> 0;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  // Barreja final perquè ids semblants ("1", "2"...) no quedin en ordre
  hash ^= hash >>> 16;
  hash = Math.imul(hash, 0x85ebca6b) >>> 0;
  hash ^= hash >>> 13;
  return hash >>> 0;
};

/**
 * Barreja els vídeos de manera aleatòria però estable: amb la mateixa llavor, cada vídeo
 * ocupa sempre la mateixa posició relativa, encara que la llista es torni a demanar
 * (p. ex. després de donar like) o el backend la retorni en un altre ordre.
 */
export const shuffleVideos = <T extends Pick<Video, 'id'>>(videos: T[], seed: number = SESSION_SEED): T[] =>
  videos
    .map((video) => ({ video, key: hashWithSeed(String(video.id), seed) }))
    .sort((a, b) => a.key - b.key || String(a.video.id).localeCompare(String(b.video.id)))
    .map(({ video }) => video);

/**
 * Recomanacions per al reproductor: primer vídeos que comparteixen alguna categoria amb
 * l'actual (sense incloure'l) i, si no n'hi ha prou, s'omple amb la resta en ordre aleatori.
 */
export const getRecommendations = (
  videos: Video[],
  currentVideoId: string | number,
  currentCategories: string[] = [],
  limit = 20,
  seed: number = SESSION_SEED
): Video[] => {
  const currentId = String(currentVideoId);
  const categories = new Set(currentCategories);
  // La llavor depèn del vídeo actual perquè cada vídeo tingui les seves recomanacions
  const videoSeed = hashWithSeed(currentId, seed);
  const candidates = shuffleVideos(
    videos.filter((candidate) => String(candidate.id) !== currentId),
    videoSeed
  );

  const sameCategory = candidates.filter((candidate) =>
    (candidate.categories ?? []).some((category) => categories.has(category))
  );
  const others = candidates.filter((candidate) => !sameCategory.includes(candidate));

  return [...sameCategory, ...others].slice(0, limit);
};
