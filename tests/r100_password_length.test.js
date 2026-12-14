import test, { after } from 'node:test';
import assert from 'node:assert';
import request from 'supertest';
import { app } from '../src/app.js';
import { pool } from '../src/data/db.js';
import { deleteUserByEmail } from '../src/data/users.js';

test("R100 / AC-63: signing up with a password longer than 72 bytes returns 400 with 'Password must be at most 72 characters', and no row appears in users", async () => {
  const email = 'r100_longpass@example.com';
  const password = 'a'.repeat(73);

  await deleteUserByEmail(email);

  try {
    const res = await request(app)
      .post('/api/auth/signup')
      .send({ email, password });

    assert.strictEqual(res.status, 400);
    assert.strictEqual(res.body.error, 'Password must be at most 72 characters');

    const userResult = await pool.query('SELECT * FROM users WHERE email = $1', [email]);
    assert.strictEqual(userResult.rows.length, 0);
  } finally {
    await deleteUserByEmail(email);
  }
});

after(() => {
  pool.end();
});
