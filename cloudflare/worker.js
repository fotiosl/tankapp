// Runs the functions in api/ on Cloudflare Workers, which pass a Request instead of req and res.
import geocode from '../api/geocode.js';
import stations from '../api/stations.js';

/** @type {Record<string, typeof geocode>} */
const ROUTES = { '/api/geocode': geocode, '/api/stations': stations };

/** @param {Request} request @param {URL} url */
function toApiRequest(request, url) {
  const headers = Object.fromEntries(request.headers);
  // Only Cloudflare can set this header; the forwarded ones could come from the visitor.
  headers['x-forwarded-for'] = request.headers.get('cf-connecting-ip') ?? '';
  return { method: request.method, query: Object.fromEntries(url.searchParams), headers };
}

function createApiResponse() {
  const headers = new Headers();
  let status = 200;
  let body = /** @type {string | null} */ (null);
  const res = {
    /** @param {string} name @param {string} value */
    setHeader: (name, value) => headers.set(name, value),
    /** @param {number} code */
    status(code) {
      status = code;
      return res;
    },
    /** @param {unknown} data */
    json(data) {
      headers.set('Content-Type', 'application/json; charset=utf-8');
      body = JSON.stringify(data);
      return res;
    },
    end: () => res,
  };
  const toResponse = () => {
    // `s-maxage` and `stale-while-revalidate` are meant for Vercel's cache, which removes them.
    // Here they would reach the browser, which could then show fuel prices that are minutes old.
    if (headers.get('Cache-Control')?.includes('s-maxage')) {
      headers.set('Cache-Control', 'public, max-age=0, must-revalidate');
    }
    return new Response(body, { status, headers });
  };
  return { res, toResponse };
}

export default {
  /** @param {Request} request */
  async fetch(request) {
    const url = new URL(request.url);
    const handler = ROUTES[url.pathname];
    if (!handler) return Response.json({ ok: false, message: 'Nicht gefunden.' }, { status: 404 });
    const { res, toResponse } = createApiResponse();
    await handler(toApiRequest(request, url), res);
    return toResponse();
  },
};
