import { Router } from 'express';
import { getDb } from '../db.ts';
import { cleanString } from '../validation.ts';

const router = Router();

router.get('/overview', (req, res) => {
  const db = getDb();
  const q = cleanString(req.query.q, 120).toLowerCase();
  const category = cleanString(req.query.category, 80);

  const settings = db
    .prepare(
      'SELECT library_name, loan_period_days, max_active_loans, daily_fine_cents, max_fine_cap_cents FROM settings WHERE id = 1',
    )
    .get() as {
    library_name: string;
    loan_period_days: number;
    max_active_loans: number;
    daily_fine_cents: number;
    max_fine_cap_cents: number | null;
  };

  const totals = db
    .prepare(
      `SELECT COUNT(*) AS total_titles,
              COALESCE(SUM(total_copies), 0) AS total_copies,
              COALESCE(SUM(available_copies), 0) AS available_copies
       FROM books`,
    )
    .get() as { total_titles: number; total_copies: number; available_copies: number };

  const conditions: string[] = [];
  const params: string[] = [];
  if (q) {
    const like = `%${q}%`;
    conditions.push(
      '(LOWER(title) LIKE ? OR LOWER(author) LIKE ? OR LOWER(isbn) LIKE ? OR LOWER(category) LIKE ?)',
    );
    params.push(like, like, like, like);
  }
  if (category && category !== 'all') {
    conditions.push('category = ?');
    params.push(category);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const books = db
    .prepare(
      `SELECT id, isbn, title, author, publisher, category, publication_year, total_copies, available_copies, shelf_location, cover_image
       FROM books
       ${whereClause}
       ORDER BY title ASC`,
    )
    .all(...params);

  const categories = db
    .prepare('SELECT DISTINCT category FROM books ORDER BY category ASC')
    .all() as { category: string }[];

  res.json({
    settings,
    totals,
    books,
    categories: categories.map((c) => c.category),
  });
});

export default router;
