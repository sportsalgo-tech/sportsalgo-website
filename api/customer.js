import me from '../server/v4/me.js';
import bookings from '../server/v4/bookings.js';
import videos from '../server/v4/videos.js';
import redeem from '../server/v4/redeem.js';

const handlers = { me, bookings, videos, redeem };

function resolveRoute(req) {
  const qRoute = req.query && req.query.route;
  if (qRoute && Object.prototype.hasOwnProperty.call(handlers, qRoute)) return qRoute;
  const pathname = new URL(req.url || '/', 'http://localhost').pathname;
  const match = /^\/api\/(me|bookings|videos|redeem)\/?$/.exec(pathname);
  return match ? match[1] : null;
}

export default async function handler(req, res) {
  const route = resolveRoute(req);
  if (!route) {
    res.statusCode = 404;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.end(JSON.stringify({ error: 'not_found', message: 'API route not found.' }));
    return;
  }
  return handlers[route](req, res);
}
