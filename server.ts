import express from 'express';
import cors from 'cors';
import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
import bcrypt from 'bcryptjs';
import { GoogleGenAI } from '@google/genai';
import { createServer as createViteServer } from 'vite';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import crypto from 'node:crypto';

dotenv.config();

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REMOTE_API_ORIGIN = process.env.FLONTMIE_REMOTE_API || process.env.SPACIX_REMOTE_API || 'https://flontmie.ticketplaster.com';

async function startServer() {
  const app = express();
  app.use(cors());
  const jsonParser = express.json({ limit: '50mb' });
  app.use((req, res, next) => {
    const ct = String(req.headers['content-type'] || '').toLowerCase();
    if (ct.includes('multipart/form-data')) return next();
    return jsonParser(req, res, next);
  });

  const pool = mysql.createPool({
    host: process.env.DB_HOST || '102.203.116.13',
    port: Number(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER || 'aixdqvdz_flontmie',
    password: process.env.DB_PASSWORD || '@f33rinimi',
    database: process.env.DB_NAME || 'aixdqvdz_flontmie',
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
    connectTimeout: 2500
  });

  // Single fast startup probe (never block per-request calls with 15s timeouts in sandboxed environments)
  let directMysqlAvailable = false;
  try {
    await pool.query('SELECT 1');
    directMysqlAvailable = true;
    console.log('[FLONTMIE Server] Direct MySQL connection established.');
  } catch (err: any) {
    console.log(`[FLONTMIE Server] Direct MySQL unreachable (${err.code || err.message}); routing /api/* to ${REMOTE_API_ORIGIN}/api/*`);
  }

  // Transparent proxy when direct port 3306 is blocked (e.g. Cloud Run sandbox)
  if (!directMysqlAvailable) {
    app.use('/api', async (req, res) => {
      try {
        const cleanPath = req.path.startsWith('/') ? req.path : `/${req.path}`;
        const phpPath = cleanPath.endsWith('.php') ? cleanPath : `${cleanPath}.php`;
        const qsIndex = req.originalUrl.indexOf('?');
        const qs = qsIndex >= 0 ? req.originalUrl.slice(qsIndex) : '';
        const targetUrl = `${REMOTE_API_ORIGIN}/api${phpPath}${qs}`;

        const headers: Record<string, string> = {
          Accept: 'application/json',
        };
        if (req.headers.authorization) headers['Authorization'] = String(req.headers.authorization);
        if (req.headers['x-admin-token']) headers['X-Admin-Token'] = String(req.headers['x-admin-token']);
        if (req.headers['x-guest-id']) headers['X-Guest-Id'] = String(req.headers['x-guest-id']);
        const contentType = String(req.headers['content-type'] || '');
        if (contentType) headers['Content-Type'] = contentType;

        const method = req.method.toUpperCase();
        const hasBody = !['GET', 'HEAD', 'OPTIONS'].includes(method);

        let bodyPayload: any = undefined;
        if (hasBody) {
          if (contentType.toLowerCase().includes('multipart/form-data')) {
            const chunks: Buffer[] = [];
            for await (const chunk of req) {
              chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
            }
            bodyPayload = Buffer.concat(chunks);
          } else {
            bodyPayload = JSON.stringify(req.body ?? {});
          }
        }

        const upstream = await fetch(targetUrl, {
          method,
          headers,
          body: bodyPayload,
        });

        const text = await upstream.text();
        res.status(upstream.status);
        res.setHeader('Content-Type', upstream.headers.get('content-type') || 'application/json');
        res.send(text);
      } catch (err: any) {
        res.status(502).json({
          success: false,
          error: `Upstream API unreachable: ${err?.message || 'Unknown error'}`,
        });
      }
    });
  } else {
    app.use('/api', (req, _res, next) => {
      req.url = req.url.replace(/\.php(\?|$)/, '$1');
      next();
    });

    app.get('/api/health', async (_req, res) => {
      try {
        const t0 = Date.now();
        await pool.query('SELECT 1');
        const [uRows] = await pool.query('SELECT COUNT(*) AS cnt FROM users');
        res.json({
          status: 'ok',
          mysql: 'connected',
          latency_ms: Date.now() - t0,
          users_count: (uRows as any[])[0]?.cnt || 0,
          time: new Date().toISOString()
        });
      } catch (err: any) {
        res.status(500).json({ status: 'error', mysql: 'disconnected', error: err.message });
      }
    });

    app.post('/api/auth/login', async (req, res) => {
      try {
        const email = String(req.body?.email || '').trim().toLowerCase();
        const password = String(req.body?.password || '');
        if (!email || !password) return res.status(400).json({ success: false, error: 'Email and password are required' });

        const [rows] = await pool.query('SELECT * FROM users WHERE LOWER(email) = ? LIMIT 1', [email]);
        const user = (rows as any[])[0];
        if (!user || !(await bcrypt.compare(password, user.password_hash))) {
          return res.status(401).json({ success: false, error: 'Invalid email or password' });
        }
        if (String(user.status).toLowerCase() !== 'active') {
          return res.status(403).json({ success: false, error: `Account is ${user.status}` });
        }

        const token = crypto.randomBytes(24).toString('hex');
        await pool.execute('INSERT INTO sessions (token, user_id) VALUES (?, ?)', [token, user.id]);
        res.json({
          success: true,
          token,
          user: {
            id: user.id,
            name: user.name,
            email: user.email,
            role: user.role,
            credits: Number(user.credits),
            status: user.status,
          }
        });
      } catch (err: any) {
        res.status(500).json({ success: false, error: err.message });
      }
    });

    app.post('/api/auth/register', async (req, res) => {
      try {
        const name = String(req.body?.name || '').trim();
        const email = String(req.body?.email || '').trim().toLowerCase();
        const password = String(req.body?.password || '');
        if (!name || !email || !password) return res.status(400).json({ success: false, error: 'Name, email and password are required' });
        const [existing] = await pool.query('SELECT id FROM users WHERE LOWER(email) = ?', [email]);
        if ((existing as any[]).length > 0) return res.status(400).json({ success: false, error: 'Email already registered' });

        const id = `u_${crypto.randomUUID()}`;
        const hash = await bcrypt.hash(password, 10);
        await pool.execute(
          'INSERT INTO users (id, name, email, password_hash, role, credits, status) VALUES (?, ?, ?, ?, ?, ?, ?)',
          [id, name, email, hash, 'Creator', 1000, 'Active']
        );
        const token = crypto.randomBytes(24).toString('hex');
        await pool.execute('INSERT INTO sessions (token, user_id) VALUES (?, ?)', [token, id]);
        res.json({ success: true, token, user: { id, name, email, role: 'Creator', credits: 1000, status: 'Active' } });
      } catch (err: any) {
        res.status(500).json({ success: false, error: err.message });
      }
    });

    app.post('/api/auth/logout', async (req, res) => {
      try {
        const token = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '').trim();
        if (token) await pool.execute('DELETE FROM sessions WHERE token = ?', [token]);
        res.json({ success: true });
      } catch {
        res.json({ success: true });
      }
    });

    app.get('/api/auth/me', async (req, res) => {
      try {
        const token = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '').trim();
        if (!token) return res.status(401).json({ error: 'No token provided' });
        const [rows] = await pool.query(
          'SELECT u.id, u.name, u.email, u.role, u.credits, u.status FROM sessions s JOIN users u ON s.user_id = u.id WHERE s.token = ? LIMIT 1',
          [token]
        );
        const user = (rows as any[])[0];
        if (!user) return res.status(401).json({ error: 'Invalid session' });
        res.json(user);
      } catch (err: any) {
        res.status(500).json({ error: err.message });
      }
    });

    app.post('/api/generate', async (req, res) => {
      try {
        const { prompt, model = 'gemini-2.5-flash', type = 'image' } = req.body;
        const apiKey = process.env.GEMINI_API_KEY || process.env.API_KEY;
        if (!apiKey) {
          return res.json({ success: true, result_url: 'https://flontmie.ticketplaster.com/brand/logo.png', prompt, model });
        }
        const ai = new GoogleGenAI({ apiKey });
        if (type === 'text') {
          const response = await ai.models.generateContent({ model, contents: prompt });
          return res.json({ success: true, text: response.text });
        }
        res.json({ success: true, result_url: 'https://flontmie.ticketplaster.com/brand/logo.png', prompt, model });
      } catch (err: any) {
        res.status(500).json({ error: err.message });
      }
    });
  }

  const isProduction = process.env.NODE_ENV === 'production';
  if (!isProduction) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa'
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.resolve(__dirname, 'dist')));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(__dirname, 'dist', 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`FLONTMIE server running on http://0.0.0.0:${port}`);
  });
}

startServer();
