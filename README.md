# Helpdesk

A small ticketing system: people report problems, admins assign them and move them through to closed. React on the front, Express and PostgreSQL behind it.

I built it to practise access control across a whole application. The rule is simple to state: you see your own tickets and nobody else's. It has to hold on every endpoint, not only on the obvious one.

## How access works

- Registration always creates a normal user. A `role` field in the request is ignored, and the first admin is promoted from the command line.
- Every `/tickets/:id` route a user can reach passes through one check, [`ticketAccess.js`](backend/src/middleware/ticketAccess.js), which allows the ticket's owner or an admin.
- Changing status, assigning, the user list and the statistics are for admins only.
- Priority, status and role are limited by `CHECK` constraints in the database as well as in the API.

The tests in [`access.test.js`](backend/tests/access.test.js) call the real API against a real PostgreSQL and try to break these rules.

## Run it

You need Node.js 22 and Docker.

```bash
git clone https://github.com/KirilShy/Helpdesk-SaaS.git
cd Helpdesk-SaaS
docker compose up -d db

cd backend
cp .env.example .env        # set JWT_SECRET to a long random string
npm install
npm run dev                 # http://localhost:4000

cd ../frontend              # in a second terminal
npm install
npm run dev                 # http://localhost:5173
```

Register an account, then make it an admin and log in again:

```bash
cd backend
npm run make-admin -- you@example.com
```

## API

| Method | Path | Who |
|---|---|---|
| POST | `/api/auth/register`, `/api/auth/login` | anyone |
| GET, POST | `/api/tickets` | signed in; admins list all tickets |
| GET | `/api/tickets/:id` | owner or admin |
| GET, POST | `/api/tickets/:id/comments` | owner or admin |
| PATCH | `/api/tickets/:id/status`, `/api/tickets/:id/assign` | admin |
| GET | `/api/admin/users`, `/api/admin/stats` | admin |

## Tests

```bash
cd backend
DATABASE_URL=postgresql://postgres:password@localhost:5432/helpdesk_test npm test
```

Use a separate database: the tests drop and recreate the tables.

## What it does not do

- The login token lives for seven days in the browser's local storage and carries the role, so a demoted admin keeps their rights until it expires. [secure-auth-api](https://github.com/KirilShy/secure-auth-api) shows short-lived tokens with rotation.
- There is no limit on login attempts, no e-mail notifications and no file attachments.
- The schema is one SQL file, without migrations.
