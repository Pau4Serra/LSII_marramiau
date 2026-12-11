import axios from 'axios';

// Mateixos límits que el backend (spring.servlet.multipart.max-file-size i columna title)
export const MAX_VIDEO_SIZE_BYTES = 100 * 1024 * 1024;
export const MAX_TITLE_LENGTH = 255;

export const TOO_LARGE_MESSAGE = 'This video is too large. The maximum size is 100 MB.';

export const uploadErrorMessage = (error: unknown) => {
  if (!axios.isAxiosError(error)) return 'Your video could not be uploaded. Please try again.';
  const status = error.response?.status;
  if (status === undefined) {
    // Sense resposta: no hi ha connexió o el servidor no respon
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return 'You are offline. Check your internet connection and try again.';
    }
    return 'Could not reach the server. Check your connection and try again.';
  }
  if (status === 401 || status === 403) return 'Your session has expired. Please log in again to upload videos.';
  if (status === 404) return 'Your account could not be found. Please log in again.';
  if (status === 413) return TOO_LARGE_MESSAGE;
  if (status === 415) return 'Only MP4 videos with a WEBP thumbnail can be uploaded.';
  if (status === 400) return 'Some video details are not valid. Please check the title, category and tags.';
  if (status === 503) return 'Video storage is not available right now. Please try again later.';
  if (status === 502 || status === 504) return 'The media server did not respond. Please try again later.';
  if (status >= 500) return 'Something went wrong on the server while saving your video. Please try again later.';
  return 'Your video could not be uploaded. Please try again.';
};
