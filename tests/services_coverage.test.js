import test, { after } from 'node:test';
import assert from 'node:assert';
import request from 'supertest';
import bcryptjs from 'bcryptjs';
import { app } from '../src/app.js';
import { pool } from '../src/data/db.js';
import { deleteUserByEmail } from '../src/data/users.js';
import { createEvent, deleteEventById } from '../src/data/events.js';
import { withdrawFromEvent } from '../src/services/events.js';
import { setPosterStub, resetPosterStub } from '../src/services/poster.js';

const samplePngBase64 = Buffer.from('fake png image data').toString('base64');

// --- Auth Coverage ---

test('services_coverage: auth.js - missing email or password on signup (12-13)', async () => {
  const resNoEmail = await request(app)
    .post('/api/auth/signup')
    .send({ password: 'password123' });
  assert.strictEqual(resNoEmail.status, 400);
  assert.deepStrictEqual(resNoEmail.body, { success: false, error: 'Email and password are required' });

  const resNoPassword = await request(app)
    .post('/api/auth/signup')
    .send({ email: 'cov_no_pwd@example.com' });
  assert.strictEqual(resNoPassword.status, 400);
  assert.deepStrictEqual(resNoPassword.body, { success: false, error: 'Email and password are required' });
});

test('services_coverage: auth.js - signing up with existing email (16-17)', async () => {
  const email = 'cov_existing_user@example.com';
  const hashedPassword = await bcryptjs.hash('password123', 10);
  await pool.query('INSERT INTO users (email, password_hash, role) VALUES ($1, $2, $3)', [email, hashedPassword, 'member']);

  try {
    const res = await request(app)
      .post('/api/auth/signup')
      .send({ email, password: 'password123' });
    assert.strictEqual(res.status, 400);
    assert.deepStrictEqual(res.body, { success: false, error: 'E-mail already in use' });
  } finally {
    await deleteUserByEmail(email);
  }
});

test('services_coverage: auth.js - missing email or password on login (25-26)', async () => {
  const resNoEmail = await request(app)
    .post('/api/auth/login')
    .send({ password: 'password123' });
  assert.strictEqual(resNoEmail.status, 401);
  assert.deepStrictEqual(resNoEmail.body, { success: false, error: 'Wrong e-mail or password' });

  const resNoPassword = await request(app)
    .post('/api/auth/login')
    .send({ email: 'cov_no_pwd@example.com' });
  assert.strictEqual(resNoPassword.status, 401);
  assert.deepStrictEqual(resNoPassword.body, { success: false, error: 'Wrong e-mail or password' });
});

test('services_coverage: auth.js - nonexistent user or null password_hash on login (29-30)', async () => {
  // 1. Nonexistent user (!user)
  const resNonexistent = await request(app)
    .post('/api/auth/login')
    .send({ email: 'cov_nonexistent_user@example.com', password: 'password123' });
  assert.strictEqual(resNonexistent.status, 401);
  assert.deepStrictEqual(resNonexistent.body, { success: false, error: 'Wrong e-mail or password' });

  // 2. User with null password_hash (!user.password_hash)
  const googleEmail = 'cov_google_only@example.com';
  await pool.query('INSERT INTO users (email, google_id, role) VALUES ($1, $2, $3)', [googleEmail, 'gid_123', 'member']);
  try {
    const resGoogle = await request(app)
      .post('/api/auth/login')
      .send({ email: googleEmail, password: 'password123' });
    assert.strictEqual(resGoogle.status, 401);
    assert.deepStrictEqual(resGoogle.body, { success: false, error: 'Wrong e-mail or password' });
  } finally {
    await deleteUserByEmail(googleEmail);
  }
});

// --- Events Coverage ---

