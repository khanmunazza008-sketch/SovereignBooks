import { Router } from 'express';
import { requireAuth, requireLibrarian, type AuthenticatedRequest } from '../auth.ts';
import { getDb } from '../db.ts';
import { cleanString, dollarsToCents, isValidISODate, todayISO } from '../validation.ts';

const router = Router();
router.use(requireAuth);

router.get('/', (req: AuthenticatedRequest, res) => {
  if (!req.session) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }

  const db = getDb();
  const q = cleanString(req.query.q, 120).toLowerCase();
  const status = cleanString(req.query.status, 20);
  const from = cleanString(req.query.from, 20);
  const to = cleanString(req.query.to, 20);

  const conditions: string[] = [];
  const params: (string | number)[] = [];

  if (req.session.role === 'member') {
    const mem = db
      .prepare('SELECT id FROM members WHERE user_id = ?')
      .get(req.session.userId) as { id: number } | undefined;
    if (!mem) {
      res.json({ fines: [] });
      return;
    }
    conditions.push('f.member_id = ?');
    params.push(mem.id);
  }

  if (q) {
    const like = `%${q}%`;
    conditions.push(
      `(LOWER(COALESCE(m.full_name, f.member_name_snapshot)) LIKE ? OR LOWER(f.reason) LIKE ?)`,
    );
    params.push(like, like);
  }
  if (status === 'unpaid' || status === 'paid') {
    conditions.push('f.status = ?');
    params.push(status);
  }
  if (from && isValidISODate(from)) {
    conditions.push('f.created_date >= ?');
    params.push(from);
  }
  if (to && isValidISODate(to)) {
    conditions.push('f.created_date <= ?');
    params.push(to);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const fines = db
    .prepare(
      `SELECT f.*, COALESCE(m.full_name, f.member_name_snapshot) AS member_name,
        COALESCE(m.email, '') AS member_email
       FROM fines f
       LEFT JOIN members m ON m.id = f.member_id
       ${whereClause}
       ORDER BY CASE f.status WHEN 'unpaid' THEN 0 ELSE 1 END, f.created_date DESC, f.id DESC`,
    )
    .all(...params);

  res.json({ fines });
});

router.post('/', requireLibrarian, (req, res) => {
  const memberId = Number(req.body?.member_id);
  const amountCents = dollarsToCents(req.body?.amount);
  const reason = cleanString(req.body?.reason, 250);
  const createdDate = cleanString(req.body?.created_date, 20) || todayISO();

  const fieldErrors: Record<string, string> = {};
  if (!Number.isInteger(memberId) || memberId <= 0) fieldErrors.member_id = 'Select a member.';
  if (amountCents === null || amountCents <= 0 || amountCents > 100_000) {
    fieldErrors.amount = 'Enter a positive fine amount (up to $1000.00).';
  }
  if (!reason) fieldErrors.reason = 'Provide a reason for this fine (e.g., Lost or damaged book).';
  if (!isValidISODate(createdDate)) fieldErrors.created_date = 'Enter a valid date.';

  if (Object.keys(fieldErrors).length > 0) {
    res.status(400).json({ error: 'Please correct the highlighted fields.', fieldErrors });
    return;
  }

  const db = getDb();
  const member = db
    .prepare('SELECT id, full_name FROM members WHERE id = ?')
    .get(memberId) as { id: number; full_name: string } | undefined;
  if (!member) {
    res.status(404).json({ error: 'Member not found.' });
    return;
  }

  const result = db
    .prepare(
      `INSERT INTO fines (member_id, member_name_snapshot, return_id, amount_cents, reason, status, created_date, paid_date)
       VALUES (?, ?, NULL, ?, ?, 'unpaid', ?, NULL)`,
    )
    .run(memberId, member.full_name, amountCents, reason, createdDate);

  const fine = db
    .prepare(
      `SELECT f.*, COALESCE(m.full_name, f.member_name_snapshot) AS member_name FROM fines f LEFT JOIN members m ON m.id = f.member_id WHERE f.id = ?`,
    )
    .get(Number(result.lastInsertRowid));

  res.status(201).json({ fine, message: 'Manual fine added.' });
});

router.put('/:id', requireLibrarian, (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid fine ID.' });
    return;
  }

  const db = getDb();
  const existing = db.prepare('SELECT * FROM fines WHERE id = ?').get(id) as
    | { id: number; status: 'unpaid' | 'paid' }
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Fine not found.' });
    return;
  }
  if (existing.status === 'paid') {
    res.status(409).json({ error: 'Paid fines cannot be edited.' });
    return;
  }

  const amountCents = dollarsToCents(req.body?.amount);
  const reason = cleanString(req.body?.reason, 250);

  const fieldErrors: Record<string, string> = {};
  if (amountCents === null || amountCents <= 0 || amountCents > 100_000) {
    fieldErrors.amount = 'Enter a positive fine amount (up to $1000.00).';
  }
  if (!reason) fieldErrors.reason = 'Reason is required.';

  if (Object.keys(fieldErrors).length > 0) {
    res.status(400).json({ error: 'Please correct the highlighted fields.', fieldErrors });
    return;
  }

  db.prepare('UPDATE fines SET amount_cents = ?, reason = ? WHERE id = ?').run(
    amountCents,
    reason,
    id,
  );

  const fine = db
    .prepare(
      `SELECT f.*, COALESCE(m.full_name, f.member_name_snapshot) AS member_name FROM fines f LEFT JOIN members m ON m.id = f.member_id WHERE f.id = ?`,
    )
    .get(id);

  res.json({ fine, message: 'Fine updated.' });
});

router.post('/:id/pay', requireLibrarian, (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid fine ID.' });
    return;
  }

  const db = getDb();
  const existing = db.prepare('SELECT * FROM fines WHERE id = ?').get(id) as
    | { id: number; status: 'unpaid' | 'paid' }
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Fine not found.' });
    return;
  }
  if (existing.status === 'paid') {
    res.status(409).json({ error: 'This fine has already been marked as paid.' });
    return;
  }

  const paidDate = todayISO();
  db.prepare(`UPDATE fines SET status = 'paid', paid_date = ? WHERE id = ?`).run(paidDate, id);

  const fine = db
    .prepare(
      `SELECT f.*, COALESCE(m.full_name, f.member_name_snapshot) AS member_name FROM fines f LEFT JOIN members m ON m.id = f.member_id WHERE f.id = ?`,
    )
    .get(id);

  res.json({ fine, message: 'Fine marked as paid.' });
});

router.delete('/:id', requireLibrarian, (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid fine ID.' });
    return;
  }

  const db = getDb();
  const existing = db.prepare('SELECT id, status FROM fines WHERE id = ?').get(id) as
    | { id: number; status: 'unpaid' | 'paid' }
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Fine not found.' });
    return;
  }
  if (existing.status === 'paid') {
    res.status(409).json({ error: 'Paid fines cannot be deleted for audit integrity.' });
    return;
  }

  db.prepare('DELETE FROM fines WHERE id = ?').run(id);
  res.json({ ok: true, message: 'Unpaid fine deleted.' });
});

export default router;
