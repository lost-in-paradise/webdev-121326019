import test, { after } from 'node:test';
import assert from 'node:assert';
import request from 'supertest';
import bcryptjs from 'bcryptjs';
import { app } from '../src/app.js';
import { pool } from '../src/data/db.js';
import { deleteUserByEmail } from '../src/data/users.js';
import { createEvent, deleteEventById } from '../src/data/events.js';

test('AC-61: a member signs up for one of two upcoming events; /api/events returns is_signed_up true for that event and false for the other', async () => {
  const memberEmail = 'ac61_member@example.com';
  const orgEmail = 'ac61_org@example.com';
  const hashedPassword = await bcryptjs.hash('password123', 10);

  let event1;
  let event2;

  try {
    await pool.query(
      'INSERT INTO users (email, password_hash, role) VALUES ($1, $2, $3)',
      [memberEmail, hashedPassword, 'member']
    );

    const orgRes = await pool.query(
      'INSERT INTO users (email, password_hash, role) VALUES ($1, $2, $3) RETURNING id',
      [orgEmail, hashedPassword, 'organizer']
    );
    const orgId = orgRes.rows[0].id;

    event1 = await createEvent({
      title: 'AC-61 Event 1',
      startsAt: new Date(Date.now() + 3600000 * 24).toISOString(),
      location: 'Room A',
      description: 'First event',
      capacity: 10,
      organizerId: orgId
    });

    event2 = await createEvent({
      title: 'AC-61 Event 2',
      startsAt: new Date(Date.now() + 3600000 * 48).toISOString(),
      location: 'Room B',
      description: 'Second event',
      capacity: 10,
      organizerId: orgId
    });

    const agent = request.agent(app);
    await agent.post('/api/auth/login').send({ email: memberEmail, password: 'password123' });

    const signupRes = await agent.post(`/api/events/${event1.id}/signup`);
    assert.strictEqual(signupRes.status, 201);
    assert.strictEqual(signupRes.body.success, true);

    const listRes = await agent.get('/api/events');
    assert.strictEqual(listRes.status, 200);
    assert.strictEqual(listRes.body.success, true);

    const found1 = listRes.body.events.find(e => e.id === event1.id);
    const found2 = listRes.body.events.find(e => e.id === event2.id);

    assert.ok(found1);
    assert.ok(found2);
    assert.strictEqual(found1.is_signed_up, true);
    assert.strictEqual(found2.is_signed_up, false);
  } finally {
    if (event1?.id && event2?.id) {
      await pool.query('DELETE FROM registrations WHERE event_id IN ($1, $2)', [event1.id, event2.id]);
    } else if (event1?.id) {
      await pool.query('DELETE FROM registrations WHERE event_id = $1', [event1.id]);
    } else if (event2?.id) {
      await pool.query('DELETE FROM registrations WHERE event_id = $1', [event2.id]);
    }
    if (event1?.id) await deleteEventById(event1.id);
    if (event2?.id) await deleteEventById(event2.id);
    await deleteUserByEmail(memberEmail);
    await deleteUserByEmail(orgEmail);
  }
});

test('AC-62: an event with capacity 1 is filled by another member; for a second member /api/events returns free_places 0 and is_signed_up false for it', async () => {
  const member1Email = 'ac62_member1@example.com';
  const member2Email = 'ac62_member2@example.com';
  const orgEmail = 'ac62_org@example.com';
  const hashedPassword = await bcryptjs.hash('password123', 10);

  let event;

  try {
    await pool.query(
      'INSERT INTO users (email, password_hash, role) VALUES ($1, $2, $3)',
      [member1Email, hashedPassword, 'member']
    );

    await pool.query(
      'INSERT INTO users (email, password_hash, role) VALUES ($1, $2, $3)',
      [member2Email, hashedPassword, 'member']
    );

    const orgRes = await pool.query(
      'INSERT INTO users (email, password_hash, role) VALUES ($1, $2, $3) RETURNING id',
      [orgEmail, hashedPassword, 'organizer']
    );
    const orgId = orgRes.rows[0].id;

    event = await createEvent({
      title: 'AC-62 Event',
      startsAt: new Date(Date.now() + 3600000 * 24).toISOString(),
      location: 'Room C',
      description: 'Capacity 1 event',
      capacity: 1,
      organizerId: orgId
    });

    const agent1 = request.agent(app);
    await agent1.post('/api/auth/login').send({ email: member1Email, password: 'password123' });
    const signupRes = await agent1.post(`/api/events/${event.id}/signup`);
    assert.strictEqual(signupRes.status, 201);

    const agent2 = request.agent(app);
    await agent2.post('/api/auth/login').send({ email: member2Email, password: 'password123' });

    const listRes = await agent2.get('/api/events');
    assert.strictEqual(listRes.status, 200);
    assert.strictEqual(listRes.body.success, true);

    const found = listRes.body.events.find(e => e.id === event.id);
    assert.ok(found);
    assert.strictEqual(found.free_places, 0);
    assert.strictEqual(found.is_signed_up, false);
  } finally {
    if (event?.id) {
      await pool.query('DELETE FROM registrations WHERE event_id = $1', [event.id]);
      await deleteEventById(event.id);
    }
    await deleteUserByEmail(member1Email);
    await deleteUserByEmail(member2Email);
    await deleteUserByEmail(orgEmail);
  }
});

after(() => {
  pool.end();
});
