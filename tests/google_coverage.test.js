import test, { after } from 'node:test';
import assert from 'node:assert';
import request from 'supertest';
import { app } from '../src/app.js';
import { pool } from '../src/data/db.js';
import { deleteUserByEmail } from '../src/data/users.js';
import {
  setGoogleStubs,
  getRedirectUri,
  getGoogleAuthUrl,
  getGoogleUser
} from '../src/services/google.js';

test('google.js - getRedirectUri throws when PUBLIC_BASE_URL is not set or empty', () => {
  const origBaseUrl = process.env.PUBLIC_BASE_URL;

  try {
    delete process.env.PUBLIC_BASE_URL;
    assert.throws(
      () => getRedirectUri(),
      { message: 'PUBLIC_BASE_URL is not set' }
    );

    process.env.PUBLIC_BASE_URL = '';
    assert.throws(
      () => getRedirectUri(),
      { message: 'PUBLIC_BASE_URL is not set' }
    );
  } finally {
    if (origBaseUrl !== undefined) {
      process.env.PUBLIC_BASE_URL = origBaseUrl;
    } else {
      delete process.env.PUBLIC_BASE_URL;
    }
  }
});

test('google.js - getRedirectUri returns normalized callback URI with and without trailing slash', () => {
  const origBaseUrl = process.env.PUBLIC_BASE_URL;

  try {
    process.env.PUBLIC_BASE_URL = 'http://localhost:3000';
    assert.strictEqual(
      getRedirectUri(),
      'http://localhost:3000/auth/google/callback'
    );

    process.env.PUBLIC_BASE_URL = 'http://localhost:3000/';
    assert.strictEqual(
      getRedirectUri(),
      'http://localhost:3000/auth/google/callback'
    );
  } finally {
    if (origBaseUrl !== undefined) {
      process.env.PUBLIC_BASE_URL = origBaseUrl;
    } else {
      delete process.env.PUBLIC_BASE_URL;
    }
  }
});

test('google.js - getGoogleAuthUrl uses stub when googleAuthUrlStub is set', () => {
  try {
    setGoogleStubs(null, (state) => `https://custom.stub.example?state=${state}`);
    const url = getGoogleAuthUrl('my_state_123');
    assert.strictEqual(url, 'https://custom.stub.example?state=my_state_123');
  } finally {
    setGoogleStubs(null, null);
  }
});

test('google.js - getGoogleAuthUrl constructs OAuth URL with GOOGLE_CLIENT_ID and params', () => {
  const origBaseUrl = process.env.PUBLIC_BASE_URL;
  const origClientId = process.env.GOOGLE_CLIENT_ID;

  try {
    setGoogleStubs(null, null);
    process.env.PUBLIC_BASE_URL = 'http://localhost:3000';
    process.env.GOOGLE_CLIENT_ID = 'test_google_client_id_123';

    const url = getGoogleAuthUrl('test_state_abc');
    const parsed = new URL(url);

    assert.strictEqual(parsed.origin, 'https://accounts.google.com');
    assert.strictEqual(parsed.pathname, '/o/oauth2/v2/auth');
    assert.strictEqual(parsed.searchParams.get('client_id'), 'test_google_client_id_123');
    assert.strictEqual(parsed.searchParams.get('redirect_uri'), 'http://localhost:3000/auth/google/callback');
    assert.strictEqual(parsed.searchParams.get('response_type'), 'code');
    assert.strictEqual(parsed.searchParams.get('scope'), 'email profile');
    assert.strictEqual(parsed.searchParams.get('state'), 'test_state_abc');
  } finally {
    setGoogleStubs(null, null);
    if (origBaseUrl !== undefined) {
      process.env.PUBLIC_BASE_URL = origBaseUrl;
    } else {
      delete process.env.PUBLIC_BASE_URL;
    }
    if (origClientId !== undefined) {
      process.env.GOOGLE_CLIENT_ID = origClientId;
    } else {
      delete process.env.GOOGLE_CLIENT_ID;
    }
  }
});

