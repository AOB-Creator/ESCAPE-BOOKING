/**
 * `server: false` → demo mode: data stays in the browser (localStorage).
 * `server: true` → the real backend (`/server`) at `apiUrl`; an empty `apiUrl`
 * means the same domain as the site (`/api/...`), as on the VPS.
 */
export const environment = {
  server: false,
  apiUrl: '',
};
