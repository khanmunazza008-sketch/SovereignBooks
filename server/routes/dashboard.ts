import { Router } from 'express';
import { requireAuth, requireLibrarian, type AuthenticatedRequest } from '../auth.ts';
import { getDb, syncOverdueIssues } from '../db.ts';
import { addDaysISO, cleanString, dollarsToCents, isValidISODate, todayISO } from '../validation.ts';

const router = Router();
router.use(requireAuth);

router.get('/dashboard', (req: AuthenticatedRequest, res) => {
  if (!req.session) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }

  const db = getDb();
  syncOverdueIssues(db);
  const today = todayISO();
  const monthPrefix = `${today.slice(0, 7)}%`;

  if (req.session.role === 'librarian') {
    const bookStats = db
      .prepare(
        `SELECT COUNT(*) AS total_books,
                COALESCE(SUM(total_copies), 0) AS total_copies,
                COALESCE(SUM(available_copies), 0) AS available_copies
         FROM books`,
      )
      .get() as { total_books: number; total_copies: number; available_copies: number };

    const copiesOnLoan = Math.max(0, bookStats.total_copies - bookStats.available_copies);

    const activeMembers = (
      db.prepare(`SELECT COUNT(*) AS count FROM members WHERE status = 'active'`).get() as {
        count: number;
      }
    ).count;

    const activeLoans = (
      db
        .prepare(`SELECT COUNT(*) AS count FROM issues WHERE status IN ('issued', 'overdue')`)
        .get() as { count: number }
    ).count;

    const overdueLoans = (
      db.prepare(`SELECT COUNT(*) AS count FROM issues WHERE status = 'overdue'`).get() as {
        count: number;
      }
    ).count;

    const unpaidFinesCents = (
      db
        .prepare(`SELECT COALESCE(SUM(amount_cents), 0) AS total FROM fines WHERE status = 'unpaid'`)
        .get() as { total: number }
    ).total;

    const finesCollectedMonthCents = (
      db
        .prepare(
          `SELECT COALESCE(SUM(amount_cents), 0) AS total FROM fines WHERE status = 'paid' AND paid_date LIKE ?`,
        )
        .get(monthPrefix) as { total: number }
    ).total;

    const overdueList = db
      .prepare(
        `SELECT i.id, i.issue_date, i.due_date,
          COALESCE(b.title, i.book_title_snapshot) AS book_title,
          COALESCE(m.full_name, i.member_name_snapshot) AS member_name,
          COALESCE(m.email, '') AS member_email
         FROM issues i
         LEFT JOIN books b ON b.id = i.book_id
         LEFT JOIN members m ON m.id = i.member_id
         WHERE i.status = 'overdue'
         ORDER BY i.due_date ASC
         LIMIT 10`,
      )
      .all();

    const recentActivity = db
      .prepare(
        `SELECT * FROM (
          SELECT 'issue' AS event_type, i.id AS id, i.issue_date AS event_date,
            COALESCE(b.title, i.book_title_snapshot) AS book_title,
            COALESCE(m.full_name, i.member_name_snapshot) AS member_name,
            i.status AS detail
           FROM issues i
           LEFT JOIN books b ON b.id = i.book_id
           LEFT JOIN members m ON m.id = i.member_id
           UNION ALL
           SELECT 'return' AS event_type, r.id AS id, r.return_date AS event_date,
            COALESCE(b.title, i.book_title_snapshot) AS book_title,
            COALESCE(m.full_name, i.member_name_snapshot) AS member_name,
            CASE WHEN r.days_late > 0 THEN r.days_late || 'd late' ELSE 'On time' END AS detail
           FROM returns r
           JOIN issues i ON i.id = r.issue_id
           LEFT JOIN books b ON b.id = i.book_id
           LEFT JOIN members m ON m.id = i.member_id
        )
        ORDER BY event_date DESC, id DESC
        LIMIT 8`,
      )
      .all();

    res.json({
      role: 'librarian',
      totals: {
        total_books: bookStats.total_books,
        total_copies: bookStats.total_copies,
        copies_on_loan: copiesOnLoan,
        available_copies: bookStats.available_copies,
        active_members: activeMembers,
        active_loans: activeLoans,
        overdue_loans: overdueLoans,
        unpaid_fines_cents: unpaidFinesCents,
        fines_collected_this_month_cents: finesCollectedMonthCents,
      },
      overdueList,
      recentActivity,
    });
    return;
  }

  // Member personal dashboard
  const member = db
    .prepare('SELECT * FROM members WHERE user_id = ?')
    .get(req.session.userId) as
    | { id: number; full_name: string; status: string; email: string }
    | undefined;

  if (!member) {
    res.status(404).json({ error: 'Member record not found.' });
    return;
  }

  const activeIssues = db
    .prepare(
      `SELECT i.*, COALESCE(b.title, i.book_title_snapshot) AS book_title,
              COALESCE(b.author, '') AS book_author,
              COALESCE(b.isbn, i.book_isbn_snapshot) AS book_isbn
       FROM issues i
       LEFT JOIN books b ON b.id = i.book_id
       WHERE i.member_id = ? AND i.status IN ('issued', 'overdue')
       ORDER BY i.due_date ASC`,
    )
    .all(member.id) as { due_date: string; status: string }[];

  const overdueCount = activeIssues.filter((i) => i.status === 'overdue').length;
  const nextDueDate = activeIssues.length > 0 ? activeIssues[0].due_date : null;

  const unpaidFinesCents = (
    db
      .prepare(
        `SELECT COALESCE(SUM(amount_cents), 0) AS total FROM fines WHERE member_id = ? AND status = 'unpaid'`,
      )
      .get(member.id) as { total: number }
  ).total;

  res.json({
    role: 'member',
    member,
    totals: {
      active_loans: activeIssues.length,
      overdue_loans: overdueCount,
      next_due_date: nextDueDate,
      unpaid_fines_cents: unpaidFinesCents,
    },
    activeLoans: activeIssues,
  });
});