test.skip('google.js - getGoogleAuthUrl falls back to empty string when GOOGLE_CLIENT_ID is unset', () => {
  const origBaseUrl = process.env.PUBLIC_BASE_URL;
  const origClientId = process.env.GOOGLE_CLIENT_ID;

  try {
    setGoogleStubs(null, null);
    process.env.PUBLIC_BASE_URL = 'http://localhost:3000';
    delete process.env.GOOGLE_CLIENT_ID;

    const url = getGoogleAuthUrl('test_state_xyz');
    const parsed = new URL(url);

    assert.strictEqual(parsed.searchParams.get('client_id'), '');
  } finally {
    setGoogleStubs(null, null);
    if (origBaseUrl !== undefined) {
      process.env.PUBLIC_BASE_URL = origBaseUrl;
    } else {
      delete process.env.PUBLIC_BASE_URL;
    }
    if (origClientId !== undefined) {
      process.env.GOOGLE_CLIENT_ID = origClientId;
    } else {
      delete process.env.GOOGLE_CLIENT_ID;
    }
  }
});

test('google.js - getGoogleUser uses stub when googleUserStub is set', async () => {
  try {
    const fakeUser = { googleId: 'stub_id', email: 'stub@example.com', verified: true };
    setGoogleStubs(async (code) => {
      assert.strictEqual(code, 'stubcode');
      return fakeUser;
    }, null);

    const result = await getGoogleUser('stubcode');
    assert.deepStrictEqual(result, fakeUser);
  } finally {
    setGoogleStubs(null, null);
  }
});

test('google.js - getGoogleUser throws when token exchange response is not ok', async () => {
  const origFetch = globalThis.fetch;
  const origBaseUrl = process.env.PUBLIC_BASE_URL;
  const origClientId = process.env.GOOGLE_CLIENT_ID;
  const origClientSecret = process.env.GOOGLE_CLIENT_SECRET;

  try {
    setGoogleStubs(null, null);
    process.env.PUBLIC_BASE_URL = 'http://localhost:3000';
    process.env.GOOGLE_CLIENT_ID = 'client_id_test';
    process.env.GOOGLE_CLIENT_SECRET = 'client_secret_test';

    let tokenFetchCalled = false;
    globalThis.fetch = async (url, options) => {
      if (url === 'https://oauth2.googleapis.com/token') {
        tokenFetchCalled = true;
        assert.strictEqual(options.method, 'POST');
        assert.strictEqual(options.headers['Content-Type'], 'application/x-www-form-urlencoded');
        const body = options.body;
        assert.strictEqual(body.get('code'), 'auth_code_123');
        assert.strictEqual(body.get('client_id'), 'client_id_test');
        assert.strictEqual(body.get('client_secret'), 'client_secret_test');
        assert.strictEqual(body.get('redirect_uri'), 'http://localhost:3000/auth/google/callback');
        assert.strictEqual(body.get('grant_type'), 'authorization_code');
        return {
          ok: false,
          status: 400,
          json: async () => ({ error: 'invalid_grant' })
        };
      }
      throw new Error(`Unexpected fetch call to ${url}`);
    };

    await assert.rejects(
      async () => getGoogleUser('auth_code_123'),
      { message: 'Failed to exchange authorization code for token' }
    );
    assert.strictEqual(tokenFetchCalled, true);
  } finally {
    globalThis.fetch = origFetch;
    setGoogleStubs(null, null);
    if (origBaseUrl !== undefined) {
      process.env.PUBLIC_BASE_URL = origBaseUrl;
    } else {
      delete process.env.PUBLIC_BASE_URL;
    }
    if (origClientId !== undefined) {
      process.env.GOOGLE_CLIENT_ID = origClientId;
    } else {
      delete process.env.GOOGLE_CLIENT_ID;
    }
    if (origClientSecret !== undefined) {
      process.env.GOOGLE_CLIENT_SECRET = origClientSecret;
    } else {
      delete process.env.GOOGLE_CLIENT_SECRET;
    }
  }
});

