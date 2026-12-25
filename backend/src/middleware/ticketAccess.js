const db = require('../config/db');

/**
 * Loads the ticket's owner and lets through only that person or an admin.
 * Every route under /tickets/:id that a normal user can reach goes through here.
 */
module.exports = async (req, res, next) => {
  if (!/^\d{1,9}$/.test(req.params.id)) return res.status(404).json({ error: 'Ticket not found' });

  const { rows } = await db.query('SELECT created_by FROM tickets WHERE id = $1', [req.params.id]);
  if (!rows[0]) return res.status(404).json({ error: 'Ticket not found' });
  if (req.user.role !== 'admin' && rows[0].created_by !== req.user.id) {
    return res.status(403).json({ error: 'Forbidden' });
  }
  next();
};
