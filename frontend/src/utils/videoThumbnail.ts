import axios from 'axios';
import { getEnv } from './Env';

// El backend només accepta miniatures WEBP (PATCH /videos/{id}/thumbnail, multipart)
export const THUMBNAIL_TYPE = 'image/webp';

// Converteix una ruta de media relativa (/media/...) en una URL absoluta del servidor de media
export const resolveMediaUrl = (url: string) => {
  if (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('blob:')) return url;
  return `${getEnv().MEDIA_BASE_URL}${url.replace(/^\/media/, '')}`;
};

// La URL de la miniatura no canvia en substituir-la: hi afegim un paràmetre perquè el navegador no mostri la imatge antiga
export const withCacheBuster = (url: string, stamp: number = Date.now()) => {
  const base = url.replace(/([?&])v=\d+(&|$)/, (_match, prefix: string, suffix: string) => (suffix ? prefix : ''));
  return `${base}${base.includes('?') ? '&' : '?'}v=${stamp}`;
};

// Substitueix la miniatura d'un vídeo propi i retorna la nova URL (amb cache buster)
export const updateVideoThumbnail = async (videoId: string | number, thumbnail: File, currentUrl?: string) => {
  const formData = new FormData();
  formData.append('thumbnail', thumbnail, thumbnail.name || 'thumbnail.webp');
  const response = await axios.patch<{ thumbnail?: string }>(
    `${getEnv().API_BASE_URL}/videos/${videoId}/thumbnail`,
    formData,
    { withCredentials: true }
  );
  const url = response.data?.thumbnail ?? currentUrl;
  return url ? withCacheBuster(url) : undefined;
};
