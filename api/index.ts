import type {Request, Response} from 'express';
import {createApp} from '../server';

let cachedAppPromise: ReturnType<typeof createApp> | null = null;

function getApp() {
  if (!cachedAppPromise) {
    cachedAppPromise = createApp({attachFrontend: false}).catch((err) => {
      cachedAppPromise = null;
      throw err;
    });
  }
  return cachedAppPromise;
}

function normalizeVercelRequestUrl(req: Request): void {
  const rawUrl = req.url || '/';
  try {
    const parsed = new URL(rawUrl, 'http://localhost');
    const routeParam = parsed.searchParams.get('__route');
    if (routeParam !== null) {
      parsed.searchParams.delete('__route');
      const cleanedPath = routeParam.replace(/^\/+/, '');
      const qs = parsed.searchParams.toString();
      req.url = `/api/${cleanedPath}${qs ? `?${qs}` : ''}`;
      return;
    }

    // Fallback: if Vercel invoked /api/index directly without __route, check x-forwarded-uri
    if (parsed.pathname === '/api/index') {
      const forwarded =
        (req.headers['x-forwarded-uri'] as string | undefined) ||
        (req.headers['x-invoke-path'] as string | undefined);
      if (forwarded && forwarded.startsWith('/api/') && !forwarded.startsWith('/api/index')) {
        req.url = forwarded;
      }
    }
  } catch {
    // Keep original req.url if URL parsing fails
  }
}

export default async function handler(req: Request, res: Response) {
  try {
    normalizeVercelRequestUrl(req);
    const app = await getApp();
    return app(req, res);
  } catch (err) {
    console.error('Vercel API handler error:', err);
    if (!res.headersSent) {
      res.status(500).json({
        error: 'Server API failed to initialize. Please try again.',
      });
    }
  }
}
