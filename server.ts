import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import 'dotenv/config';
import { getDb } from './server/db.ts';
import authRoutes from './server/routes/auth.ts';
import booksRoutes from './server/routes/books.ts';
import membersRoutes from './server/routes/members.ts';
import issuesRoutes from './server/routes/issues.ts';
import returnsRoutes from './server/routes/returns.ts';
import finesRoutes from './server/routes/fines.ts';
import dashboardRoutes from './server/routes/dashboard.ts';
import publicRoutes from './server/routes/public.ts';

async function startServer() {
  // Initialize SQLite database and seed demo data on startup
  getDb();

  const app = express();
  const PORT = 3000;

  app.set('trust proxy', 1);
  app.use(express.json({ limit: '1mb' }));

  // Public read-only routes
  app.use('/api/public', publicRoutes);

  // API routes
  app.use('/api/auth', authRoutes);
  app.use('/api/books', booksRoutes);
  app.use('/api/members', membersRoutes);
  app.use('/api/issues', issuesRoutes);
  app.use('/api/returns', returnsRoutes);
  app.use('/api/fines', finesRoutes);
  app.use('/api', dashboardRoutes);

  // API 404 fallback
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  // Error handler
  app.use(
    (
      err: unknown,
      _req: express.Request,
      res: express.Response,
      _next: express.NextFunction,
    ) => {
      console.error('Server error:', err);
      res.status(500).json({ error: 'An unexpected server error occurred.' });
    },
  );

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distPath, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Bayside Civic Library running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
