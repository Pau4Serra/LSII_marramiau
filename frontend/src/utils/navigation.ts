// Navegació sense router: actualitza la URL i avisa l'App perquè re-renderitzi la pàgina
export const navigateTo = (path: string) => {
  window.history.pushState({}, '', path);
  window.dispatchEvent(new PopStateEvent('popstate'));
};

export const channelPath = (channelId: string | number) => `/channels/${channelId}`;
