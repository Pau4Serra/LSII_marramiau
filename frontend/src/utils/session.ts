import axios from 'axios';
import { getEnv } from './Env';

// Event que l'App escolta per esborrar l'usuari actual quan es tanca la sessió des de qualsevol pàgina
export const LOGOUT_EVENT = 'protube:logout';

// El backend invalida la sessió i esborra la cookie JSESSIONID (respon 204)
export const logout = async () => {
  await axios.post(`${getEnv().API_BASE_URL}/auth/logout`, null, { withCredentials: true });
  window.dispatchEvent(new Event(LOGOUT_EVENT));
};
