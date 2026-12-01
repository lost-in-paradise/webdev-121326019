import express from 'express';
import { pingDb } from '../data/db.js';

const router = express.Router();

router.get('/health', async (req, res) => {
  try {
    await pingDb();
    res.status(200).json({ status: 'ok', db: 'ok' });
  } catch (err) {
    console.error('Health check failed:', err.message);
    res.status(503).json({ status: 'error', db: 'down' });
  }
});

export default router;