test('services_coverage: events.js - signUpForEvent nonexistent event (53-54)', async () => {
  const email = 'cov_signup_noevent@example.com';
  const hashedPassword = await bcryptjs.hash('password123', 10);
  await pool.query('INSERT INTO users (email, password_hash, role) VALUES ($1, $2, $3)', [email, hashedPassword, 'member']);

  const agent = request.agent(app);
  try {
    await agent.post('/api/auth/login').send({ email, password: 'password123' });
    const res = await agent.post('/api/events/999999/signup');
    assert.strictEqual(res.status, 404);
    assert.strictEqual(res.body.error, 'Event not found');
  } finally {
    await deleteUserByEmail(email);
  }
});

test('services_coverage: events.js - withdrawFromEvent user role check (94-95)', async () => {
  const orgEmail = 'cov_org_withdraw@example.com';
  const adminEmail = 'cov_admin_withdraw@example.com';
  const hashedPassword = await bcryptjs.hash('password123', 10);
  await pool.query('INSERT INTO users (email, password_hash, role) VALUES ($1, $2, $3)', [orgEmail, hashedPassword, 'organizer']);
  await pool.query('INSERT INTO users (email, password_hash, role) VALUES ($1, $2, $3)', [adminEmail, hashedPassword, 'admin']);

  const agentOrg = request.agent(app);
  const agentAdmin = request.agent(app);

  try {
    // 1. Organizer role check
    await agentOrg.post('/api/auth/login').send({ email: orgEmail, password: 'password123' });
    const resOrg = await agentOrg.delete('/api/events/1/signup');
    assert.strictEqual(resOrg.status, 403);
    assert.strictEqual(resOrg.body.error, 'You do not have permission');

    // 2. Admin role check
    await agentAdmin.post('/api/auth/login').send({ email: adminEmail, password: 'password123' });
    const resAdmin = await agentAdmin.delete('/api/events/1/signup');
    assert.strictEqual(resAdmin.status, 403);
    assert.strictEqual(resAdmin.body.error, 'You do not have permission');

    // 3. User null check (!user) via direct service call
    await assert.rejects(
      async () => { await withdrawFromEvent(999999, 1); },
      { message: 'You do not have permission' }
    );
  } finally {
    await deleteUserByEmail(orgEmail);
    await deleteUserByEmail(adminEmail);
  }
});

test('services_coverage: events.js - withdrawFromEvent nonexistent event (100-101)', async () => {
  const email = 'cov_withdraw_noevent@example.com';
  const hashedPassword = await bcryptjs.hash('password123', 10);
  await pool.query('INSERT INTO users (email, password_hash, role) VALUES ($1, $2, $3)', [email, hashedPassword, 'member']);

  const agent = request.agent(app);
  try {
    await agent.post('/api/auth/login').send({ email, password: 'password123' });
    const res = await agent.delete('/api/events/999999/signup');
    assert.strictEqual(res.status, 404);
    assert.strictEqual(res.body.error, 'Event not found');
  } finally {
    await deleteUserByEmail(email);
  }
});

test('services_coverage: events.js - withdrawFromEvent when not signed up (109-110)', async () => {
  const email = 'cov_withdraw_notsigned@example.com';
  const hashedPassword = await bcryptjs.hash('password123', 10);
  const userResult = await pool.query('INSERT INTO users (email, password_hash, role) VALUES ($1, $2, $3) RETURNING id', [email, hashedPassword, 'member']);
  const userId = userResult.rows[0].id;

  const event = await createEvent({
    title: 'Cov Not Signed Up Event',
    startsAt: new Date(Date.now() + 86400000).toISOString(),
    location: 'Studio A',
    description: 'Desc',
    capacity: 5,
    organizerId: userId
  });

  const agent = request.agent(app);
  try {
    await agent.post('/api/auth/login').send({ email, password: 'password123' });
    const res = await agent.delete(`/api/events/${event.id}/signup`);
    assert.strictEqual(res.status, 409);
    assert.strictEqual(res.body.error, 'You are not signed up');
  } finally {
    await deleteEventById(event.id);
    await deleteUserByEmail(email);
  }
});

