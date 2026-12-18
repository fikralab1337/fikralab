import express from 'express';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import desktopOAuthExchangeHandler from './api/oauth/google/desktop-exchange';
import {
  fetchCachedThumbnail,
  formatContentDispositionAttachment,
  inspectMediaLink,
  prepareMediaDownload,
} from './server/mediaService';
import { processPdfAiTask, type PdfAiRequest } from './server/pdfAiService';
import { fetchSafePublicHtml } from './server/publicHtmlFetcher';

function parseCliServerArgs(argv: string[]): { port: number; host: string } {
  let port = 3000;
  let host = '0.0.0.0';
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--port' && argv[i + 1]) {
      const parsed = Number.parseInt(argv[i + 1], 10);
      if (Number.isInteger(parsed) && parsed > 0 && parsed <= 65535) {
        port = parsed;
      }
      i++;
    } else if (arg.startsWith('--port=')) {
      const parsed = Number.parseInt(arg.slice('--port='.length), 10);
      if (Number.isInteger(parsed) && parsed > 0 && parsed <= 65535) {
        port = parsed;
      }
    } else if (arg === '--host' && argv[i + 1]) {
      const candidate = argv[i + 1].trim();
      if (candidate) host = candidate;
      i++;
    } else if (arg.startsWith('--host=')) {
      const candidate = arg.slice('--host='.length).trim();
      if (candidate) host = candidate;
    }
  }
  return { port, host };
}

async function startServer() {
  const app = express();
  const httpServer = http.createServer(app);
  const { port, host } = parseCliServerArgs(process.argv.slice(2));
  const __dirname = path.dirname(fileURLToPath(import.meta.url));

  // Protect against premature client disconnects or malformed pre-warm requests crashing the server.
  httpServer.on('connection', (socket) => {
    socket.on('error', () => {
      // ignore transient ECONNRESET / EPIPE client socket errors
    });
  });
  httpServer.on('upgrade', (_req, socket) => {
    socket.on('error', () => {
      // ignore transient upgrade socket errors before/during ws handshake
    });
  });
  httpServer.on('clientError', (err, socket) => {
    if ((err as NodeJS.ErrnoException)?.code === 'ECONNRESET' || !socket.writable) {
      return;
    }
    socket.end('HTTP/1.1 400 Bad Request\r\n\r\n');
  });
  httpServer.on('error', (err) => {
    console.error('FikraLab HTTP server error:', err);
  });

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

  app.all('/api/oauth/google/desktop-exchange', async (req, res) => {
    await desktopOAuthExchangeHandler(req, res);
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

  let viteServer: Awaited<ReturnType<(typeof import('vite'))['createServer']>> | null = null;

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    viteServer = await createViteServer({
      server: {
        middlewareMode: true,
        ws: { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(viteServer.middlewares);
    await viteServer.environments?.client?.init?.().catch((err) => {
      console.error('Vite client environment init error:', err);
    });
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  let shuttingDown = false;
  const shutdown = (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    void (async () => {
      try {
        await viteServer?.close();
      } catch (err) {
        console.error(`Error closing Vite during ${signal}:`, err);
      }
      httpServer.close(() => {
        process.exit(0);
      });
      setTimeout(() => process.exit(0), 2000).unref();
    })();
  };

  process.once('SIGTERM', () => shutdown('SIGTERM'));
  process.once('SIGINT', () => shutdown('SIGINT'));

  httpServer.listen(port, host, () => {
    console.log(`FikraLab server running on http://${host}:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start FikraLab server:', err);
  process.exit(1);
});
