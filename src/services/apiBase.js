// Single source of truth for the backend base URL.
// Production uses /api on this site's own address (vercel.json passes it to the
// server), so the login cookie goes with every call, photo and PDF by itself.
// In dev the Vite proxy does the same (vite.config.js).
export const API_BASE = import.meta.env.VITE_API_BASE_URL || '/api';

// The server's own address, only for the few slow AI calls: see slowCall in authApi.js.
export const API_DIRECT = import.meta.env.VITE_API_DIRECT_URL || API_BASE;
