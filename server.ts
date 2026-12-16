import express from 'express';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  fetchCachedThumbnail,
  formatContentDispositionAttachment,
  inspectMediaLink,
  prepareMediaDownload,
} from './server/mediaService';
import { processPdfAiTask, type PdfAiRequest } from './server/pdfAiService';
import { fetchSafePublicHtml } from './server/publicHtmlFetcher';

async function startServer() {
  const app = express();
  const httpServer = http.createServer(app);
  const port = 3000;
  const __dirname = path.dirname(fileURLToPath(import.meta.url));

  app.disable('x-powered-by');
  app.use(express.json({ limit: '64kb' }));

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // Scoped CORS for browser extension popups (Chrome, Opera, Edge, Brave, Firefox, Safari) on /api/media/*
  app.use('/api/media', (req, res, next) => {
    const origin = typeof req.headers.origin === 'string' ? req.headers.origin : '';
    const isExtensionOrigin = /^(?:chrome-extension|moz-extension|safari-web-extension|extension):\/\/[a-z0-9._-]+$/i.test(
      origin
    );
    if (isExtensionOrigin) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
      res.setHeader('Access-Control-Expose-Headers', 'Content-Disposition, Content-Length');
    }
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  app.get('/api/fetch-html', async (req, res) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url : '';
    if (!rawUrl.trim() || rawUrl.length > 2048) {
      res.setHeader('Cache-Control', 'no-store');
      res.status(400).json({ ok: false, error: 'Please enter a valid URL' });
      return;
    }
    const result = await fetchSafePublicHtml(rawUrl);
    res.setHeader('Cache-Control', 'no-store');
    if (!result.ok) {
      res.status(400).json(result);
      return;
    }
    res.json(result);
  });

  app.post('/api/pdf/ai', express.json({ limit: '8mb' }), async (req, res) => {
    const payload = (req.body || {}) as PdfAiRequest;
    const result = await processPdfAiTask(payload);
    res.setHeader('Cache-Control', 'no-store');
    if (!result.ok) {
      res.status(result.errorCode === 'AI_UNAVAILABLE' ? 503 : 400).json(result);
      return;
    }
    res.json(result);
  });

  app.post('/api/media/inspect', async (req, res) => {
    const rawInput = typeof req.body?.input === 'string' ? req.body.input : '';
    const result = await inspectMediaLink(rawInput);
    res.setHeader('Cache-Control', 'no-store');
    if (!result.ok) {
      res.status(400).json(result);
      return;
    }
    res.json(result);
  });

  app.get('/api/media/inspect', async (req, res) => {
    const rawInput = typeof req.query.url === 'string' ? req.query.url : '';
    const result = await inspectMediaLink(rawInput);
    res.setHeader('Cache-Control', 'no-store');
    if (!result.ok) {
      res.status(400).json(result);
      return;
    }
    res.json(result);
  });

  app.get('/api/media/thumbnail', async (req, res) => {
    const inspectId = typeof req.query.inspectId === 'string' ? req.query.inspectId : '';
    if (!/^[a-f0-9-]{36}$/i.test(inspectId)) {
      res.status(400).end();
      return;
    }
    const thumb = await fetchCachedThumbnail(inspectId);
    if (!thumb.ok || !thumb.buffer) {
      res.status(404).end();
      return;
    }
    res.setHeader('Cache-Control', 'private, max-age=300');
    res.setHeader('Content-Type', thumb.mimeType || 'image/jpeg');
    res.send(thumb.buffer);
  });

  app.get('/api/media/download', async (req, res) => {
    const inspectId = typeof req.query.inspectId === 'string' ? req.query.inspectId : '';
    const optionId = typeof req.query.optionId === 'string' ? req.query.optionId : '';
    const format = typeof req.query.format === 'string' ? req.query.format : '';

    if (!/^[a-f0-9-]{36}$/i.test(inspectId) || !optionId || !format) {
      res.status(400).json({ ok: false, error: 'Missing required download parameters.' });
      return;
    }

    const prepared = await prepareMediaDownload({
      inspectId,
      optionId,
      targetFormat: format,
    });

    if (!prepared.ok || !prepared.stream || !prepared.filename) {
      res.status(400).json({ ok: false, error: prepared.error || 'Download failed.' });
      return;
    }

    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Content-Type', prepared.mimeType || 'application/octet-stream');
    res.setHeader('Content-Disposition', formatContentDispositionAttachment(prepared.filename));
    if (prepared.sizeBytes) {
      res.setHeader('Content-Length', String(prepared.sizeBytes));
    }

    let cleaned = false;
    const doCleanup = () => {
      if (cleaned) return;
      cleaned = true;
      if (prepared.cleanup) {
        void prepared.cleanup();
      }
    };

    res.once('close', doCleanup);
    prepared.stream.once('end', doCleanup);
    prepared.stream.once('error', () => {
      doCleanup();
      if (!res.headersSent) {
        res.status(502).json({ ok: false, error: 'Media stream interrupted.' });
      } else {
        res.end();
      }
    });

    prepared.stream.pipe(res);
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ws: { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(port, '0.0.0.0', () => {
    console.log(`FikraLab server running on http://0.0.0.0:${port}`);
  });
}

void startServer();
