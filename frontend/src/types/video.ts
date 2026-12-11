export interface Video {
  id: string | number;
  title: string;
  description?: string;
  thumbnail?: string;
  // Id de l'usuari propietari (canal), per enllaçar a /channels/{channelId}
  channelId?: string;
  channelName?: string;
  viewsCount?: number | string;
  createdAt?: string;
  uploadDate?: string;
  duration?: number | string;
  // Codis de categoria del backend (p. ex. "MUSIC")
  categories?: string[];
  tags?: string[];
}