router.get('/reports', requireLibrarian, (req, res) => {
  const db = getDb();
  syncOverdueIssues(db);

  const today = todayISO();
  const startDate =
    cleanString(req.query.start_date, 20) || addDaysISO(today, -30);
  const endDate = cleanString(req.query.end_date, 20) || today;

  if (!isValidISODate(startDate) || !isValidISODate(endDate)) {
    res.status(400).json({ error: 'Invalid date range provided.' });
    return;
  }

  const settings = db.prepare('SELECT * FROM settings WHERE id = 1').get();
  const books = db.prepare('SELECT * FROM books ORDER BY title ASC').all();
  const bookTotals = db
    .prepare(
      `SELECT COUNT(*) AS total_titles,
              COALESCE(SUM(total_copies), 0) AS total_copies,
              COALESCE(SUM(available_copies), 0) AS available_copies
       FROM books`,
    )
    .get() as { total_titles: number; total_copies: number; available_copies: number };

  const issuedInPeriod = db
    .prepare(
      `SELECT i.id, i.issue_date, i.due_date, i.status,
              COALESCE(b.title, i.book_title_snapshot) AS book_title,
              COALESCE(m.full_name, i.member_name_snapshot) AS member_name
       FROM issues i
       LEFT JOIN books b ON b.id = i.book_id
       LEFT JOIN members m ON m.id = i.member_id
       WHERE i.issue_date >= ? AND i.issue_date <= ?
       ORDER BY i.issue_date DESC`,
    )
    .all(startDate, endDate);

  const returnedInPeriod = db
    .prepare(
      `SELECT r.id, r.return_date, r.days_late, r.fine_cents,
              COALESCE(b.title, i.book_title_snapshot) AS book_title,
              COALESCE(m.full_name, i.member_name_snapshot) AS member_name
       FROM returns r
       JOIN issues i ON i.id = r.issue_id
       LEFT JOIN books b ON b.id = i.book_id
       LEFT JOIN members m ON m.id = i.member_id
       WHERE r.return_date >= ? AND r.return_date <= ?
       ORDER BY r.return_date DESC`,
    )
    .all(startDate, endDate);

  const overdueItems = db
    .prepare(
      `SELECT i.id, i.issue_date, i.due_date,
              COALESCE(b.title, i.book_title_snapshot) AS book_title,
              COALESCE(m.full_name, i.member_name_snapshot) AS member_name,
              COALESCE(m.email, '') AS member_email
       FROM issues i
       LEFT JOIN books b ON b.id = i.book_id
       LEFT JOIN members m ON m.id = i.member_id
       WHERE i.status = 'overdue'
       ORDER BY i.due_date ASC`,
    )
    .all();

  const finesCollectedCents = (
    db
      .prepare(
        `SELECT COALESCE(SUM(amount_cents), 0) AS total FROM fines WHERE status = 'paid' AND paid_date >= ? AND paid_date <= ?`,
      )
      .get(startDate, endDate) as { total: number }
  ).total;

  const finesIssuedInPeriodCents = (
    db
      .prepare(
        `SELECT COALESCE(SUM(amount_cents), 0) AS total FROM fines WHERE created_date >= ? AND created_date <= ?`,
      )
      .get(startDate, endDate) as { total: number }
  ).total;

  const finesOutstandingCents = (
    db
      .prepare(`SELECT COALESCE(SUM(amount_cents), 0) AS total FROM fines WHERE status = 'unpaid'`)
      .get() as { total: number }
  ).total;

  res.json({
    settings,
    period: { start_date: startDate, end_date: endDate, generated_at: today },
    inventory: {
      ...bookTotals,
      on_loan_copies: Math.max(0, bookTotals.total_copies - bookTotals.available_copies),
      books,
    },
    issuedInPeriod,
    returnedInPeriod,
    overdueItems,
    finesSummary: {
      collected_in_period_cents: finesCollectedCents,
      assessed_in_period_cents: finesIssuedInPeriodCents,
      total_outstanding_cents: finesOutstandingCents,
    },
  });
});

