import { Router } from 'express';
import { requireAuth, requireLibrarian, type AuthenticatedRequest } from '../auth.ts';
import { getDb, syncOverdueIssues } from '../db.ts';
import { cleanString, diffDaysISO, isValidISODate, todayISO } from '../validation.ts';

const router = Router();
router.use(requireAuth);

function calculateLateFine(
  dueDate: string,
  returnDate: string,
  dailyFineCents: number,
  maxFineCapCents: number | null,
): { daysLate: number; fineCents: number } {
  const rawDays = diffDaysISO(returnDate, dueDate);
  const daysLate = rawDays > 0 ? rawDays : 0;
  let fineCents = daysLate * dailyFineCents;
  if (maxFineCapCents !== null && maxFineCapCents >= 0 && fineCents > maxFineCapCents) {
    fineCents = maxFineCapCents;
  }
  return { daysLate, fineCents };
}

router.get('/', (req: AuthenticatedRequest, res) => {
  if (!req.session) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }

  const db = getDb();
  const q = cleanString(req.query.q, 120).toLowerCase();
  const from = cleanString(req.query.from, 20);
  const to = cleanString(req.query.to, 20);

  const conditions: string[] = [];
  const params: (string | number)[] = [];

  if (req.session.role === 'member') {
    const mem = db
      .prepare('SELECT id FROM members WHERE user_id = ?')
      .get(req.session.userId) as { id: number } | undefined;
    if (!mem) {
      res.json({ returns: [] });
      return;
    }
    conditions.push('i.member_id = ?');
    params.push(mem.id);
  }

  if (q) {
    const like = `%${q}%`;
    conditions.push(
      `(LOWER(COALESCE(b.title, i.book_title_snapshot)) LIKE ? OR LOWER(COALESCE(m.full_name, i.member_name_snapshot)) LIKE ?)`,
    );
    params.push(like, like);
  }
  if (from && isValidISODate(from)) {
    conditions.push('r.return_date >= ?');
    params.push(from);
  }
  if (to && isValidISODate(to)) {
    conditions.push('r.return_date <= ?');
    params.push(to);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const returns = db
    .prepare(
      `SELECT r.id, r.issue_id, r.return_date, r.days_late, r.fine_cents,
        i.issue_date, i.due_date, i.book_id, i.member_id,
        COALESCE(b.title, i.book_title_snapshot) AS book_title,
        COALESCE(b.isbn, i.book_isbn_snapshot) AS book_isbn,
        COALESCE(b.author, '') AS book_author,
        COALESCE(b.category, '') AS book_category,
        COALESCE(b.cover_image, '') AS book_cover_image,
        COALESCE(m.full_name, i.member_name_snapshot) AS member_name,
        f.id AS fine_id,
        f.status AS fine_status
       FROM returns r
       JOIN issues i ON i.id = r.issue_id
       LEFT JOIN books b ON b.id = i.book_id
       LEFT JOIN members m ON m.id = i.member_id
       LEFT JOIN fines f ON f.return_id = r.id
       ${whereClause}
       ORDER BY r.return_date DESC, r.id DESC`,
    )
    .all(...params);

  res.json({ returns });
});

router.get('/preview', requireLibrarian, (req, res) => {
  const issueId = Number(req.query.issue_id);
  const returnDate = cleanString(req.query.return_date, 20) || todayISO();

  if (!Number.isInteger(issueId) || issueId <= 0 || !isValidISODate(returnDate)) {
    res.status(400).json({ error: 'Valid issue_id and return_date are required.' });
    return;
  }

  const db = getDb();
  const issue = db.prepare('SELECT id, due_date FROM issues WHERE id = ?').get(issueId) as
    | { id: number; due_date: string }
    | undefined;
  if (!issue) {
    res.status(404).json({ error: 'Loan not found.' });
    return;
  }

  const settings = db
    .prepare('SELECT daily_fine_cents, max_fine_cap_cents FROM settings WHERE id = 1')
    .get() as { daily_fine_cents: number; max_fine_cap_cents: number | null };

  const calc = calculateLateFine(
    issue.due_date,
    returnDate,
    settings.daily_fine_cents,
    settings.max_fine_cap_cents,
  );

  res.json({
    due_date: issue.due_date,
    return_date: returnDate,
    days_late: calc.daysLate,
    daily_fine_cents: settings.daily_fine_cents,
    max_fine_cap_cents: settings.max_fine_cap_cents,
    fine_cents: calc.fineCents,
  });
});

