/**
 * Runs only for /assets/*, /fonts/* and /og/* (see run_worker_first in wrangler.jsonc).
 *
 * The site uses single-page-application fallback, so a request for a file that
 * no longer exists (a chunk from an earlier deploy) would get index.html with a
 * 200 and the year-long immutable header from _headers. Browsers and the service
 * worker would then cache that page as the script. A missing build file is a 404.
 */
interface Env {
  ASSETS: { fetch(request: Request): Promise<Response> };
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const res = await env.ASSETS.fetch(request);
    if (res.headers.get('content-type')?.startsWith('text/html')) {
      return new Response('Not found', { status: 404, headers: { 'cache-control': 'no-store' } });
    }
    return res;
  },
};
