import test, { after } from 'node:test';
import assert from 'node:assert';
import request from 'supertest';
import { app } from '../src/app.js';
import { pool } from '../src/data/db.js';
import { deleteUserByEmail } from '../src/data/users.js';

test("R101 / AC-64: signing up with an e-mail that is not a valid address returns 400 with 'Enter a valid e-mail address', and no row appears in users", async () => {
  const invalidEmails = ['abc', 'a@b'];
  const password = 'Test1234!';

  for (const email of invalidEmails) {
    await deleteUserByEmail(email);

    try {
      const res = await request(app)
        .post('/api/auth/signup')
        .send({ email, password });

      assert.strictEqual(res.status, 400);
      assert.strictEqual(res.body.error, 'Enter a valid e-mail address');

      const userResult = await pool.query('SELECT * FROM users WHERE email = $1', [email]);
      assert.strictEqual(userResult.rows.length, 0);
    } finally {
      await deleteUserByEmail(email);
    }
  }
});

after(() => {
  pool.end();
});
