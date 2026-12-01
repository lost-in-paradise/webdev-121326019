import { pool } from './db.js';

export async function insertToken(userId, tokenHash) {
  const result = await pool.query(
    'INSERT INTO mcp_tokens (user_id, token_hash) VALUES ($1, $2) RETURNING id, user_id, token_hash, created_at',
    [userId, tokenHash]
  );
  return result.rows[0];
}

export async function findUserByTokenHash(tokenHash) {
  const result = await pool.query(
    'SELECT u.id, u.email, u.role FROM users u JOIN mcp_tokens t ON u.id = t.user_id WHERE t.token_hash = $1',
    [tokenHash]
  );
  return result.rows[0] || null;
}
