import app from '../server/index.js';

// Vercel rewrites every /api/* request to this function and moves the
// original path into the __path query parameter. Restore it before handing
// the request to Express so its routes (e.g. /api/health) keep working.
export default function handler(req, res) {
  try {
    const url = new URL(req.url || '/', 'http://localhost');
    const apiRoot = ['/api', '/api/', '/api/index', '/api/index.js'].includes(url.pathname);
    if (apiRoot && url.searchParams.has('__path')) {
      const originalPath = (url.searchParams.get('__path') || '').replace(/^\/+/, '');
      url.searchParams.delete('__path');
      const query = url.searchParams.toString();
      req.url = `/api/${originalPath}${query ? `?${query}` : ''}`;
    }
  } catch {
    // Let Express handle malformed URLs.
  }
  return app(req, res);
}
