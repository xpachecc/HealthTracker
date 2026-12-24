// Runs only when no built file matches the address (plan 014, phase 1).
// A missing file must be a 404. If the app's page were sent instead, the phone's offline copy would store that page as a
// script and the app would stay blank (seen on the test copy right after publishing). Screens such as /today get the app.
interface Env {
  ASSETS: { fetch(request: Request): Promise<Response> };
}

const FILE = /\.[a-z0-9]+$/i;
const NO_STORE = { 'cache-control': 'no-store' };

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (request.method !== 'GET' && request.method !== 'HEAD') return new Response(null, { status: 405, headers: NO_STORE });
    // /api/ is kept for the sync service, so it never answers with the app.
    if (FILE.test(url.pathname) || /^\/api(\/|$)/.test(url.pathname)) {
      return new Response('Not found', { status: 404, headers: NO_STORE });
    }
    return env.ASSETS.fetch(new Request(new URL('/', url), request));
  },
};
