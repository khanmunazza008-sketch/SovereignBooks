import { Router } from 'express';
import { hashPassword, requireAuth, requireLibrarian, type AuthenticatedRequest } from '../auth.ts';
import { getDb, syncOverdueIssues } from '../db.ts';
import { cleanString, isValidEmail, isValidISODate, todayISO } from '../validation.ts';

const router = Router();
router.use(requireAuth);

// Member self-profile view & edit contact details only
router.get('/me', (req: AuthenticatedRequest, res) => {
  if (!req.session) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const db = getDb();
  const member = db
    .prepare(
      `SELECT m.*, u.username, u.role
       FROM members m
       JOIN users u ON u.id = m.user_id
       WHERE m.user_id = ?`,
    )
    .get(req.session.userId);

  if (!member) {
    res.status(404).json({ error: 'Member profile not found for this account.' });
    return;
  }
  res.json({ member });
});

router.put('/me', (req: AuthenticatedRequest, res) => {
  if (!req.session) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  if (req.session.role !== 'member') {
    res.status(403).json({ error: 'Only member accounts have a member contact profile.' });
    return;
  }

  const phone = cleanString(req.body?.phone, 40);
  const address = cleanString(req.body?.address, 250);

  const fieldErrors: Record<string, string> = {};
  if (!phone) fieldErrors.phone = 'Phone number is required.';
  else if (!/^[0-9+()\-.\s]{7,25}$/.test(phone)) {
    fieldErrors.phone = 'Enter a valid phone number.';
  }
  if (!address) fieldErrors.address = 'Address is required.';

  if (Object.keys(fieldErrors).length > 0) {
    res.status(400).json({ error: 'Please correct the highlighted fields.', fieldErrors });
    return;
  }

  const db = getDb();
  db.prepare('UPDATE members SET phone = ?, address = ? WHERE user_id = ?').run(
    phone,
    address,
    req.session.userId,
  );
  const member = db
    .prepare(
      `SELECT m.*, u.username FROM members m JOIN users u ON u.id = m.user_id WHERE m.user_id = ?`,
    )
    .get(req.session.userId);

  res.json({ member, message: 'Contact details updated.' });
});

