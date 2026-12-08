import { Router } from 'express';
import { requireAuth, requireLibrarian, type AuthenticatedRequest } from '../auth.ts';
import { getDb, syncOverdueIssues } from '../db.ts';
import { addDaysISO, cleanString, isValidISODate, todayISO } from '../validation.ts';

const router = Router();
router.use(requireAuth);

router.get('/', (req: AuthenticatedRequest, res) => {
  if (!req.session) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }

  const db = getDb();
  syncOverdueIssues(db);

  const q = cleanString(req.query.q, 120).toLowerCase();
  const status = cleanString(req.query.status, 20);

  const conditions: string[] = [];
  const params: (string | number)[] = [];

  if (req.session.role === 'member') {
    const mem = db
      .prepare('SELECT id FROM members WHERE user_id = ?')
      .get(req.session.userId) as { id: number } | undefined;
    if (!mem) {
      res.json({ issues: [] });
      return;
    }
    conditions.push('i.member_id = ?');
    params.push(mem.id);
  }

  if (q) {
    const like = `%${q}%`;
    conditions.push(
      `(LOWER(COALESCE(b.title, i.book_title_snapshot)) LIKE ? OR LOWER(COALESCE(b.isbn, i.book_isbn_snapshot)) LIKE ? OR LOWER(COALESCE(m.full_name, i.member_name_snapshot)) LIKE ?)`,
    );
    params.push(like, like, like);
  }

  if (status === 'issued' || status === 'returned' || status === 'overdue') {
    conditions.push('i.status = ?');
    params.push(status);
  } else if (status === 'active') {
    conditions.push(`i.status IN ('issued', 'overdue')`);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const issues = db
    .prepare(
      `SELECT i.id, i.book_id, i.member_id, i.issue_date, i.due_date, i.status, i.notes,
        COALESCE(b.title, i.book_title_snapshot) AS book_title,
        COALESCE(b.isbn, i.book_isbn_snapshot) AS book_isbn,
        COALESCE(b.author, '') AS book_author,
        COALESCE(b.category, '') AS book_category,
        COALESCE(b.cover_image, '') AS book_cover_image,
        COALESCE(m.full_name, i.member_name_snapshot) AS member_name,
        COALESCE(m.email, '') AS member_email,
        COALESCE(m.status, 'deleted') AS member_status,
        r.return_date AS return_date,
        r.days_late AS days_late,
        r.fine_cents AS fine_cents
       FROM issues i
       LEFT JOIN books b ON b.id = i.book_id
       LEFT JOIN members m ON m.id = i.member_id
       LEFT JOIN returns r ON r.issue_id = i.id
       ${whereClause}
       ORDER BY
         CASE i.status WHEN 'overdue' THEN 0 WHEN 'issued' THEN 1 ELSE 2 END,
         i.due_date ASC,
         i.id DESC`,
    )
    .all(...params);

  res.json({ issues });
});

