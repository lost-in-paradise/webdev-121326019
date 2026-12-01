import test, { after } from 'node:test';
import assert from 'node:assert';
import request from 'supertest';
import { app } from '../src/app.js';
import { pool } from '../src/data/db.js';

test('GET /health returns 200 with {"status":"ok","db":"ok"} when database is up', async () => {
  const res = await request(app).get('/health');
  assert.strictEqual(res.status, 200);
  assert.deepStrictEqual(res.body, { status: 'ok', db: 'ok' });
});

test('GET /health returns 503 with {"status":"error","db":"down"} when database query fails', async () => {
  const originalQuery = pool.query;
  pool.query = () => Promise.reject(new Error('DB unreachable'));
  try {
    const res = await request(app).get('/health');
    assert.strictEqual(res.status, 503);
    assert.deepStrictEqual(res.body, { status: 'error', db: 'down' });
  } finally {
    pool.query = originalQuery;
  }
});

test('unknown /api/... returns 404 with {"error":"Not found"} when not signed in', async () => {
  const res = await request(app).get('/api/unknown_route');
  assert.strictEqual(res.status, 404);
  assert.deepStrictEqual(res.body, { error: 'Not found' });
});

test('unknown non-api route returns 404 with plain text "Page not found"', async () => {
  const res = await request(app).get('/unknown_page');
  assert.strictEqual(res.status, 404);
  assert.strictEqual(res.headers['content-type'].includes('text/plain'), true);
  assert.strictEqual(res.text, 'Page not found');
});

test('broken JSON to POST /api/events returns 400 with "Invalid JSON in request body" and no stack trace lines', async () => {
  const res = await request(app)
    .post('/api/events')
    .set('Content-Type', 'application/json')
    .send('{"badJson": ');

  assert.strictEqual(res.status, 400);
  assert.deepStrictEqual(res.body, { error: 'Invalid JSON in request body' });
  assert.strictEqual(res.text.includes('at '), false);
});

test('body too large returns 413 with "Request body is too large"', async () => {
  const hugeBody = JSON.stringify({ data: 'x'.repeat(150 * 1024) });
  const res = await request(app)
    .post('/api/events')
    .set('Content-Type', 'application/json')
    .send(hugeBody);

  assert.strictEqual(res.status, 413);
  assert.deepStrictEqual(res.body, { error: 'Request body is too large' });
  assert.strictEqual(res.text.includes('at '), false);
});

test('GET /api/events without sign-in returns 401', async () => {
  const res = await request(app)
    .get('/api/events')
    .set('Accept', 'application/json');
  assert.strictEqual(res.status, 401);
  assert.deepStrictEqual(res.body, { success: false, error: 'Unauthorized' });
});

test('GET /events without sign-in redirects (302) to /login', async () => {
  const res = await request(app).get('/events').redirects(0);
  assert.strictEqual(res.status, 302);
  assert.strictEqual(res.headers.location, '/login');
});

after(() => {
  pool.end();
});