// Librarian-only endpoints
router.get('/', requireLibrarian, (req, res) => {
  const db = getDb();
  syncOverdueIssues(db);

  const q = cleanString(req.query.q, 120).toLowerCase();
  const status = cleanString(req.query.status, 20);

  const conditions: string[] = [];
  const params: string[] = [];

  if (q) {
    const like = `%${q}%`;
    conditions.push('(LOWER(m.full_name) LIKE ? OR LOWER(m.email) LIKE ? OR LOWER(m.phone) LIKE ?)');
    params.push(like, like, like);
  }
  if (status === 'active' || status === 'suspended') {
    conditions.push('m.status = ?');
    params.push(status);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const members = db
    .prepare(
      `SELECT m.*, u.username,
        (SELECT COUNT(*) FROM issues i WHERE i.member_id = m.id AND i.status IN ('issued', 'overdue')) AS active_loans_count,
        (SELECT COALESCE(SUM(f.amount_cents), 0) FROM fines f WHERE f.member_id = m.id AND f.status = 'unpaid') AS unpaid_fines_cents
       FROM members m
       JOIN users u ON u.id = m.user_id
       ${whereClause}
       ORDER BY m.full_name ASC, m.id DESC`,
    )
    .all(...params);

  res.json({ members });
});

router.post('/', requireLibrarian, (req, res) => {
  const fullName = cleanString(req.body?.full_name, 150);
  const email = cleanString(req.body?.email, 254).toLowerCase();
  const usernameRaw = cleanString(req.body?.username, 60).toLowerCase();
  const username = usernameRaw || email.split('@')[0]?.replace(/[^a-z0-9._-]/g, '') || '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const phone = cleanString(req.body?.phone, 40);
  const address = cleanString(req.body?.address, 250);
  const startDate = cleanString(req.body?.membership_start_date, 20) || todayISO();
  const status = req.body?.status === 'suspended' ? 'suspended' : 'active';

  const fieldErrors: Record<string, string> = {};
  if (!fullName) fieldErrors.full_name = 'Full name is required.';
  if (!email) fieldErrors.email = 'Email address is required.';
  else if (!isValidEmail(email)) fieldErrors.email = 'Enter a valid email address.';
  if (!username || !/^[a-z0-9._-]{3,40}$/.test(username)) {
    fieldErrors.username = 'Username must be 3–40 characters (letters, numbers, ., _, -).';
  }
  if (!password || password.length < 6) {
    fieldErrors.password = 'Password must be at least 6 characters.';
  }
  if (!phone) fieldErrors.phone = 'Phone number is required.';
  else if (!/^[0-9+()\-.\s]{7,25}$/.test(phone)) {
    fieldErrors.phone = 'Enter a valid phone number.';
  }
  if (!address) fieldErrors.address = 'Address is required.';
  if (!isValidISODate(startDate)) fieldErrors.membership_start_date = 'Enter a valid start date.';

  if (Object.keys(fieldErrors).length > 0) {
    res.status(400).json({ error: 'Please correct the highlighted fields.', fieldErrors });
    return;
  }

  const db = getDb();
  const existingEmail = db
    .prepare('SELECT id FROM users WHERE LOWER(email) = ? UNION SELECT id FROM members WHERE LOWER(email) = ?')
    .get(email, email);
  if (existingEmail) {
    res.status(409).json({
      error: 'A member or account with this email already exists.',
      fieldErrors: { email: 'Email is already in use.' },
    });
    return;
  }

  const existingUsername = db
    .prepare('SELECT id FROM users WHERE LOWER(username) = ?')
    .get(username);
  if (existingUsername) {
    res.status(409).json({
      error: 'This username is already taken.',
      fieldErrors: { username: 'Username is already taken.' },
    });
    return;
  }

  let newMemberId = 0;
  db.exec('BEGIN IMMEDIATE');
  try {
    const userRes = db
      .prepare(
        `INSERT INTO users (username, email, password_hash, role, created_at)
         VALUES (?, ?, ?, 'member', ?)`,
      )
      .run(username, email, hashPassword(password), todayISO());

    const memRes = db
      .prepare(
        `INSERT INTO members (user_id, full_name, email, phone, address, membership_start_date, status)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        Number(userRes.lastInsertRowid),
        fullName,
        email,
        phone,
        address,
        startDate,
        status,
      );
    newMemberId = Number(memRes.lastInsertRowid);
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  const member = db
    .prepare(
      `SELECT m.*, u.username, 0 AS active_loans_count, 0 AS unpaid_fines_cents
       FROM members m JOIN users u ON u.id = m.user_id WHERE m.id = ?`,
    )
    .get(newMemberId);

  res.status(201).json({ member, message: 'Member account created.' });
});

router.put('/:id', requireLibrarian, (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid member ID.' });
    return;
  }

  const db = getDb();
  const existing = db
    .prepare('SELECT id, user_id, email FROM members WHERE id = ?')
    .get(id) as { id: number; user_id: number; email: string } | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Member not found.' });
    return;
  }

  const fullName = cleanString(req.body?.full_name, 150);
  const email = cleanString(req.body?.email, 254).toLowerCase();
  const phone = cleanString(req.body?.phone, 40);
  const address = cleanString(req.body?.address, 250);
  const startDate = cleanString(req.body?.membership_start_date, 20);
  const status = req.body?.status === 'suspended' ? 'suspended' : 'active';
  const newPassword = typeof req.body?.password === 'string' ? req.body.password : '';

  const fieldErrors: Record<string, string> = {};
  if (!fullName) fieldErrors.full_name = 'Full name is required.';
  if (!email) fieldErrors.email = 'Email address is required.';
  else if (!isValidEmail(email)) fieldErrors.email = 'Enter a valid email address.';
  if (!phone) fieldErrors.phone = 'Phone number is required.';
  else if (!/^[0-9+()\-.\s]{7,25}$/.test(phone)) {
    fieldErrors.phone = 'Enter a valid phone number.';
  }
  if (!address) fieldErrors.address = 'Address is required.';
  if (!isValidISODate(startDate)) fieldErrors.membership_start_date = 'Enter a valid date.';
  if (newPassword && newPassword.length < 6) {
    fieldErrors.password = 'New password must be at least 6 characters.';
  }

  if (Object.keys(fieldErrors).length > 0) {
    res.status(400).json({ error: 'Please correct the highlighted fields.', fieldErrors });
    return;
  }

  const duplicateEmail = db
    .prepare(
      'SELECT id FROM users WHERE LOWER(email) = ? AND id != ? UNION SELECT id FROM members WHERE LOWER(email) = ? AND id != ?',
    )
    .get(email, existing.user_id, email, id);
  if (duplicateEmail) {
    res.status(409).json({
      error: 'Another account already uses this email address.',
      fieldErrors: { email: 'Email is already in use.' },
    });
    return;
  }

  db.exec('BEGIN IMMEDIATE');
  try {
    db.prepare(
      `UPDATE members
       SET full_name = ?, email = ?, phone = ?, address = ?, membership_start_date = ?, status = ?
       WHERE id = ?`,
    ).run(fullName, email, phone, address, startDate, status, id);

    if (newPassword) {
      db.prepare('UPDATE users SET email = ?, password_hash = ? WHERE id = ?').run(
        email,
        hashPassword(newPassword),
        existing.user_id,
      );
    } else {
      db.prepare('UPDATE users SET email = ? WHERE id = ?').run(email, existing.user_id);
    }

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  const member = db
    .prepare(
      `SELECT m.*, u.username,
        (SELECT COUNT(*) FROM issues i WHERE i.member_id = m.id AND i.status IN ('issued', 'overdue')) AS active_loans_count,
        (SELECT COALESCE(SUM(f.amount_cents), 0) FROM fines f WHERE f.member_id = m.id AND f.status = 'unpaid') AS unpaid_fines_cents
       FROM members m JOIN users u ON u.id = m.user_id WHERE m.id = ?`,
    )
    .get(id);

  res.json({ member, message: 'Member account updated.' });
});

router.delete('/:id', requireLibrarian, (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid member ID.' });
    return;
  }

  const db = getDb();
  syncOverdueIssues(db);

  const existing = db
    .prepare('SELECT id, user_id, full_name FROM members WHERE id = ?')
    .get(id) as { id: number; user_id: number; full_name: string } | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Member not found.' });
    return;
  }

  const activeLoans = (
    db
      .prepare(
        `SELECT COUNT(*) AS count FROM issues WHERE member_id = ? AND status IN ('issued', 'overdue')`,
      )
      .get(id) as { count: number }
  ).count;
  if (activeLoans > 0) {
    res.status(409).json({
      error: `Cannot delete "${existing.full_name}" because they have ${activeLoans} active loan${activeLoans === 1 ? '' : 's'}.`,
    });
    return;
  }

  const unpaidFines = db
    .prepare(
      `SELECT COUNT(*) AS count, COALESCE(SUM(amount_cents), 0) AS total_cents
       FROM fines WHERE member_id = ? AND status = 'unpaid'`,
    )
    .get(id) as { count: number; total_cents: number };
  if (unpaidFines.count > 0) {
    res.status(409).json({
      error: `Cannot delete "${existing.full_name}" because they have $${(unpaidFines.total_cents / 100).toFixed(2)} in unpaid fines.`,
    });
    return;
  }

  db.exec('BEGIN IMMEDIATE');
  try {
    db.prepare(
      `UPDATE issues SET member_name_snapshot = ? WHERE member_id = ? AND member_name_snapshot = ''`,
    ).run(existing.full_name, id);
    db.prepare(
      `UPDATE fines SET member_name_snapshot = ? WHERE member_id = ? AND member_name_snapshot = ''`,
    ).run(existing.full_name, id);
    db.prepare('DELETE FROM members WHERE id = ?').run(id);
    db.prepare('DELETE FROM users WHERE id = ?').run(existing.user_id);
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  res.json({ ok: true, message: `Member "${existing.full_name}" deleted.` });
});

export default router;
