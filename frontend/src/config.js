const rawApiUrl = (import.meta.env.VITE_API_URL || 'http://localhost:5000/api').trim();
const rawSocketUrl = (import.meta.env.VITE_SOCKET_URL || 'http://localhost:5000').trim();

export const Config = {
  apiUrl: /^https?:\/\//i.test(rawApiUrl) ? rawApiUrl.replace(/\/+$/, '') : 'http://localhost:5000/api',
  socketUrl: /^https?:\/\//i.test(rawSocketUrl) ? rawSocketUrl.replace(/\/+$/, '') : 'http://localhost:5000',
};  