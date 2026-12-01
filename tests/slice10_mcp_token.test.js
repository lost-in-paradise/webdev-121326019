import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import test, { after } from 'node:test';
import assert from 'node:assert';
import { pool } from '../src/data/db.js';
import { createUser, deleteUserByEmail } from '../src/data/users.js';
import { createEvent, deleteEventById } from '../src/data/events.js';
import { insertToken } from '../src/data/tokens.js';
import { createMcpToken, userForMcpToken } from '../src/services/mcpTokens.js';

function runMcpServerProcess(token, requests = [], timeoutMs = 5000) {
  let child;
  const promise = new Promise((resolve, reject) => {
    const env = { ...process.env, DOTENV_CONFIG_QUIET: 'true' };
    if (token !== undefined) {
      env.MCP_TOKEN = token;
    } else {
      env.MCP_TOKEN = '';
    }

    child = spawn('node', ['src/mcp/server.js'], {
      env,
      stdio: ['pipe', 'pipe', 'pipe']
    });

    let stdoutBuffer = '';
    let stderr = '';
    const responses = [];
    let settled = false;
    let stdinClosed = false;

    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        try { child.stdin.end(); } catch {}
        try { child.kill('SIGKILL'); } catch {}
        reject(new Error(`MCP server timed out after ${timeoutMs}ms. Stderr: ${stderr}, Stdout: ${stdoutBuffer}`));
      }
    }, timeoutMs);

    child.stdout.on('data', (data) => {
      stdoutBuffer += data.toString();
      const lines = stdoutBuffer.split('\n');
      while (lines.length > 1) {
        const line = lines.shift().trim();
        if (line) {
          try {
            responses.push(JSON.parse(line));
          } catch {}
        }
      }
      stdoutBuffer = lines[0];

      if (requests.length > 0 && responses.length >= requests.length && !stdinClosed) {
        stdinClosed = true;
        child.stdin.end();
      }
    });

    child.stderr.on('data', (data) => {
      stderr += data.toString();
    });

    child.on('close', (code, signal) => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        resolve({ code, signal, stdout: stdoutBuffer, stderr, responses, child });
      }
    });

    for (const req of requests) {
      child.stdin.write(JSON.stringify(req) + '\n');
    }
  });

  return { promise, getChild: () => child };
}

function runScriptToken(email, timeoutMs = 5000) {
  return new Promise((resolve, reject) => {
    const child = spawn('node', ['scripts/mcp-token.js', email], {
      env: { ...process.env, DOTENV_CONFIG_QUIET: 'true' },
      stdio: ['pipe', 'pipe', 'pipe']
    });

    let stdout = '';
    let stderr = '';
    let settled = false;

    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        try { child.stdin.end(); } catch {}
        try { child.kill('SIGKILL'); } catch {}
        reject(new Error(`Script timed out after ${timeoutMs}ms`));
      }
    }, timeoutMs);

    child.stdout.on('data', (d) => { stdout += d.toString(); });
    child.stderr.on('data', (d) => { stderr += d.toString(); });

    child.on('close', (code, signal) => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        resolve({ code, signal, stdout: stdout.trim(), stderr: stderr.trim() });
      }
    });
  });
}

