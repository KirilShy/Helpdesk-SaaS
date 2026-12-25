// Usage: npm run make-admin -- someone@example.com
require('dotenv').config();
const db = require('../src/config/db');

(async () => {
  const email = process.argv[2]?.toLowerCase().trim();
  if (!email) throw new Error('Usage: npm run make-admin -- someone@example.com');
  const { rowCount } = await db.query("UPDATE users SET role = 'admin' WHERE email = $1", [email]);
  if (!rowCount) throw new Error(`No account with the email ${email}. Register it first.`);
  console.log(`${email} is now an admin. They need to log in again.`);
})()
  .catch((err) => {
    console.error(err.message);
    process.exitCode = 1;
  })
  .finally(() => db.end());
