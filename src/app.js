import express from 'express';
import session from 'express-session';
import path from 'path';
import { fileURLToPath } from 'url';
import authRoutes from './routes/auth.js';
import healthRoutes from './routes/health.js';
import eventRoutes from './routes/events.js';
import adminRoutes from './routes/admin.js';
import { findUserById } from './data/users.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.join(__dirname, '..');

const app = express();

if (!process.env.SESSION_SECRET) {
  throw new Error('missing SESSION_SECRET: see .env.example');
}

app.use('/api/events/poster', express.json({ limit: '6mb' }));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use(
  session({
    secret: process.env.SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    cookie: { secure: process.env.NODE_ENV === 'production', httpOnly: true }
  })
);

// Health check (no sign-in needed, mounted BEFORE requireAuth)
app.use(healthRoutes);

// Serve static assets without requireAuth
app.use('/assets', express.static(path.join(rootDir, 'public/assets')));
app.use('/login-assets', express.static(path.join(rootDir, 'public/login-assets')));

app.get('/login', (req, res) => {
  res.sendFile(path.join(rootDir, 'public/login.html'));
});

// Auth API routes
app.use(authRoutes);

// requireAuth middleware
async function requireAuth(req, res, next) {
  if (!req.session || !req.session.userId) {
    if (req.accepts('html')) {
      return res.redirect('/login');
    }
    return res.status(401).json({ success: false, error: 'Unauthorized' });
  }

  try {
    const user = await findUserById(req.session.userId);
    if (!user) {
      return req.session.destroy(() => {
        if (req.accepts('html')) {
          return res.redirect('/login');
        }
        return res.status(401).json({ success: false, error: 'Unauthorized' });
      });
    }
    req.user = user;
    next();
  } catch (err) {
    res.status(500).json({ success: false, error: 'Internal server error' });
  }
}

// Protected HTML pages
app.get(['/events', '/events.html'], requireAuth, (req, res) => {
  res.sendFile(path.join(rootDir, 'public/events.html'));
});

app.get(['/admin/users', '/admin-users.html'], requireAuth, (req, res) => {
  res.sendFile(path.join(rootDir, 'public/admin-users.html'));
});

app.get(['/event', '/event.html'], requireAuth, (req, res) => {
  res.sendFile(path.join(rootDir, 'public/event.html'));
});

app.get(['/event-details', '/event-details.html'], requireAuth, (req, res) => {
  res.sendFile(path.join(rootDir, 'public/event-details.html'));
});

app.get(['/event-signups', '/event-signups.html'], requireAuth, (req, res) => {
  res.sendFile(path.join(rootDir, 'public/event-signups.html'));
});

// Protected API routes
app.use('/api/me', requireAuth);
app.use('/api/events', requireAuth);
app.use('/api/admin', requireAuth);

app.use(eventRoutes);
app.use(adminRoutes);

app.get('/', (req, res) => {
  if (req.session && req.session.userId) {
    return res.redirect('/events');
  }
  res.redirect('/login');
});

// 404 handler for unknown addresses
app.use((req, res) => {
  if (req.path.startsWith('/api/') || req.path === '/api') {
    return res.status(404).json({ error: 'Not found' });
  }
  res.status(404).type('text/plain').send('Page not found');
});

// Central error handler
app.use((err, req, res, next) => {
  if (res.headersSent) {
    return next(err);
  }

  console.error(err);

  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Invalid JSON in request body' });
  }

  if (err.type === 'entity.too.large') {
    return res.status(413).json({ error: 'Request body is too large' });
  }

  res.status(500).json({ error: 'Something went wrong. Please try again.' });
});

export { app, requireAuth };