router.post('/', requireLibrarian, (req, res) => {
  const bookId = Number(req.body?.book_id);
  const memberId = Number(req.body?.member_id);
  const issueDate = cleanString(req.body?.issue_date, 20) || todayISO();
  const customDueDate = cleanString(req.body?.due_date, 20);
  const notes = cleanString(req.body?.notes, 300);

  const fieldErrors: Record<string, string> = {};
  if (!Number.isInteger(bookId) || bookId <= 0) fieldErrors.book_id = 'Select a valid book.';
  if (!Number.isInteger(memberId) || memberId <= 0) fieldErrors.member_id = 'Select a valid member.';
  if (!isValidISODate(issueDate)) fieldErrors.issue_date = 'Enter a valid issue date.';
  if (customDueDate && !isValidISODate(customDueDate)) {
    fieldErrors.due_date = 'Enter a valid due date.';
  } else if (customDueDate && isValidISODate(issueDate) && customDueDate < issueDate) {
    fieldErrors.due_date = 'Due date cannot be earlier than the issue date.';
  }

  if (Object.keys(fieldErrors).length > 0) {
    res.status(400).json({ error: 'Please correct the highlighted fields.', fieldErrors });
    return;
  }

  const db = getDb();
  syncOverdueIssues(db);

  const settings = db.prepare('SELECT * FROM settings WHERE id = 1').get() as {
    loan_period_days: number;
    max_active_loans: number;
  };

  const member = db
    .prepare('SELECT id, full_name, status FROM members WHERE id = ?')
    .get(memberId) as { id: number; full_name: string; status: 'active' | 'suspended' } | undefined;
  if (!member) {
    res.status(404).json({ error: 'Selected member was not found.' });
    return;
  }

  if (member.status === 'suspended') {
    res.status(409).json({
      error: `Cannot issue book: ${member.full_name}'s membership is currently suspended.`,
    });
    return;
  }

  const unpaid = db
    .prepare(
      `SELECT COALESCE(SUM(amount_cents), 0) AS total_cents FROM fines WHERE member_id = ? AND status = 'unpaid'`,
    )
    .get(memberId) as { total_cents: number };
  if (unpaid.total_cents > 0) {
    res.status(409).json({
      error: `Cannot issue book: ${member.full_name} has $${(unpaid.total_cents / 100).toFixed(2)} in unpaid fines. Collect payment before issuing.`,
    });
    return;
  }

  const activeLoans = (
    db
      .prepare(
        `SELECT COUNT(*) AS count FROM issues WHERE member_id = ? AND status IN ('issued', 'overdue')`,
      )
      .get(memberId) as { count: number }
  ).count;
  if (activeLoans >= settings.max_active_loans) {
    res.status(409).json({
      error: `Cannot issue book: ${member.full_name} has reached the maximum limit of ${settings.max_active_loans} active loans.`,
    });
    return;
  }

  const book = db
    .prepare('SELECT id, title, isbn, available_copies FROM books WHERE id = ?')
    .get(bookId) as { id: number; title: string; isbn: string; available_copies: number } | undefined;
  if (!book) {
    res.status(404).json({ error: 'Selected book was not found.' });
    return;
  }
  if (book.available_copies < 1) {
    res.status(409).json({
      error: `Cannot issue book: No copies of "${book.title}" are currently available.`,
    });
    return;
  }

  const dueDate = customDueDate || addDaysISO(issueDate, settings.loan_period_days);
  const initialStatus = dueDate < todayISO() ? 'overdue' : 'issued';

  let issueId = 0;
  db.exec('BEGIN IMMEDIATE');
  try {
    const updated = db
      .prepare(
        'UPDATE books SET available_copies = available_copies - 1 WHERE id = ? AND available_copies > 0',
      )
      .run(bookId);
    if (updated.changes === 0) {
      throw new Error('NO_COPIES');
    }

    const resInsert = db
      .prepare(
        `INSERT INTO issues (book_id, member_id, book_title_snapshot, book_isbn_snapshot, member_name_snapshot, issue_date, due_date, status, notes)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        bookId,
        memberId,
        book.title,
        book.isbn,
        member.full_name,
        issueDate,
        dueDate,
        initialStatus,
        notes,
      );
    issueId = Number(resInsert.lastInsertRowid);
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    if (err instanceof Error && err.message === 'NO_COPIES') {
      res.status(409).json({ error: 'No copies available for this book.' });
      return;
    }
    throw err;
  }

  const issue = db
    .prepare(
      `SELECT i.*, b.title AS book_title, b.isbn AS book_isbn,
        COALESCE(b.author, '') AS book_author,
        COALESCE(b.category, '') AS book_category,
        COALESCE(b.cover_image, '') AS book_cover_image,
        m.full_name AS member_name
       FROM issues i LEFT JOIN books b ON b.id = i.book_id LEFT JOIN members m ON m.id = i.member_id
       WHERE i.id = ?`,
    )
    .get(issueId);

  res.status(201).json({ issue, message: `"${book.title}" issued to ${member.full_name}.` });
});

router.put('/:id', requireLibrarian, (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid issue ID.' });
    return;
  }

  const db = getDb();
  const existing = db.prepare('SELECT * FROM issues WHERE id = ?').get(id) as
    | { id: number; issue_date: string; status: string }
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Loan record not found.' });
    return;
  }
  if (existing.status === 'returned') {
    res.status(409).json({ error: 'Returned loans cannot have their due date edited.' });
    return;
  }

  const dueDate = cleanString(req.body?.due_date, 20);
  const reason = cleanString(req.body?.notes, 300);

  const fieldErrors: Record<string, string> = {};
  if (!isValidISODate(dueDate)) fieldErrors.due_date = 'Enter a valid due date.';
  else if (dueDate < existing.issue_date) {
    fieldErrors.due_date = 'Due date cannot be earlier than the issue date.';
  }
  if (!reason) fieldErrors.notes = 'Provide a reason for changing the due date.';

  if (Object.keys(fieldErrors).length > 0) {
    res.status(400).json({ error: 'Please correct the highlighted fields.', fieldErrors });
    return;
  }

  const nextStatus = dueDate < todayISO() ? 'overdue' : 'issued';
  db.prepare('UPDATE issues SET due_date = ?, status = ?, notes = ? WHERE id = ?').run(
    dueDate,
    nextStatus,
    reason,
    id,
  );

  const issue = db
    .prepare(
      `SELECT i.*, COALESCE(b.title, i.book_title_snapshot) AS book_title,
        COALESCE(b.category, '') AS book_category,
        COALESCE(b.cover_image, '') AS book_cover_image,
        COALESCE(m.full_name, i.member_name_snapshot) AS member_name
       FROM issues i LEFT JOIN books b ON b.id = i.book_id LEFT JOIN members m ON m.id = i.member_id
       WHERE i.id = ?`,
    )
    .get(id);

  res.json({ issue, message: 'Due date updated.' });
});

router.delete('/:id', requireLibrarian, (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid issue ID.' });
    return;
  }

  const db = getDb();
  const existing = db
    .prepare('SELECT id, book_id, status FROM issues WHERE id = ?')
    .get(id) as { id: number; book_id: number | null; status: string } | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Loan record not found.' });
    return;
  }

  if (existing.status === 'returned') {
    res.status(409).json({
      error: 'Cannot delete a returned loan directly. Delete its return record first if created in error.',
    });
    return;
  }

  db.exec('BEGIN IMMEDIATE');
  try {
    if (existing.book_id) {
      db.prepare(
        `UPDATE books SET available_copies = MIN(total_copies, available_copies + 1) WHERE id = ?`,
      ).run(existing.book_id);
    }
    db.prepare('DELETE FROM issues WHERE id = ?').run(id);
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  res.json({ ok: true, message: 'Loan record removed and book copy restored.' });
});

export default router;
