import { useEffect, useState } from 'react';
import axios from 'axios';
import { getEnv } from './utils/Env';
import { Category } from './types/category';

interface VideoWithCategories {
  categories?: unknown;
}

const isCategory = (item: unknown): item is Category =>
  typeof (item as Category)?.code === 'string' && typeof (item as Category)?.label === 'string';

/**
 * Carrega les categories del backend (GET /categories) i només retorna les que tenen
 * almenys un vídeo associat, segons el llistat complet de vídeos (GET /videos).
 * Si alguna petició falla, retorna una llista buida i no es mostra el filtre.
 */
export function useCategories() {
  const [categories, setCategories] = useState<Category[]>([]);

  useEffect(() => {
    let active = true;
    const fetchCategories = async () => {
      try {
        const [categoriesResponse, videosResponse] = await Promise.all([
          axios.get<Category[]>(`${getEnv().API_BASE_URL}/categories`),
          axios.get<VideoWithCategories[]>(`${getEnv().API_BASE_URL}/videos`),
        ]);
        if (!active) return;

        const allCategories: unknown = categoriesResponse?.data;
        const videos: unknown = videosResponse?.data;
        // Codis de categoria (p. ex. "MUSIC") que apareixen en algun vídeo
        const usedCodes = new Set<string>();
        if (Array.isArray(videos)) {
          videos.forEach((video: VideoWithCategories) => {
            if (Array.isArray(video?.categories)) {
              video.categories.forEach((code) => {
                if (typeof code === 'string') usedCodes.add(code);
              });
            }
          });
        }

        setCategories(
          Array.isArray(allCategories)
            ? allCategories.filter((item): item is Category => isCategory(item) && usedCodes.has(item.code))
            : []
        );
      } catch {
        if (active) setCategories([]);
      }
    };

    fetchCategories();
    return () => {
      active = false;
    };
  }, []);

  return categories;
}