test.skip('google.js - getGoogleUser throws when userinfo response is not ok', async () => {
  const origFetch = globalThis.fetch;
  const origBaseUrl = process.env.PUBLIC_BASE_URL;
  const origClientId = process.env.GOOGLE_CLIENT_ID;
  const origClientSecret = process.env.GOOGLE_CLIENT_SECRET;

  try {
    setGoogleStubs(null, null);
    process.env.PUBLIC_BASE_URL = 'http://localhost:3000';
    process.env.GOOGLE_CLIENT_ID = 'client_id_test';
    process.env.GOOGLE_CLIENT_SECRET = 'client_secret_test';

    let userinfoCalled = false;
    globalThis.fetch = async (url, options) => {
      if (url === 'https://oauth2.googleapis.com/token') {
        return {
          ok: true,
          status: 200,
          json: async () => ({ access_token: 'fake_access_token_123' })
        };
      }
      if (url === 'https://www.googleapis.com/oauth2/v3/userinfo') {
        userinfoCalled = true;
        assert.strictEqual(options.headers.Authorization, 'Bearer fake_access_token_123');
        return {
          ok: false,
          status: 401,
          json: async () => ({ error: 'invalid_token' })
        };
      }
      throw new Error(`Unexpected fetch call to ${url}`);
    };

    await assert.rejects(
      async () => getGoogleUser('auth_code_123'),
      { message: 'Failed to fetch user info from Google' }
    );
    assert.strictEqual(userinfoCalled, true);
  } finally {
    globalThis.fetch = origFetch;
    setGoogleStubs(null, null);
    if (origBaseUrl !== undefined) {
      process.env.PUBLIC_BASE_URL = origBaseUrl;
    } else {
      delete process.env.PUBLIC_BASE_URL;
    }
    if (origClientId !== undefined) {
      process.env.GOOGLE_CLIENT_ID = origClientId;
    } else {
      delete process.env.GOOGLE_CLIENT_ID;
    }
    if (origClientSecret !== undefined) {
      process.env.GOOGLE_CLIENT_SECRET = origClientSecret;
    } else {
      delete process.env.GOOGLE_CLIENT_SECRET;
    }
  }
});

test('google.js - getGoogleUser returns user with verified true when email_verified is true', async () => {
  const origFetch = globalThis.fetch;
  const origBaseUrl = process.env.PUBLIC_BASE_URL;
  const origClientId = process.env.GOOGLE_CLIENT_ID;
  const origClientSecret = process.env.GOOGLE_CLIENT_SECRET;

  try {
    setGoogleStubs(null, null);
    process.env.PUBLIC_BASE_URL = 'http://localhost:3000';
    process.env.GOOGLE_CLIENT_ID = 'client_id_test';
    process.env.GOOGLE_CLIENT_SECRET = 'client_secret_test';

    globalThis.fetch = async (url) => {
      if (url === 'https://oauth2.googleapis.com/token') {
        return {
          ok: true,
          status: 200,
          json: async () => ({ access_token: 'valid_token' })
        };
      }
      if (url === 'https://www.googleapis.com/oauth2/v3/userinfo') {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            sub: 'gid_verified_999',
            email: 'cov_verified@example.com',
            email_verified: true
          })
        };
      }
      throw new Error(`Unexpected fetch call to ${url}`);
    };

    const user = await getGoogleUser('valid_code');
    assert.deepStrictEqual(user, {
      googleId: 'gid_verified_999',
      email: 'cov_verified@example.com',
      verified: true
    });
  } finally {
    globalThis.fetch = origFetch;
    setGoogleStubs(null, null);
    if (origBaseUrl !== undefined) {
      process.env.PUBLIC_BASE_URL = origBaseUrl;
    } else {
      delete process.env.PUBLIC_BASE_URL;
    }
    if (origClientId !== undefined) {
      process.env.GOOGLE_CLIENT_ID = origClientId;
    } else {
      delete process.env.GOOGLE_CLIENT_ID;
    }
    if (origClientSecret !== undefined) {
      process.env.GOOGLE_CLIENT_SECRET = origClientSecret;
    } else {
      delete process.env.GOOGLE_CLIENT_SECRET;
    }
  }
});

