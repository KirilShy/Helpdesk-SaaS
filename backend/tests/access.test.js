// Needs a PostgreSQL in DATABASE_URL. The tables in it are dropped and recreated.
process.env.JWT_SECRET ??= 'test-secret';

const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { after, before, test } = require('node:test');
const db = require('../src/config/db');
const app = require('../src/app');

let server, base, owner, stranger, admin, ticket;

async function call(method, path, { as, body } = {}) {
  const res = await fetch(base + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(as && { Authorization: `Bearer ${as.token}` }) },
    body: body && JSON.stringify(body),
  });
  return { status: res.status, data: await res.json() };
}
const register = async (name, extra) =>
  (await call('POST', '/auth/register', { body: { name, email: `${name}@example.com`, password: 'password1', ...extra } })).data;

before(async () => {
  await db.query('DROP TABLE IF EXISTS comments, tickets, users CASCADE');
  await db.query(readFileSync(join(__dirname, '../src/db/schema.sql'), 'utf8'));
  await new Promise((done) => { server = app.listen(0, done); });
  base = `http://localhost:${server.address().port}/api`;

  owner = await register('owner');
  stranger = await register('stranger');
  await register('boss');
  await db.query("UPDATE users SET role = 'admin' WHERE email = 'boss@example.com'");
  admin = (await call('POST', '/auth/login', { body: { email: 'boss@example.com', password: 'password1' } })).data;
  ticket = (await call('POST', '/tickets', { as: owner, body: { title: 'Printer', description: 'On fire' } })).data;
  await call('POST', `/tickets/${ticket.id}/comments`, { as: owner, body: { body: 'private detail' } });
});
after(async () => { server.close(); await db.end(); });

test('nobody can register as an admin', async () => {
  const sneaky = await register('sneaky', { role: 'admin' });
  assert.equal(sneaky.user.role, 'user');
  assert.equal((await call('GET', '/admin/users', { as: sneaky })).status, 403);
});

test('only the owner and admins can read a ticket and its comments', async () => {
  for (const path of [`/tickets/${ticket.id}`, `/tickets/${ticket.id}/comments`]) {
    assert.equal((await call('GET', path)).status, 401);
    assert.equal((await call('GET', path, { as: stranger })).status, 403);
    assert.equal((await call('GET', path, { as: owner })).status, 200);
    assert.equal((await call('GET', path, { as: admin })).status, 200);
  }
});

test('a stranger can neither comment nor see the ticket in a list', async () => {
  const comment = await call('POST', `/tickets/${ticket.id}/comments`, { as: stranger, body: { body: 'hi' } });
  assert.equal(comment.status, 403);
  assert.deepEqual((await call('GET', '/tickets', { as: stranger })).data, []);
});

test('only admins change status and assignee', async () => {
  const change = (as) => call('PATCH', `/tickets/${ticket.id}/status`, { as, body: { status: 'resolved' } });
  assert.equal((await change(owner)).status, 403);
  assert.equal((await change(admin)).data.status, 'resolved');
  const assign = (id) => call('PATCH', `/tickets/${ticket.id}/assign`, { as: admin, body: { assignee_id: id } });
  assert.equal((await assign(admin.user.id)).data.assigned_to, admin.user.id);
  assert.equal((await assign(999999)).status, 400);
});

test('bad input gets a clear answer and the server keeps running', async () => {
  assert.equal((await call('GET', '/tickets/abc', { as: owner })).status, 404);
  assert.equal((await call('GET', '/tickets/999999', { as: owner })).status, 404);
  assert.equal((await call('POST', '/tickets', { as: owner })).status, 400);
  assert.equal((await call('POST', '/auth/register', { body: { name: 'a'.repeat(101), email: 'x@example.com', password: 'password1' } })).status, 400);
  assert.equal((await call('POST', '/auth/login', { body: { email: 1, password: 2 } })).status, 400);
  assert.equal((await call('GET', '/health')).status, 200);
});
