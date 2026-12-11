import { useEffect, useState, useCallback, useRef } from 'react';
import axios, { AxiosError } from 'axios';
import { getEnv } from './utils/Env';
import { Video } from './types/video';
import { shuffleVideos } from './utils/videoOrder';

type LoadingState = 'loading' | 'success' | 'error' | 'idle';

// URL base per a les peticions de vídeos a l'API
const ALL_VIDEOS_URL = `${getEnv().API_BASE_URL}/videos`;

// Estructura de les dades del vídeo retornades pel backend
interface ApiVideo {
  id: string | number;
  title: string;
  description?: string;
  tags?: string[];
  thumbnail?: string;
  channelId?: string;
  channelName?: string;
  viewsCount?: number | string;
  uploadDate?: string;
  duration?: number | string;
  categories?: string[];
}

interface SearchableVideo extends Video {
  description?: string;
  tags?: string[];
  categories?: string[];
}

/**
 * Normalitza el llistat de vídeos rebut de l'API per adaptar-lo al tipus Video del frontend.
 */
const normalizeVideos = (data: (string | ApiVideo)[]): SearchableVideo[] => {
  return data.map((item: string | ApiVideo, idx: number) => {
    if (typeof item === 'string') {
      return { id: idx, title: item };
    }

    return {
      id: item.id,
      title: item.title,
      description: item.description,
      tags: item.tags,
      thumbnail: item.thumbnail,
      channelId: item.channelId,
      channelName: item.channelName,
      viewsCount: item.viewsCount,
      createdAt: item.uploadDate,
      duration: item.duration,
      categories: item.categories,
    };
  });
};

/**
 * Hook personalitzat per obtenir i filtrar vídeos.
 * Permet carregar tots els vídeos per defecte o buscar-ne mitjançant una consulta de text.
 */
export function useAllVideos(enabled = true) {
  const [value, setValue] = useState<Video[]>([]);
  const [message, setMessage] = useState<string>('Loading...');
  const [loading, setLoading] = useState<LoadingState>('idle');
  // Últim terme de cerca enviat (buit si es mostren tots els vídeos)
  const [searchQuery, setSearchQuery] = useState<string>('');
  // Categoria seleccionada (codi del backend, p. ex. "MUSIC"); null si no n'hi ha cap
  const [category, setCategory] = useState<string | null>(null);
  // Valors actuals per combinar cerca i categoria sense recrear les funcions
  const queryRef = useRef('');
  const categoryRef = useRef<string | null>(null);
  // Només s'aplica la resposta de l'última petició (evita respostes desordenades)
  const requestIdRef = useRef(0);

  // Carrega els vídeos combinant el terme de cerca i la categoria seleccionada
  const loadVideos = useCallback(async (query: string, selectedCategory: string | null) => {
    const requestId = ++requestIdRef.current;
    try {
      setLoading('loading');
      const url = selectedCategory
        ? `${ALL_VIDEOS_URL}?category=${encodeURIComponent(selectedCategory)}`
        : ALL_VIDEOS_URL;

      const response = await axios.get(url);
      if (requestId !== requestIdRef.current) return;
      if (response.status === 200 && Array.isArray(response.data)) {
        const allVideos = normalizeVideos(response.data);
        const normalizedQuery = query.toLocaleLowerCase();
        const videos = normalizedQuery
          ? allVideos.filter((video) =>
              [video.title, video.description, ...(video.tags ?? []), ...(video.categories ?? [])].some((field) =>
                field?.toLocaleLowerCase().includes(normalizedQuery)
              )
            )
          : allVideos;
        // Sense cerca, l'ordre és aleatori però estable durant la sessió (el backend no garanteix cap ordre);
        // amb cerca es manté l'ordre de resultats del backend
        setValue(query ? videos : shuffleVideos(videos));
      }
      setLoading('success');
    } catch (error: unknown) {
      if (requestId !== requestIdRef.current) return;
      setLoading('error');
      setMessage('Error fetching videos: ' + (error as AxiosError).message);
    }
  }, []);

  // Cerca per text (o tots els vídeos si `query` és buit), mantenint la categoria seleccionada
  const fetchVideos = useCallback(
    async (query?: string) => {
      const trimmedQuery = query?.trim() ?? '';
      queryRef.current = trimmedQuery;
      setSearchQuery(trimmedQuery);
      await loadVideos(trimmedQuery, categoryRef.current);
    },
    [loadVideos]
  );

  // Selecciona una categoria (o cap amb null), mantenint el terme de cerca actual
  const filterByCategory = useCallback(
    async (selectedCategory: string | null) => {
      categoryRef.current = selectedCategory;
      setCategory(selectedCategory);
      await loadVideos(queryRef.current, selectedCategory);
    },
    [loadVideos]
  );

  // Càrrega inicial de vídeos en muntar el component
  useEffect(() => {
    if (!enabled) return;
    fetchVideos();
  }, [enabled, fetchVideos]);

  return {
    value,
    message,
    loading,
    searchQuery,
    searchVideos: fetchVideos,
    category,
    filterByCategory,
  };
}