test('AC-56: running npm run mcp:token -- <email> for organizer or member prints new token once, and one new row with user_id and token hash in mcp_tokens', async () => {
  const orgEmail = 'ac56_org@example.com';
  const memEmail = 'ac56_mem@example.com';
  let orgUser;
  let memUser;
  try {
    orgUser = await createUser({ email: orgEmail, role: 'organizer' });
    memUser = await createUser({ email: memEmail, role: 'member' });

    // Edge cases for service coverage
    await assert.rejects(createMcpToken(null), /User not found/);
    await assert.rejects(createMcpToken(''), /User not found/);
    await assert.rejects(userForMcpToken(null), /Invalid MCP token/);
    await assert.rejects(userForMcpToken(''), /Invalid MCP token/);

    // 1. Service test with organizer
    const orgToken = await createMcpToken(orgEmail);
    assert.strictEqual(typeof orgToken, 'string');
    assert.strictEqual(orgToken.length, 64);

    const orgRows = await pool.query('SELECT * FROM mcp_tokens WHERE user_id = $1', [orgUser.id]);
    assert.strictEqual(orgRows.rows.length, 1);
    const expectedOrgHash = crypto.createHash('sha256').update(orgToken).digest('hex');
    assert.strictEqual(orgRows.rows[0].token_hash, expectedOrgHash);
    assert.notStrictEqual(orgRows.rows[0].token_hash, orgToken);

    // Verify userForMcpToken works with this token
    const fetchedUser = await userForMcpToken(orgToken);
    assert.strictEqual(fetchedUser.id, orgUser.id);
    assert.strictEqual(fetchedUser.email, orgEmail);
    assert.strictEqual(fetchedUser.role, 'organizer');

    // 2. Script test with member
    const scriptRes = await runScriptToken(memEmail);
    assert.strictEqual(scriptRes.code, 0);
    const memToken = scriptRes.stdout;
    assert.strictEqual(memToken.length, 64);

    const memRows = await pool.query('SELECT * FROM mcp_tokens WHERE user_id = $1', [memUser.id]);
    assert.strictEqual(memRows.rows.length, 1);
    const expectedMemHash = crypto.createHash('sha256').update(memToken).digest('hex');
    assert.strictEqual(memRows.rows[0].token_hash, expectedMemHash);
    assert.notStrictEqual(memRows.rows[0].token_hash, memToken);
  } finally {
    await deleteUserByEmail(orgEmail);
    await deleteUserByEmail(memEmail);
  }
});

test('AC-57: running npm run mcp:token -- <email> for admin or non-existent email prints error, and no row appears in mcp_tokens', async () => {
  const adminEmail = 'ac57_admin@example.com';
  const unknownEmail = 'ac57_unknown@example.com';
  let adminUser;
  try {
    adminUser = await createUser({ email: adminEmail, role: 'admin' });

    // 1. Service tests
    await assert.rejects(
      async () => await createMcpToken(adminEmail),
      (err) => {
        assert.strictEqual(err.message, 'The MCP server cannot act as the admin');
        return true;
      }
    );

    await assert.rejects(
      async () => await createMcpToken(unknownEmail),
      (err) => {
        assert.strictEqual(err.message, 'User not found');
        return true;
      }
    );

    // Verify no row in mcp_tokens for admin
    const adminRows = await pool.query('SELECT * FROM mcp_tokens WHERE user_id = $1', [adminUser.id]);
    assert.strictEqual(adminRows.rows.length, 0);

    // 2. Script tests
    const adminScriptRes = await runScriptToken(adminEmail);
    assert.strictEqual(adminScriptRes.code, 1);
    assert.ok(adminScriptRes.stderr.includes('The MCP server cannot act as the admin'));
    assert.strictEqual(adminScriptRes.stdout, '');

    const unknownScriptRes = await runScriptToken(unknownEmail);
    assert.strictEqual(unknownScriptRes.code, 1);
    assert.ok(unknownScriptRes.stderr.includes('User not found'));
    assert.strictEqual(unknownScriptRes.stdout, '');

    const checkRows = await pool.query('SELECT * FROM mcp_tokens WHERE user_id = $1', [adminUser.id]);
    assert.strictEqual(checkRows.rows.length, 0);
  } finally {
    await deleteUserByEmail(adminEmail);
  }
});