router.get('/settings', requireLibrarian, (_req, res) => {
  const db = getDb();
  const settings = db.prepare('SELECT * FROM settings WHERE id = 1').get();
  res.json({ settings });
});

router.put('/settings', requireLibrarian, (req, res) => {
  const libraryName = cleanString(req.body?.library_name, 120) || 'SovereignBooks';
  const loanPeriodDays = Number(req.body?.loan_period_days);
  const maxActiveLoans = Number(req.body?.max_active_loans);
  const dailyFineCents = dollarsToCents(req.body?.daily_fine);
  const maxCapRaw = req.body?.max_fine_cap;
  const maxFineCapCents =
    maxCapRaw === '' || maxCapRaw === null || maxCapRaw === undefined
      ? null
      : dollarsToCents(maxCapRaw);

  const fieldErrors: Record<string, string> = {};
  if (!Number.isInteger(loanPeriodDays) || loanPeriodDays < 1 || loanPeriodDays > 90) {
    fieldErrors.loan_period_days = 'Loan period must be between 1 and 90 days.';
  }
  if (!Number.isInteger(maxActiveLoans) || maxActiveLoans < 1 || maxActiveLoans > 25) {
    fieldErrors.max_active_loans = 'Maximum active loans must be between 1 and 25.';
  }
  if (dailyFineCents === null || dailyFineCents < 0 || dailyFineCents > 5000) {
    fieldErrors.daily_fine = 'Daily fine rate must be between $0.00 and $50.00.';
  }
  if (
    maxCapRaw !== '' &&
    maxCapRaw !== null &&
    maxCapRaw !== undefined &&
    (maxFineCapCents === null || maxFineCapCents < 0 || maxFineCapCents > 50000)
  ) {
    fieldErrors.max_fine_cap = 'Maximum fine cap must be a valid amount up to $500.00.';
  }

  if (Object.keys(fieldErrors).length > 0) {
    res.status(400).json({ error: 'Please correct the highlighted fields.', fieldErrors });
    return;
  }

  const db = getDb();
  db.prepare(
    `UPDATE settings
     SET library_name = ?, loan_period_days = ?, max_active_loans = ?, daily_fine_cents = ?, max_fine_cap_cents = ?
     WHERE id = 1`,
  ).run(libraryName, loanPeriodDays, maxActiveLoans, dailyFineCents, maxFineCapCents);

  const settings = db.prepare('SELECT * FROM settings WHERE id = 1').get();
  res.json({ settings, message: 'Library policy settings saved.' });
});

export default router;