test('services_coverage: events.js - createEventService empty description (133-134)', async () => {
  const email = 'cov_create_nodesc@example.com';
  const hashedPassword = await bcryptjs.hash('password123', 10);
  await pool.query('INSERT INTO users (email, password_hash, role) VALUES ($1, $2, $3)', [email, hashedPassword, 'organizer']);

  const agent = request.agent(app);
  try {
    await agent.post('/api/auth/login').send({ email, password: 'password123' });
    const res = await agent.post('/api/events').send({
      title: 'Valid Title',
      starts_at: new Date(Date.now() + 86400000).toISOString(),
      location: 'Studio A',
      description: '',
      capacity: 5
    });
    assert.strictEqual(res.status, 400);
    assert.strictEqual(res.body.error, 'Description must not be empty');
  } finally {
    await deleteUserByEmail(email);
  }
});

test('services_coverage: events.js - createEventService empty location (126-127)', async () => {
  const email = 'cov_create_noloc@example.com';
  const hashedPassword = await bcryptjs.hash('password123', 10);
  await pool.query('INSERT INTO users (email, password_hash, role) VALUES ($1, $2, $3)', [email, hashedPassword, 'organizer']);

  const agent = request.agent(app);
  try {
    await agent.post('/api/auth/login').send({ email, password: 'password123' });
    const res = await agent.post('/api/events').send({
      title: 'Valid Title',
      starts_at: new Date(Date.now() + 86400000).toISOString(),
      location: '',
      description: 'Desc',
      capacity: 5
    });
    assert.strictEqual(res.status, 400);
    assert.strictEqual(res.body.error, 'Location must not be empty');
  } finally {
    await deleteUserByEmail(email);
  }
});

test('services_coverage: events.js - createEventService invalid startsAt date (137-138)', async () => {
  const email = 'cov_create_bad_date@example.com';
  const hashedPassword = await bcryptjs.hash('password123', 10);
  await pool.query('INSERT INTO users (email, password_hash, role) VALUES ($1, $2, $3)', [email, hashedPassword, 'organizer']);

  const agent = request.agent(app);
  try {
    await agent.post('/api/auth/login').send({ email, password: 'password123' });
    const res = await agent.post('/api/events').send({
      title: 'Valid Title',
      starts_at: 'not-a-valid-date',
      location: 'Studio A',
      description: 'Desc',
      capacity: 5
    });
    assert.strictEqual(res.status, 400);
    assert.strictEqual(res.body.error, 'Start time must be in the future');
  } finally {
    await deleteUserByEmail(email);
  }
});

