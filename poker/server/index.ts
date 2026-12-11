import { handleRoom } from './room';

interface Env {
  DB?: D1Database;
  FRONTEND_ORIGIN?: string;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname !== '/api/room') return new Response(null, { status: 404 });

    const origin = request.headers.get('Origin');
    const allowedOrigin = origin && (origin === url.origin || origin === env.FRONTEND_ORIGIN);
    const headers = new Headers({ Vary: 'Origin' });
    if (allowedOrigin) headers.set('Access-Control-Allow-Origin', origin);

    if (origin && !allowedOrigin) return new Response(null, { status: 403, headers });
    if (request.method === 'OPTIONS') {
      headers.set('Access-Control-Allow-Methods', 'POST, OPTIONS');
      headers.set('Access-Control-Allow-Headers', 'Content-Type');
      return new Response(null, { status: 204, headers });
    }
    if (request.method !== 'POST') {
      headers.set('Allow', 'POST, OPTIONS');
      return new Response(null, { status: 405, headers });
    }

    const response = await handleRoom(request, env.DB);
    const result = new Response(response.body, response);
    headers.forEach((value, name) => result.headers.set(name, value));
    return result;
  },
};
