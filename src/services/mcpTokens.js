import crypto from 'node:crypto';
import { findUserByEmail } from '../data/users.js';
import { insertToken, findUserByTokenHash } from '../data/tokens.js';

export async function createMcpToken(email) {
  if (!email || typeof email !== 'string') {
    throw new Error('User not found');
  }

  const user = await findUserByEmail(email.trim());
  if (!user) {
    throw new Error('User not found');
  }

  if (user.role === 'admin') {
    throw new Error('The MCP server cannot act as the admin');
  }

  const token = crypto.randomBytes(32).toString('hex');
  const tokenHash = crypto.createHash('sha256').update(token).digest('hex');

  await insertToken(user.id, tokenHash);

  return token;
}

export async function userForMcpToken(token) {
  if (!token || typeof token !== 'string' || !token.trim()) {
    throw new Error('Invalid MCP token');
  }

  const tokenHash = crypto.createHash('sha256').update(token.trim()).digest('hex');
  const user = await findUserByTokenHash(tokenHash);

  if (!user) {
    throw new Error('Invalid MCP token');
  }

  if (user.role === 'admin') {
    throw new Error('The MCP server cannot act as the admin');
  }

  return user;
}
