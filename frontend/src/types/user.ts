export interface User {
  id: string;
  googleSubject?: string;
  email: string;
  name: string | null;
  lastname?: string | null;
  channelName: string;
  subscribers: number;
  pictureUrl?: string | null;
  dark_mode?: boolean;
}

export interface PublicUser {
  id: string;
  channelName: string;
  pictureUrl?: string | null;
  subscribers: number;
}