test('google.js - getGoogleUser returns user with verified false when email_verified is false or omitted', async () => {
  const origFetch = globalThis.fetch;
  const origBaseUrl = process.env.PUBLIC_BASE_URL;
  const origClientId = process.env.GOOGLE_CLIENT_ID;
  const origClientSecret = process.env.GOOGLE_CLIENT_SECRET;

  try {
    setGoogleStubs(null, null);
    process.env.PUBLIC_BASE_URL = 'http://localhost:3000';
    process.env.GOOGLE_CLIENT_ID = 'client_id_test';
    process.env.GOOGLE_CLIENT_SECRET = 'client_secret_test';

    // Case 1: email_verified is explicitly false
    globalThis.fetch = async (url) => {
      if (url === 'https://oauth2.googleapis.com/token') {
        return {
          ok: true,
          status: 200,
          json: async () => ({ access_token: 'valid_token_1' })
        };
      }
      if (url === 'https://www.googleapis.com/oauth2/v3/userinfo') {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            sub: 'gid_unverified_888',
            email: 'cov_unverified@example.com',
            email_verified: false
          })
        };
      }
      throw new Error(`Unexpected fetch call to ${url}`);
    };

    const user1 = await getGoogleUser('code_unverified');
    assert.deepStrictEqual(user1, {
      googleId: 'gid_unverified_888',
      email: 'cov_unverified@example.com',
      verified: false
    });

    // Case 2: email_verified is undefined / missing from payload
    globalThis.fetch = async (url) => {
      if (url === 'https://oauth2.googleapis.com/token') {
        return {
          ok: true,
          status: 200,
          json: async () => ({ access_token: 'valid_token_2' })
        };
      }
      if (url === 'https://www.googleapis.com/oauth2/v3/userinfo') {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            sub: 'gid_noprop_777',
            email: 'cov_noprop@example.com'
          })
        };
      }
      throw new Error(`Unexpected fetch call to ${url}`);
    };

    const user2 = await getGoogleUser('code_noprop');
    assert.deepStrictEqual(user2, {
      googleId: 'gid_noprop_777',
      email: 'cov_noprop@example.com',
      verified: false
    });
  } finally {
    globalThis.fetch = origFetch;
    setGoogleStubs(null, null);
    if (origBaseUrl !== undefined) {
      process.env.PUBLIC_BASE_URL = origBaseUrl;
    } else {
      delete process.env.PUBLIC_BASE_URL;
    }
    if (origClientId !== undefined) {
      process.env.GOOGLE_CLIENT_ID = origClientId;
    } else {
      delete process.env.GOOGLE_CLIENT_ID;
    }
    if (origClientSecret !== undefined) {
      process.env.GOOGLE_CLIENT_SECRET = origClientSecret;
    } else {
      delete process.env.GOOGLE_CLIENT_SECRET;
    }
  }
});

test('google.js - HTTP GET /auth/google redirects to accounts.google.com without stubs', async () => {
  const origBaseUrl = process.env.PUBLIC_BASE_URL;
  const origClientId = process.env.GOOGLE_CLIENT_ID;

  try {
    setGoogleStubs(null, null);
    process.env.PUBLIC_BASE_URL = 'http://localhost:3000';
    process.env.GOOGLE_CLIENT_ID = 'route_client_id';

    const agent = request.agent(app);
    const res = await agent.get('/auth/google').redirects(0);

    assert.strictEqual(res.status, 302);
    assert.ok(res.headers.location.startsWith('https://accounts.google.com/o/oauth2/v2/auth?'));
    const parsed = new URL(res.headers.location);
    assert.strictEqual(parsed.searchParams.get('client_id'), 'route_client_id');
    assert.strictEqual(parsed.searchParams.get('redirect_uri'), 'http://localhost:3000/auth/google/callback');
  } finally {
    setGoogleStubs(null, null);
    if (origBaseUrl !== undefined) {
      process.env.PUBLIC_BASE_URL = origBaseUrl;
    } else {
      delete process.env.PUBLIC_BASE_URL;
    }
    if (origClientId !== undefined) {
      process.env.GOOGLE_CLIENT_ID = origClientId;
    } else {
      delete process.env.GOOGLE_CLIENT_ID;
    }
  }
});

