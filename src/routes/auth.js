import express from 'express';
import crypto from 'crypto';
import { registerUser, authenticateUser, signInWithGoogle } from '../services/auth.js';
import { getGoogleAuthUrl, getGoogleUser, generatePkcePair } from '../services/google.js';

const router = express.Router();

const KNOWN_ERRORS = new Set([
  'Wrong e-mail or password',
  'E-mail already in use',
  'Email and password are required',
  'Password must be at most 72 characters',
  'Enter a valid e-mail address'
]);

router.post('/api/auth/signup', async (req, res) => {
  try {
    const { email, password } = req.body;
    const user = await registerUser(email, password);
    
    req.session.regenerate((err) => {
      if (err) {
        return res.status(500).json({ success: false, error: 'Internal server error' });
      }
      req.session.userId = user.id;
      res.status(201).json({ success: true, redirect: '/events' });
    });
  } catch (err) {
    const msg = KNOWN_ERRORS.has(err.message) ? err.message : 'Internal server error';
    const status = KNOWN_ERRORS.has(err.message) ? 400 : 500;
    res.status(status).json({ success: false, error: msg });
  }
});

router.post('/api/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    const user = await authenticateUser(email, password);
    
    req.session.regenerate((err) => {
      if (err) {
        return res.status(500).json({ success: false, error: 'Internal server error' });
      }
      req.session.userId = user.id;
      res.json({ success: true, redirect: '/events' });
    });
  } catch (err) {
    const msg = KNOWN_ERRORS.has(err.message) ? err.message : 'Internal server error';
    const status = KNOWN_ERRORS.has(err.message) ? 401 : 500;
    res.status(status).json({ success: false, error: msg });
  }
});

router.post('/api/auth/logout', (req, res) => {
  req.session.destroy(() => {
    res.json({ success: true, redirect: '/login' });
  });
});

router.get('/auth/google', (req, res) => {
  try {
    const state = crypto.randomBytes(16).toString('hex');
    const { codeVerifier, codeChallenge } = generatePkcePair();
    req.session.oauthState = state;
    req.session.codeVerifier = codeVerifier;
    res.redirect(getGoogleAuthUrl(state, codeChallenge));
  } catch (err) {
    res.redirect('/login?error=google_failed');
  }
});

router.get('/auth/google/callback', async (req, res) => {
  const { state, code } = req.query;
  if (!state || !req.session.oauthState || state !== req.session.oauthState) {
    delete req.session.oauthState;
    delete req.session.codeVerifier;
    return res.redirect('/login?error=invalid_state');
  }
  delete req.session.oauthState;

  const codeVerifier = req.session.codeVerifier;
  delete req.session.codeVerifier;

  if (!codeVerifier) {
    return res.redirect('/login?error=google_failed');
  }

  try {
    const googleUser = await getGoogleUser(code, codeVerifier);
    const user = await signInWithGoogle(googleUser);

    req.session.regenerate((err) => {
      if (err) {
        return res.redirect('/login?error=google_failed');
      }
      req.session.userId = user.id;
      res.redirect('/events');
    });
  } catch (err) {
    if (err.message === 'Your Google address is not verified.') {
      return res.redirect('/login?error=unverified');
    }
    res.redirect('/login?error=google_failed');
  }
});

export default router;