test('services_coverage: events.js - updateEventService validation, not found, and past event (167-204)', async () => {
  const email = 'cov_org_update@example.com';
  const hashedPassword = await bcryptjs.hash('password123', 10);
  const uResult = await pool.query('INSERT INTO users (email, password_hash, role) VALUES ($1, $2, $3) RETURNING id', [email, hashedPassword, 'organizer']);
  const orgId = uResult.rows[0].id;

  const event = await createEvent({
    title: 'Cov Update Event',
    startsAt: new Date(Date.now() + 86400000).toISOString(),
    location: 'Studio A',
    description: 'Desc',
    capacity: 5,
    organizerId: orgId
  });

  const pastEvent = await createEvent({
    title: 'Cov Past Update Event',
    startsAt: new Date(Date.now() - 3600000).toISOString(),
    location: 'Studio A',
    description: 'Desc',
    capacity: 5,
    organizerId: orgId
  });

  const agent = request.agent(app);
  try {
    await agent.post('/api/auth/login').send({ email, password: 'password123' });

    // 167-168: Nonexistent event
    const res404 = await agent.put('/api/events/999999').send({
      title: 'Valid', starts_at: new Date(Date.now() + 86400000).toISOString(), location: 'Loc', description: 'Desc', capacity: 5
    });
    assert.strictEqual(res404.status, 404);
    assert.strictEqual(res404.body.error, 'Event not found');

    // 177-179: Event has already started
    const resStarted = await agent.put(`/api/events/${pastEvent.id}`).send({
      title: 'Valid', starts_at: new Date(Date.now() + 86400000).toISOString(), location: 'Loc', description: 'Desc', capacity: 5
    });
    assert.strictEqual(resStarted.status, 400);
    assert.strictEqual(resStarted.body.error, 'This event has already started');

    // 181-182: Invalid capacity (non-integer and < 1)
    const resCapNotInt = await agent.put(`/api/events/${event.id}`).send({
      title: 'Valid', starts_at: new Date(Date.now() + 86400000).toISOString(), location: 'Loc', description: 'Desc', capacity: 'not-a-number'
    });
    assert.strictEqual(resCapNotInt.status, 400);
    assert.strictEqual(resCapNotInt.body.error, 'Limit must be at least 1');

    const resCapZero = await agent.put(`/api/events/${event.id}`).send({
      title: 'Valid', starts_at: new Date(Date.now() + 86400000).toISOString(), location: 'Loc', description: 'Desc', capacity: 0
    });
    assert.strictEqual(resCapZero.status, 400);
    assert.strictEqual(resCapZero.body.error, 'Limit must be at least 1');

    // 186-187: Empty title
    const resTitle = await agent.put(`/api/events/${event.id}`).send({
      title: '   ', starts_at: new Date(Date.now() + 86400000).toISOString(), location: 'Loc', description: 'Desc', capacity: 5
    });
    assert.strictEqual(resTitle.status, 400);
    assert.strictEqual(resTitle.body.error, 'Title must not be empty');

    // 190-191: Empty location
    const resLoc = await agent.put(`/api/events/${event.id}`).send({
      title: 'Valid', starts_at: new Date(Date.now() + 86400000).toISOString(), location: '', description: 'Desc', capacity: 5
    });
    assert.strictEqual(resLoc.status, 400);
    assert.strictEqual(resLoc.body.error, 'Location must not be empty');

    // 194-195: Empty description
    const resDesc = await agent.put(`/api/events/${event.id}`).send({
      title: 'Valid', starts_at: new Date(Date.now() + 86400000).toISOString(), location: 'Loc', description: '', capacity: 5
    });
    assert.strictEqual(resDesc.status, 400);
    assert.strictEqual(resDesc.body.error, 'Description must not be empty');

    // 198-199: Invalid startsAt and past startsAt
    const resDateInvalid = await agent.put(`/api/events/${event.id}`).send({
      title: 'Valid', starts_at: 'invalid-date', location: 'Loc', description: 'Desc', capacity: 5
    });
    assert.strictEqual(resDateInvalid.status, 400);
    assert.strictEqual(resDateInvalid.body.error, 'Start time must be in the future');

    const resDatePast = await agent.put(`/api/events/${event.id}`).send({
      title: 'Valid', starts_at: '2020-01-01T00:00:00Z', location: 'Loc', description: 'Desc', capacity: 5
    });
    assert.strictEqual(resDatePast.status, 400);
    assert.strictEqual(resDatePast.body.error, 'Start time must be in the future');

    // 203-204: Limit lower than number of sign-ups
    const memEmail = 'cov_temp_member@example.com';
    const mRes = await pool.query('INSERT INTO users (email, password_hash, role) VALUES ($1, $2, $3) RETURNING id', [memEmail, hashedPassword, 'member']);
    await pool.query('INSERT INTO registrations (user_id, event_id) VALUES ($1, $2)', [orgId, event.id]);
    await pool.query('INSERT INTO registrations (user_id, event_id) VALUES ($1, $2)', [mRes.rows[0].id, event.id]);

    const resCapBelowReg = await agent.put(`/api/events/${event.id}`).send({
      title: 'Valid', starts_at: new Date(Date.now() + 86400000).toISOString(), location: 'Loc', description: 'Desc', capacity: 1
    });
    assert.strictEqual(resCapBelowReg.status, 409);
    assert.strictEqual(resCapBelowReg.body.error, 'Limit cannot be lower than the number of sign-ups');

    await pool.query('DELETE FROM registrations WHERE event_id = $1', [event.id]);
    await deleteUserByEmail(memEmail);
  } finally {
    await pool.query('DELETE FROM registrations WHERE event_id = $1', [event.id]);
    await deleteUserByEmail('cov_temp_member@example.com');
    await deleteEventById(event.id);
    await deleteEventById(pastEvent.id);
    await deleteUserByEmail(email);
  }
});

