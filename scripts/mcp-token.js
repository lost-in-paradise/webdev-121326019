import dotenv from 'dotenv';
dotenv.config({ quiet: true });

import { createMcpToken } from '../src/services/mcpTokens.js';
import { pool } from '../src/data/db.js';

const email = process.argv[2];
if (!email) {
  console.error('Error: email argument is required.');
  await pool.end();
  process.exit(1);
}

try {
  const token = await createMcpToken(email);
  console.log(token);
  await pool.end();
  process.exit(0);
} catch (err) {
  console.error(err.message || 'Error creating MCP token');
  await pool.end();
  process.exit(1);
}
