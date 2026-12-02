export interface Video {
  id: string | number;
  title: string;
  description?: string;
  thumbnail?: string;
  channelName?: string;
  viewsCount?: number | string;
  createdAt?: string;
  duration?: number | string;
}