test('services_coverage: events.js - cancelEventService nonexistent event and already started (232-233, 246-247)', async () => {
  const email = 'cov_cancel_cases@example.com';
  const hashedPassword = await bcryptjs.hash('password123', 10);
  const uRes = await pool.query('INSERT INTO users (email, password_hash, role) VALUES ($1, $2, $3) RETURNING id', [email, hashedPassword, 'organizer']);
  const orgId = uRes.rows[0].id;

  const pastEvent = await createEvent({
    title: 'Past Event',
    startsAt: new Date(Date.now() - 3600000).toISOString(),
    location: 'Studio A',
    description: 'Desc',
    capacity: 5,
    organizerId: orgId
  });

  const agent = request.agent(app);
  try {
    await agent.post('/api/auth/login').send({ email, password: 'password123' });

    // 232-233: Nonexistent event via POST /api/events/:id/cancel
    const res404 = await agent.post('/api/events/999999/cancel');
    assert.strictEqual(res404.status, 404);
    assert.strictEqual(res404.body.error, 'Event not found');

    // 246-247: Already started event via POST /api/events/:id/cancel
    const resStarted = await agent.post(`/api/events/${pastEvent.id}/cancel`);
    assert.strictEqual(resStarted.status, 400);
    assert.strictEqual(resStarted.body.error, 'This event has already started');
  } finally {
    await deleteEventById(pastEvent.id);
    await deleteUserByEmail(email);
  }
});

test('services_coverage: events.js - getEventSignups nonexistent event (262-263)', async () => {
  const email = 'cov_signups_noevent@example.com';
  const hashedPassword = await bcryptjs.hash('password123', 10);
  await pool.query('INSERT INTO users (email, password_hash, role) VALUES ($1, $2, $3)', [email, hashedPassword, 'organizer']);

  const agent = request.agent(app);
  try {
    await agent.post('/api/auth/login').send({ email, password: 'password123' });
    const res = await agent.get('/api/events/999999/signups');
    assert.strictEqual(res.status, 404);
    assert.strictEqual(res.body.error, 'Event not found');
  } finally {
    await deleteUserByEmail(email);
  }
});

test('services_coverage: events.js - removeMemberFromEvent nonexistent event (284-285)', async () => {
  const email = 'cov_remove_noevent@example.com';
  const hashedPassword = await bcryptjs.hash('password123', 10);
  await pool.query('INSERT INTO users (email, password_hash, role) VALUES ($1, $2, $3)', [email, hashedPassword, 'organizer']);

  const agent = request.agent(app);
  try {
    await agent.post('/api/auth/login').send({ email, password: 'password123' });
    const res = await agent.delete('/api/events/999999/signups/1');
    assert.strictEqual(res.status, 404);
    assert.strictEqual(res.body.error, 'Event not found');
  } finally {
    await deleteUserByEmail(email);
  }
});

// --- Poster Coverage ---

