import type { IncomingMessage, ServerResponse } from 'node:http';
import healthHandler from '../server/admin/health.js';
import authVerifyHandler from '../server/admin/auth-verify.js';
import snapshotHandler from '../server/admin/snapshot.js';
import dashboardHandler from '../server/admin/dashboard.js';
import bookingsHandler from '../server/admin/bookings.js';
import eventsHandler from '../server/admin/events.js';
import enquiriesHandler from '../server/admin/enquiries.js';
import videosHandler from '../server/admin/videos.js';
import liveHandler from '../server/admin/live.js';
import pushHandler from '../server/admin/push.js';
import emailTemplatesHandler from '../server/admin/email-templates.js';
import pricingHandler from '../server/admin/pricing.js';
import { sendJson, setNoCacheJsonHeaders } from '../server/http/apiHelpers.js';

type RouteHandler = (req: IncomingMessage, res: ServerResponse) => Promise<void>;

const ROUTES: Record<string, RouteHandler> = {
  health: healthHandler,
  'auth/verify': authVerifyHandler,
  snapshot: snapshotHandler,
  dashboard: dashboardHandler,
  bookings: bookingsHandler,
  events: eventsHandler,
  enquiries: enquiriesHandler,
  videos: videosHandler,
  live: liveHandler,
  'email-templates': emailTemplatesHandler,
  pricing: pricingHandler,
  'push/public-key': pushHandler,
  'push/status': pushHandler,
  'push/subscribe': pushHandler,
  'push/test': pushHandler,
  'push/dispatch': pushHandler,
};

function resolveRoute(req: IncomingMessage): string | null {
  const url = new URL(req.url || '/', 'http://localhost');
  const qRoute = url.searchParams.get('route');
  if (qRoute && Object.prototype.hasOwnProperty.call(ROUTES, qRoute)) return qRoute;

  const match =
    /^\/api\/admin\/(health|auth\/verify|snapshot|dashboard|bookings|events|enquiries|videos|live|email-templates|pricing|push\/(?:public-key|status|subscribe|test|dispatch))\/?$/.exec(
      url.pathname
    );
  return match ? match[1] : null;
}

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  const route = resolveRoute(req);
  if (!route) {
    setNoCacheJsonHeaders(res);
    sendJson(res, 404, { success: false, error: 'API route not found' });
    return;
  }
  return ROUTES[route](req, res);
}
