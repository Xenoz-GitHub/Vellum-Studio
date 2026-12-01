import { httpServerHandler } from 'cloudflare:node';
import { createWorkersApp } from '../server.ts';

/**
 * Cloudflare Workers entry. The web app's files are served by Workers Static
 * Assets; only /api/*, /sitemap.xml and /robots.txt reach this Express app.
 */
const PORT = 8080;

createWorkersApp().listen(PORT);

export default httpServerHandler({ port: PORT });