test('services_coverage: poster.js - non-object JSON and startsAt parsing (105-106, 112-113)', async () => {
  const orgEmail = 'cov_poster_org@example.com';
  const hashedPassword = await bcryptjs.hash('password123', 10);
  await pool.query('INSERT INTO users (email, password_hash, role) VALUES ($1, $2, $3)', [orgEmail, hashedPassword, 'organizer']);

  const agent = request.agent(app);
  const origKey = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = 'test-key';

  try {
    await agent.post('/api/auth/login').send({ email: orgEmail, password: 'password123' });

    // 105-106: Parsed JSON is not an object (e.g. JSON string)
    setPosterStub(async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        candidates: [{ content: { parts: [{ text: JSON.stringify('just a string') }] } }]
      })
    }));

    const resStr = await agent.post('/api/events/poster').send({
      image: samplePngBase64,
      mimeType: 'image/png'
    });
    assert.strictEqual(resStr.status, 200);
    assert.strictEqual(resStr.body.note, 'Could not read the poster. Please type the details');

    // 105-106: Parsed JSON is null
    setPosterStub(async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        candidates: [{ content: { parts: [{ text: JSON.stringify(null) }] } }]
      })
    }));

    const resNull = await agent.post('/api/events/poster').send({
      image: samplePngBase64,
      mimeType: 'image/png'
    });
    assert.strictEqual(resNull.status, 200);
    assert.strictEqual(resNull.body.note, 'Could not read the poster. Please type the details');

    // 112-113: Valid starts_at ISO string
    setPosterStub(async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        candidates: [{ content: { parts: [{ text: JSON.stringify({
          title: 'Event A', starts_at: '2026-12-15T10:00:00Z', location: 'Hall A'
        }) }] } }]
      })
    }));

    const resValidDate = await agent.post('/api/events/poster').send({
      image: samplePngBase64,
      mimeType: 'image/png'
    });
    assert.strictEqual(resValidDate.status, 200);
    assert.strictEqual(resValidDate.body.starts_at, '2026-12-15T10:00:00Z');

    // 112-113: Invalid starts_at string
    setPosterStub(async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        candidates: [{ content: { parts: [{ text: JSON.stringify({
          title: 'Event B', starts_at: 'invalid-date', location: 'Hall B'
        }) }] } }]
      })
    }));

    const resInvalidDate = await agent.post('/api/events/poster').send({
      image: samplePngBase64,
      mimeType: 'image/png'
    });
    assert.strictEqual(resInvalidDate.status, 200);
    assert.strictEqual(resInvalidDate.body.starts_at, '');

    // 112-113: Non-string starts_at (e.g. number)
    setPosterStub(async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        candidates: [{ content: { parts: [{ text: JSON.stringify({
          title: 'Event C', starts_at: 12345, location: 'Hall C'
        }) }] } }]
      })
    }));

    const resNonStringDate = await agent.post('/api/events/poster').send({
      image: samplePngBase64,
      mimeType: 'image/png'
    });
    assert.strictEqual(resNonStringDate.status, 200);
    assert.strictEqual(resNonStringDate.body.starts_at, '');
  } finally {
    if (origKey !== undefined) {
      process.env.GEMINI_API_KEY = origKey;
    } else {
      delete process.env.GEMINI_API_KEY;
    }
    resetPosterStub();
    await deleteUserByEmail(orgEmail);
  }
});

