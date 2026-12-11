export type VideoStatus = 'PENDING' | 'ACTIVE' | 'REMOVED';

// Resum d'un vídeo propi (GET /users/me/video-analytics)
export interface VideoAnalyticsSummary {
  id: string;
  title: string;
  thumbnail?: string;
  uploadDate?: string;
  status: VideoStatus;
  viewsCount: number;
  likeCount: number;
  commentCount: number;
}

export interface DailyViewsPoint {
  date: string;
  views: number;
}

// Visites diàries (GET /users/me/video-analytics/{videoId}/views)
export interface VideoViewsResponse {
  videoId: string;
  trackingStartedAt?: string;
  timezone: string;
  points: DailyViewsPoint[];
}

export interface DailyLikesPoint {
  date: string;
  likes: number;
}

// Likes diaris (GET /users/me/video-analytics/{videoId}/likes)
export interface VideoLikesResponse {
  videoId: string;
  timezone: string;
  points: DailyLikesPoint[];
}

export interface ChartPoint {
  date: string;
  value: number;
}
