export interface Video {
  id: string | number;
  title: string;
  description?: string;
  thumbnail?: string;
  channelName?: string;
  viewsCount?: number | string;
  createdAt?: string;
  duration?: number | string;
  // Codis de categoria del backend (p. ex. "MUSIC")
  categories?: string[];
  tags?: string[];
}