test('services_coverage: poster.js - model reply without text or with non-string text (105-106)', async () => {
  const orgEmail = 'cov_poster_notext@example.com';
  const hashedPassword = await bcryptjs.hash('password123', 10);
  await pool.query('INSERT INTO users (email, password_hash, role) VALUES ($1, $2, $3)', [orgEmail, hashedPassword, 'organizer']);

  const agent = request.agent(app);
  const origKey = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = 'test-key';

  try {
    await agent.post('/api/auth/login').send({ email: orgEmail, password: 'password123' });

    // !rawText: the model returns no candidates
    setPosterStub(async () => ({
      ok: true,
      status: 200,
      json: async () => ({ candidates: [] })
    }));
    const resEmpty = await agent.post('/api/events/poster').send({ image: samplePngBase64, mimeType: 'image/png' });
    assert.strictEqual(resEmpty.status, 200);
    assert.strictEqual(resEmpty.body.note, 'Could not read the poster. Please type the details');

    // typeof rawText !== 'string': the text is a number
    setPosterStub(async () => ({
      ok: true,
      status: 200,
      json: async () => ({ candidates: [{ content: { parts: [{ text: 12345 }] } }] })
    }));
    const resNumber = await agent.post('/api/events/poster').send({ image: samplePngBase64, mimeType: 'image/png' });
    assert.strictEqual(resNumber.status, 200);
    assert.strictEqual(resNumber.body.note, 'Could not read the poster. Please type the details');
  } finally {
    if (origKey !== undefined) {
      process.env.GEMINI_API_KEY = origKey;
    } else {
      delete process.env.GEMINI_API_KEY;
    }
    resetPosterStub();
    await deleteUserByEmail(orgEmail);
  }
});

test('services_coverage: poster.js - model name, real fetch path, non-string title and location (63, 87, 115, 120)', async () => {
  const orgEmail = 'cov_poster_branches@example.com';
  const hashedPassword = await bcryptjs.hash('password123', 10);
  await pool.query('INSERT INTO users (email, password_hash, role) VALUES ($1, $2, $3)', [orgEmail, hashedPassword, 'organizer']);

  const agent = request.agent(app);
  const origKey = process.env.GEMINI_API_KEY;
  const origModel = process.env.GEMINI_MODEL;
  const origFetch = globalThis.fetch;
  process.env.GEMINI_API_KEY = 'test-key';

  const reply = (obj) => ({
    ok: true,
    status: 200,
    json: async () => ({ candidates: [{ content: { parts: [{ text: JSON.stringify(obj) }] } }] })
  });
  const upload = () => agent.post('/api/events/poster').send({ image: samplePngBase64, mimeType: 'image/png' });

  try {
    await agent.post('/api/auth/login').send({ email: orgEmail, password: 'password123' });

    // 63: GEMINI_MODEL is set -> that model is used
    let calledUrl = '';
    setPosterStub(async (url) => { calledUrl = String(url); return reply({ title: 'A', starts_at: '', location: 'B' }); });
    process.env.GEMINI_MODEL = 'test-model-x';
    await upload();
    assert.ok(calledUrl.includes('test-model-x'));

    // 63: GEMINI_MODEL is missing -> the default model is used
    delete process.env.GEMINI_MODEL;
    await upload();
    assert.ok(calledUrl.includes('gemini-3.8-flash'));

    // 115, 120: title and location are not strings -> empty strings
    setPosterStub(async () => reply({ title: 123, starts_at: '2026-12-15T10:00:00Z', location: null }));
    const resTypes = await upload();
    assert.strictEqual(resTypes.status, 200);
    assert.strictEqual(resTypes.body.title, '');
    assert.strictEqual(resTypes.body.location, '');

    // 87: no stub -> the global fetch is used (replaced here, so no real network call)
    resetPosterStub();
    let globalFetchCalled = false;
    globalThis.fetch = async () => { globalFetchCalled = true; return reply({ title: 'G', starts_at: '', location: 'H' }); };
    const resGlobal = await upload();
    assert.strictEqual(resGlobal.status, 200);
    assert.strictEqual(globalFetchCalled, true);
    assert.strictEqual(resGlobal.body.title, 'G');
  } finally {
    globalThis.fetch = origFetch;
    if (origKey !== undefined) process.env.GEMINI_API_KEY = origKey; else delete process.env.GEMINI_API_KEY;
    if (origModel !== undefined) process.env.GEMINI_MODEL = origModel; else delete process.env.GEMINI_MODEL;
    resetPosterStub();
    await deleteUserByEmail(orgEmail);
  }
});

after(() => {
  pool.end();
});