test('google.js - HTTP GET /auth/google handles getGoogleAuthUrl throwing (missing PUBLIC_BASE_URL)', async () => {
  const origBaseUrl = process.env.PUBLIC_BASE_URL;

  try {
    setGoogleStubs(null, null);
    delete process.env.PUBLIC_BASE_URL;

    const res = await request(app).get('/auth/google').redirects(0);
    assert.strictEqual(res.status, 302);
    assert.strictEqual(res.headers.location, '/login?error=google_failed');
  } finally {
    setGoogleStubs(null, null);
    if (origBaseUrl !== undefined) {
      process.env.PUBLIC_BASE_URL = origBaseUrl;
    } else {
      delete process.env.PUBLIC_BASE_URL;
    }
  }
});

test('google.js - HTTP GET /auth/google/callback integration with fake fetch signs in verified user', async () => {
  const email = 'cov_http_verified@example.com';
  const googleId = 'gid_http_111';

  const origFetch = globalThis.fetch;
  const origBaseUrl = process.env.PUBLIC_BASE_URL;
  const origClientId = process.env.GOOGLE_CLIENT_ID;
  const origClientSecret = process.env.GOOGLE_CLIENT_SECRET;

  await deleteUserByEmail(email);

  try {
    setGoogleStubs(null, null);
    process.env.PUBLIC_BASE_URL = 'http://localhost:3000';
    process.env.GOOGLE_CLIENT_ID = 'http_cid';
    process.env.GOOGLE_CLIENT_SECRET = 'http_secret';

    globalThis.fetch = async (url) => {
      if (url === 'https://oauth2.googleapis.com/token') {
        return {
          ok: true,
          status: 200,
          json: async () => ({ access_token: 'tok_http_111' })
        };
      }
      if (url === 'https://www.googleapis.com/oauth2/v3/userinfo') {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            sub: googleId,
            email,
            email_verified: true
          })
        };
      }
      throw new Error(`Unexpected fetch call to ${url}`);
    };

    const agent = request.agent(app);
    const initRes = await agent.get('/auth/google').redirects(0);
    const state = new URL(initRes.headers.location).searchParams.get('state');

    const cbRes = await agent.get(`/auth/google/callback?code=http_code_111&state=${state}`).redirects(0);
    assert.strictEqual(cbRes.status, 302);
    assert.strictEqual(cbRes.headers.location, '/events');

    const userRes = await pool.query('SELECT * FROM users WHERE email = $1', [email]);
    assert.strictEqual(userRes.rows.length, 1);
    assert.strictEqual(userRes.rows[0].google_id, googleId);
    assert.strictEqual(userRes.rows[0].role, 'member');
  } finally {
    await deleteUserByEmail(email);
    globalThis.fetch = origFetch;
    setGoogleStubs(null, null);
    if (origBaseUrl !== undefined) {
      process.env.PUBLIC_BASE_URL = origBaseUrl;
    } else {
      delete process.env.PUBLIC_BASE_URL;
    }
    if (origClientId !== undefined) {
      process.env.GOOGLE_CLIENT_ID = origClientId;
    } else {
      delete process.env.GOOGLE_CLIENT_ID;
    }
    if (origClientSecret !== undefined) {
      process.env.GOOGLE_CLIENT_SECRET = origClientSecret;
    } else {
      delete process.env.GOOGLE_CLIENT_SECRET;
    }
  }
});