router.post('/', requireLibrarian, (req, res) => {
  const issueId = Number(req.body?.issue_id);
  const returnDate = cleanString(req.body?.return_date, 20) || todayISO();

  const fieldErrors: Record<string, string> = {};
  if (!Number.isInteger(issueId) || issueId <= 0) fieldErrors.issue_id = 'Select an active loan.';
  if (!isValidISODate(returnDate)) fieldErrors.return_date = 'Enter a valid return date.';

  if (Object.keys(fieldErrors).length > 0) {
    res.status(400).json({ error: 'Please correct the highlighted fields.', fieldErrors });
    return;
  }

  const db = getDb();
  const issue = db
    .prepare(
      `SELECT i.*, COALESCE(m.full_name, i.member_name_snapshot) AS member_name,
              COALESCE(b.title, i.book_title_snapshot) AS book_title
       FROM issues i
       LEFT JOIN members m ON m.id = i.member_id
       LEFT JOIN books b ON b.id = i.book_id
       WHERE i.id = ?`,
    )
    .get(issueId) as
    | {
        id: number;
        book_id: number | null;
        member_id: number | null;
        member_name: string;
        book_title: string;
        issue_date: string;
        due_date: string;
        status: string;
      }
    | undefined;

  if (!issue) {
    res.status(404).json({ error: 'Loan record not found.' });
    return;
  }
  if (issue.status === 'returned') {
    res.status(409).json({ error: 'This loan has already been returned.' });
    return;
  }
  if (returnDate < issue.issue_date) {
    res.status(400).json({
      error: 'Return date cannot be earlier than the issue date.',
      fieldErrors: { return_date: `Must be on or after ${issue.issue_date}.` },
    });
    return;
  }

  const settings = db
    .prepare('SELECT daily_fine_cents, max_fine_cap_cents FROM settings WHERE id = 1')
    .get() as { daily_fine_cents: number; max_fine_cap_cents: number | null };

  const { daysLate, fineCents } = calculateLateFine(
    issue.due_date,
    returnDate,
    settings.daily_fine_cents,
    settings.max_fine_cap_cents,
  );

  let returnId = 0;
  db.exec('BEGIN IMMEDIATE');
  try {
    const retRes = db
      .prepare(
        `INSERT INTO returns (issue_id, return_date, days_late, fine_cents) VALUES (?, ?, ?, ?)`,
      )
      .run(issueId, returnDate, daysLate, fineCents);
    returnId = Number(retRes.lastInsertRowid);

    db.prepare(`UPDATE issues SET status = 'returned' WHERE id = ?`).run(issueId);

    if (issue.book_id) {
      db.prepare(
        `UPDATE books SET available_copies = MIN(total_copies, available_copies + 1) WHERE id = ?`,
      ).run(issue.book_id);
    }

    if (fineCents > 0) {
      db.prepare(
        `INSERT INTO fines (member_id, member_name_snapshot, return_id, amount_cents, reason, status, created_date, paid_date)
         VALUES (?, ?, ?, ?, ?, 'unpaid', ?, NULL)`,
      ).run(
        issue.member_id,
        issue.member_name,
        returnId,
        fineCents,
        `Late return (${daysLate} day${daysLate === 1 ? '' : 's'} late) — ${issue.book_title}`,
        returnDate,
      );
    }

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  const created = db.prepare('SELECT * FROM returns WHERE id = ?').get(returnId);
  res.status(201).json({
    returnRecord: created,
    message:
      fineCents > 0
        ? `Return recorded (${daysLate} day${daysLate === 1 ? '' : 's'} late). Fine of $${(fineCents / 100).toFixed(2)} created.`
        : `Return recorded on time. No fine incurred.`,
  });
});

router.put('/:id', requireLibrarian, (req, res) => {
  const id = Number(req.params.id);
  const returnDate = cleanString(req.body?.return_date, 20);

  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid return ID.' });
    return;
  }
  if (!isValidISODate(returnDate)) {
    res.status(400).json({
      error: 'Enter a valid return date.',
      fieldErrors: { return_date: 'Enter a valid date (YYYY-MM-DD).' },
    });
    return;
  }

  const db = getDb();
  const existing = db
    .prepare(
      `SELECT r.*, i.issue_date, i.due_date, i.member_id,
              COALESCE(m.full_name, i.member_name_snapshot) AS member_name,
              COALESCE(b.title, i.book_title_snapshot) AS book_title
       FROM returns r
       JOIN issues i ON i.id = r.issue_id
       LEFT JOIN members m ON m.id = i.member_id
       LEFT JOIN books b ON b.id = i.book_id
       WHERE r.id = ?`,
    )
    .get(id) as
    | {
        id: number;
        issue_id: number;
        issue_date: string;
        due_date: string;
        member_id: number | null;
        member_name: string;
        book_title: string;
      }
    | undefined;

  if (!existing) {
    res.status(404).json({ error: 'Return record not found.' });
    return;
  }

  if (returnDate < existing.issue_date) {
    res.status(400).json({
      error: 'Return date cannot be earlier than the issue date.',
      fieldErrors: { return_date: `Must be on or after ${existing.issue_date}.` },
    });
    return;
  }

  const existingFine = db
    .prepare('SELECT id, status FROM fines WHERE return_id = ?')
    .get(id) as { id: number; status: 'unpaid' | 'paid' } | undefined;

  if (existingFine && existingFine.status === 'paid') {
    res.status(409).json({
      error: 'Cannot recalculate return date because the linked fine has already been paid.',
    });
    return;
  }

  const settings = db
    .prepare('SELECT daily_fine_cents, max_fine_cap_cents FROM settings WHERE id = 1')
    .get() as { daily_fine_cents: number; max_fine_cap_cents: number | null };

  const { daysLate, fineCents } = calculateLateFine(
    existing.due_date,
    returnDate,
    settings.daily_fine_cents,
    settings.max_fine_cap_cents,
  );

  db.exec('BEGIN IMMEDIATE');
  try {
    db.prepare(
      'UPDATE returns SET return_date = ?, days_late = ?, fine_cents = ? WHERE id = ?',
    ).run(returnDate, daysLate, fineCents, id);

    if (existingFine) {
      if (fineCents > 0) {
        db.prepare('UPDATE fines SET amount_cents = ?, reason = ?, created_date = ? WHERE id = ?').run(
          fineCents,
          `Late return (${daysLate} day${daysLate === 1 ? '' : 's'} late) — ${existing.book_title}`,
          returnDate,
          existingFine.id,
        );
      } else {
        db.prepare('DELETE FROM fines WHERE id = ?').run(existingFine.id);
      }
    } else if (fineCents > 0) {
      db.prepare(
        `INSERT INTO fines (member_id, member_name_snapshot, return_id, amount_cents, reason, status, created_date, paid_date)
         VALUES (?, ?, ?, ?, ?, 'unpaid', ?, NULL)`,
      ).run(
        existing.member_id,
        existing.member_name,
        id,
        fineCents,
        `Late return (${daysLate} day${daysLate === 1 ? '' : 's'} late) — ${existing.book_title}`,
        returnDate,
      );
    }

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  const updated = db.prepare('SELECT * FROM returns WHERE id = ?').get(id);
  res.json({ returnRecord: updated, message: 'Return date and fine recalculated.' });
});

router.delete('/:id', requireLibrarian, (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid return ID.' });
    return;
  }

  const db = getDb();
  const existing = db
    .prepare(
      `SELECT r.id, r.issue_id, i.book_id, i.due_date
       FROM returns r JOIN issues i ON i.id = r.issue_id WHERE r.id = ?`,
    )
    .get(id) as
    | { id: number; issue_id: number; book_id: number | null; due_date: string }
    | undefined;

  if (!existing) {
    res.status(404).json({ error: 'Return record not found.' });
    return;
  }

  const linkedFine = db
    .prepare('SELECT id, status FROM fines WHERE return_id = ?')
    .get(id) as { id: number; status: 'unpaid' | 'paid' } | undefined;

  if (linkedFine && linkedFine.status === 'paid') {
    res.status(409).json({
      error: 'Cannot delete this return because its associated fine has already been paid.',
    });
    return;
  }

  db.exec('BEGIN IMMEDIATE');
  try {
    if (linkedFine) {
      db.prepare('DELETE FROM fines WHERE id = ?').run(linkedFine.id);
    }
    db.prepare('DELETE FROM returns WHERE id = ?').run(id);

    const restoredStatus = existing.due_date < todayISO() ? 'overdue' : 'issued';
    db.prepare('UPDATE issues SET status = ? WHERE id = ?').run(restoredStatus, existing.issue_id);

    if (existing.book_id) {
      db.prepare(
        `UPDATE books SET available_copies = MAX(0, available_copies - 1) WHERE id = ?`,
      ).run(existing.book_id);
    }

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  syncOverdueIssues(db);
  res.json({ ok: true, message: 'Return deleted, loan reopened, and linked unpaid fine removed.' });
});

export default router;