test('AC-58: MCP server started with organizer token answers tools/list and tool calls act with organizer permissions', async () => {
  const org1Email = 'ac58_org1@example.com';
  const org2Email = 'ac58_org2@example.com';
  const memEmail = 'ac58_mem@example.com';
  let org1User, org2User, memUser;
  let event1, event2;
  let childProc;

  try {
    org1User = await createUser({ email: org1Email, role: 'organizer' });
    org2User = await createUser({ email: org2Email, role: 'organizer' });
    memUser = await createUser({ email: memEmail, role: 'member' });

    const futureDate = new Date(Date.now() + 86400000).toISOString();
    event1 = await createEvent({
      title: 'Org1 Event',
      startsAt: futureDate,
      location: 'Room 101',
      description: 'Event by Org1',
      capacity: 10,
      organizerId: org1User.id
    });

    event2 = await createEvent({
      title: 'Org2 Event',
      startsAt: futureDate,
      location: 'Room 202',
      description: 'Event by Org2',
      capacity: 10,
      organizerId: org2User.id
    });

    await pool.query('INSERT INTO registrations (user_id, event_id) VALUES ($1, $2)', [memUser.id, event1.id]);

    const org1Token = await createMcpToken(org1Email);

    const requests = [
      { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2024-11-05' } },
      { jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} },
      { jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'list_event_registrations', arguments: { event_id: event1.id } } },
      { jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'list_event_registrations', arguments: { event_id: event2.id } } }
    ];

    const { promise, getChild } = runMcpServerProcess(org1Token, requests, 5000);
    childProc = getChild();
    const result = await promise;
    childProc = result.child || childProc;

    const { responses } = result;
    assert.strictEqual(responses.length, 4);

    // 1. initialize
    assert.strictEqual(responses[0].id, 1);
    assert.ok(responses[0].result);

    // 2. tools/list
    assert.strictEqual(responses[1].id, 2);
    const tools = responses[1].result?.tools || [];
    assert.strictEqual(tools.length, 3);
    const toolNames = tools.map(t => t.name).sort();
    assert.deepStrictEqual(toolNames, ['get_event', 'list_event_registrations', 'list_upcoming_events']);

    // 3. tool call for owned event (event1)
    assert.strictEqual(responses[2].id, 3);
    assert.strictEqual(responses[2].result?.isError, false);
    assert.ok(responses[2].result?.content[0]?.text.includes(memEmail));

    // 4. tool call for unowned event (event2)
    assert.strictEqual(responses[3].id, 4);
    assert.strictEqual(responses[3].result?.isError, true);
    assert.ok(responses[3].result?.content[0]?.text.includes('You do not have permission'));
  } finally {
    if (childProc && childProc.exitCode === null && childProc.signalCode === null) {
      try { childProc.stdin.end(); } catch {}
      try { childProc.kill('SIGKILL'); } catch {}
    }
    if (event1) await deleteEventById(event1.id);
    if (event2) await deleteEventById(event2.id);
    await deleteUserByEmail(org1Email);
    await deleteUserByEmail(org2Email);
    await deleteUserByEmail(memEmail);
  }
});

test('AC-59: MCP server started with missing or unknown MCP_TOKEN stops with "Invalid MCP token", and no tool can be called', async () => {
  let childProc1;
  let childProc2;

  try {
    // 1. Missing MCP_TOKEN
    const p1 = runMcpServerProcess(undefined, [], 5000);
    childProc1 = p1.getChild();
    const res1 = await p1.promise;
    childProc1 = res1.child || childProc1;
    assert.strictEqual(res1.code, 1);
    assert.ok(res1.stderr.includes('Invalid MCP token'));

    // 2. Unknown MCP_TOKEN
    const p2 = runMcpServerProcess('unknown_token_that_does_not_exist', [], 5000);
    childProc2 = p2.getChild();
    const res2 = await p2.promise;
    childProc2 = res2.child || childProc2;
    assert.strictEqual(res2.code, 1);
    assert.ok(res2.stderr.includes('Invalid MCP token'));
  } finally {
    if (childProc1) {
      try { childProc1.stdin.end(); } catch {}
      try { childProc1.kill('SIGKILL'); } catch {}
    }
    if (childProc2) {
      try { childProc2.stdin.end(); } catch {}
      try { childProc2.kill('SIGKILL'); } catch {}
    }
  }
});

test('AC-60: MCP server started with token belonging to admin stops with "The MCP server cannot act as the admin", and no tool can be called', async () => {
  const adminEmail = 'ac60_admin@example.com';
  let adminUser;
  let childProc;

  try {
    adminUser = await createUser({ email: adminEmail, role: 'admin' });

    // Insert the admin token's hash directly with the data function
    const adminToken = crypto.randomBytes(32).toString('hex');
    const adminTokenHash = crypto.createHash('sha256').update(adminToken).digest('hex');
    await insertToken(adminUser.id, adminTokenHash);

    const { promise, getChild } = runMcpServerProcess(adminToken, [], 5000);
    childProc = getChild();
    const res = await promise;
    childProc = res.child || childProc;

    assert.strictEqual(res.code, 1);
    assert.ok(res.stderr.includes('The MCP server cannot act as the admin'));
  } finally {
    if (childProc) {
      try { childProc.stdin.end(); } catch {}
      try { childProc.kill('SIGKILL'); } catch {}
    }
    await deleteUserByEmail(adminEmail);
  }
});

after(() => {
  pool.end();
});