test('google.js - HTTP GET /auth/google/callback integration with fake fetch handles unverified Google user', async () => {
  const email = 'cov_http_unverified@example.com';
  const googleId = 'gid_http_222';

  const origFetch = globalThis.fetch;
  const origBaseUrl = process.env.PUBLIC_BASE_URL;
  const origClientId = process.env.GOOGLE_CLIENT_ID;
  const origClientSecret = process.env.GOOGLE_CLIENT_SECRET;

  await deleteUserByEmail(email);

  try {
    setGoogleStubs(null, null);
    process.env.PUBLIC_BASE_URL = 'http://localhost:3000';
    process.env.GOOGLE_CLIENT_ID = 'http_cid';
    process.env.GOOGLE_CLIENT_SECRET = 'http_secret';

    globalThis.fetch = async (url) => {
      if (url === 'https://oauth2.googleapis.com/token') {
        return {
          ok: true,
          status: 200,
          json: async () => ({ access_token: 'tok_http_222' })
        };
      }
      if (url === 'https://www.googleapis.com/oauth2/v3/userinfo') {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            sub: googleId,
            email,
            email_verified: false
          })
        };
      }
      throw new Error(`Unexpected fetch call to ${url}`);
    };

    const agent = request.agent(app);
    const initRes = await agent.get('/auth/google').redirects(0);
    const state = new URL(initRes.headers.location).searchParams.get('state');

    const cbRes = await agent.get(`/auth/google/callback?code=http_code_222&state=${state}`).redirects(0);
    assert.strictEqual(cbRes.status, 302);
    assert.strictEqual(cbRes.headers.location, '/login?error=unverified');

    const userRes = await pool.query('SELECT * FROM users WHERE email = $1', [email]);
    assert.strictEqual(userRes.rows.length, 0);
  } finally {
    await deleteUserByEmail(email);
    globalThis.fetch = origFetch;
    setGoogleStubs(null, null);
    if (origBaseUrl !== undefined) {
      process.env.PUBLIC_BASE_URL = origBaseUrl;
    } else {
      delete process.env.PUBLIC_BASE_URL;
    }
    if (origClientId !== undefined) {
      process.env.GOOGLE_CLIENT_ID = origClientId;
    } else {
      delete process.env.GOOGLE_CLIENT_ID;
    }
    if (origClientSecret !== undefined) {
      process.env.GOOGLE_CLIENT_SECRET = origClientSecret;
    } else {
      delete process.env.GOOGLE_CLIENT_SECRET;
    }
  }
});

test('google.js - HTTP GET /auth/google/callback integration handles token exchange failure', async () => {
  const origFetch = globalThis.fetch;
  const origBaseUrl = process.env.PUBLIC_BASE_URL;
  const origClientId = process.env.GOOGLE_CLIENT_ID;
  const origClientSecret = process.env.GOOGLE_CLIENT_SECRET;

  try {
    setGoogleStubs(null, null);
    process.env.PUBLIC_BASE_URL = 'http://localhost:3000';
    process.env.GOOGLE_CLIENT_ID = 'http_cid';
    process.env.GOOGLE_CLIENT_SECRET = 'http_secret';

    globalThis.fetch = async (url) => {
      if (url === 'https://oauth2.googleapis.com/token') {
        return {
          ok: false,
          status: 400,
          json: async () => ({ error: 'invalid_grant' })
        };
      }
      throw new Error(`Unexpected fetch call to ${url}`);
    };

    const agent = request.agent(app);
    const initRes = await agent.get('/auth/google').redirects(0);
    const state = new URL(initRes.headers.location).searchParams.get('state');

    const cbRes = await agent.get(`/auth/google/callback?code=bad_token_code&state=${state}`).redirects(0);
    assert.strictEqual(cbRes.status, 302);
    assert.strictEqual(cbRes.headers.location, '/login?error=google_failed');
  } finally {
    globalThis.fetch = origFetch;
    setGoogleStubs(null, null);
    if (origBaseUrl !== undefined) {
      process.env.PUBLIC_BASE_URL = origBaseUrl;
    } else {
      delete process.env.PUBLIC_BASE_URL;
    }
    if (origClientId !== undefined) {
      process.env.GOOGLE_CLIENT_ID = origClientId;
    } else {
      delete process.env.GOOGLE_CLIENT_ID;
    }
    if (origClientSecret !== undefined) {
      process.env.GOOGLE_CLIENT_SECRET = origClientSecret;
    } else {
      delete process.env.GOOGLE_CLIENT_SECRET;
    }
  }
});

after(async () => {
  setGoogleStubs(null, null);
  await pool.end();
});
