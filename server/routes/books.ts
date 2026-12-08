import { Router } from 'express';
import { requireAuth, requireLibrarian } from '../auth.ts';
import { getDb, syncOverdueIssues } from '../db.ts';
import { cleanString, isValidISBN, normalizeISBN, todayISO } from '../validation.ts';

const router = Router();
router.use(requireAuth);

router.get('/', (req, res) => {
  const db = getDb();
  syncOverdueIssues(db);

  const q = cleanString(req.query.q, 120).toLowerCase();
  const category = cleanString(req.query.category, 80);
  const availability = cleanString(req.query.availability, 20);

  const conditions: string[] = [];
  const params: (string | number)[] = [];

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
  if (availability === 'available') {
    conditions.push('available_copies > 0');
  } else if (availability === 'unavailable') {
    conditions.push('available_copies = 0');
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const books = db
    .prepare(`SELECT * FROM books ${whereClause} ORDER BY title ASC, id DESC`)
    .all(...params);

  const categories = db
    .prepare('SELECT DISTINCT category FROM books ORDER BY category ASC')
    .all() as { category: string }[];

  res.json({
    books,
    categories: categories.map((c) => c.category),
  });
});

router.get('/:id', (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid book ID.' });
    return;
  }

  const db = getDb();
  const book = db.prepare('SELECT * FROM books WHERE id = ?').get(id);
  if (!book) {
    res.status(404).json({ error: 'Book not found.' });
    return;
  }

  res.json({ book });
});

router.post('/', requireLibrarian, (req, res) => {
  const isbnRaw = cleanString(req.body?.isbn, 32);
  const isbn = normalizeISBN(isbnRaw);
  const title = cleanString(req.body?.title, 200);
  const author = cleanString(req.body?.author, 150);
  const publisher = cleanString(req.body?.publisher, 150);
  const category = cleanString(req.body?.category, 80);
  const publicationYear = Number(req.body?.publication_year);
  const totalCopies = Number(req.body?.total_copies);
  const availableCopies =
    req.body?.available_copies === undefined || req.body?.available_copies === ''
      ? totalCopies
      : Number(req.body?.available_copies);
  const shelfLocation = cleanString(req.body?.shelf_location, 60);
  const coverImageRaw = cleanString(req.body?.cover_image, 300);
  const coverImage =
    coverImageRaw.startsWith('/src/assets/images/') || coverImageRaw.startsWith('https://')
      ? coverImageRaw
      : '';

  const fieldErrors: Record<string, string> = {};
  if (!isbnRaw) fieldErrors.isbn = 'ISBN is required.';
  else if (!isValidISBN(isbnRaw)) fieldErrors.isbn = 'Enter a valid ISBN-10 or ISBN-13.';
  if (!title) fieldErrors.title = 'Title is required.';
  if (!author) fieldErrors.author = 'Author is required.';
  if (!publisher) fieldErrors.publisher = 'Publisher is required.';
  if (!category) fieldErrors.category = 'Category is required.';

  const maxYear = new Date().getFullYear() + 1;
  if (!Number.isInteger(publicationYear) || publicationYear < 1450 || publicationYear > maxYear) {
    fieldErrors.publication_year = `Publication year must be between 1450 and ${maxYear}.`;
  }
  if (!Number.isInteger(totalCopies) || totalCopies < 0 || totalCopies > 10000) {
    fieldErrors.total_copies = 'Total copies must be a whole number (0 or more).';
  }
  if (
    !Number.isInteger(availableCopies) ||
    availableCopies < 0 ||
    (Number.isInteger(totalCopies) && availableCopies > totalCopies)
  ) {
    fieldErrors.available_copies =
      'Available copies must be between 0 and total copies.';
  }
  if (!shelfLocation) fieldErrors.shelf_location = 'Shelf location is required.';

  if (Object.keys(fieldErrors).length > 0) {
    res.status(400).json({ error: 'Please correct the highlighted fields.', fieldErrors });
    return;
  }

  const db = getDb();
  const duplicate = db.prepare('SELECT id FROM books WHERE isbn = ?').get(isbn);
  if (duplicate) {
    res.status(409).json({
      error: 'A book with this ISBN already exists in the catalogue.',
      fieldErrors: { isbn: 'This ISBN is already registered.' },
    });
    return;
  }

  const addedDate = todayISO();
  const result = db
    .prepare(
      `INSERT INTO books (isbn, title, author, publisher, category, publication_year, total_copies, available_copies, shelf_location, added_date, cover_image)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      isbn,
      title,
      author,
      publisher,
      category,
      publicationYear,
      totalCopies,
      availableCopies,
      shelfLocation,
      addedDate,
      coverImage,
    );

  const book = db.prepare('SELECT * FROM books WHERE id = ?').get(Number(result.lastInsertRowid));
  res.status(201).json({ book, message: 'Book added to catalogue.' });
});

router.put('/:id', requireLibrarian, (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid book ID.' });
    return;
  }

  const db = getDb();
  const existing = db.prepare('SELECT * FROM books WHERE id = ?').get(id) as
    | { id: number; total_copies: number; available_copies: number; cover_image: string }
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Book not found.' });
    return;
  }

  const isbnRaw = cleanString(req.body?.isbn, 32);
  const isbn = normalizeISBN(isbnRaw);
  const title = cleanString(req.body?.title, 200);
  const author = cleanString(req.body?.author, 150);
  const publisher = cleanString(req.body?.publisher, 150);
  const category = cleanString(req.body?.category, 80);
  const publicationYear = Number(req.body?.publication_year);
  const totalCopies = Number(req.body?.total_copies);
  const availableCopies = Number(req.body?.available_copies);
  const shelfLocation = cleanString(req.body?.shelf_location, 60);
  const coverImageRaw = cleanString(req.body?.cover_image, 300);
  const coverImage =
    coverImageRaw === ''
      ? ''
      : coverImageRaw.startsWith('/src/assets/images/') || coverImageRaw.startsWith('https://')
        ? coverImageRaw
        : existing.cover_image;

  const activeLoans = (
    db
      .prepare(
        `SELECT COUNT(*) AS count FROM issues WHERE book_id = ? AND status IN ('issued', 'overdue')`,
      )
      .get(id) as { count: number }
  ).count;

  const fieldErrors: Record<string, string> = {};
  if (!isbnRaw) fieldErrors.isbn = 'ISBN is required.';
  else if (!isValidISBN(isbnRaw)) fieldErrors.isbn = 'Enter a valid ISBN-10 or ISBN-13.';
  if (!title) fieldErrors.title = 'Title is required.';
  if (!author) fieldErrors.author = 'Author is required.';
  if (!publisher) fieldErrors.publisher = 'Publisher is required.';
  if (!category) fieldErrors.category = 'Category is required.';

  const maxYear = new Date().getFullYear() + 1;
  if (!Number.isInteger(publicationYear) || publicationYear < 1450 || publicationYear > maxYear) {
    fieldErrors.publication_year = `Publication year must be between 1450 and ${maxYear}.`;
  }
  if (!Number.isInteger(totalCopies) || totalCopies < activeLoans || totalCopies > 10000) {
    fieldErrors.total_copies = `Total copies cannot be less than active loans (${activeLoans}).`;
  }
  if (
    !Number.isInteger(availableCopies) ||
    availableCopies < 0 ||
    (Number.isInteger(totalCopies) && availableCopies > totalCopies)
  ) {
    fieldErrors.available_copies = 'Available copies must be between 0 and total copies.';
  }
  if (!shelfLocation) fieldErrors.shelf_location = 'Shelf location is required.';

  if (Object.keys(fieldErrors).length > 0) {
    res.status(400).json({ error: 'Please correct the highlighted fields.', fieldErrors });
    return;
  }

  const duplicate = db.prepare('SELECT id FROM books WHERE isbn = ? AND id != ?').get(isbn, id);
  if (duplicate) {
    res.status(409).json({
      error: 'Another book already uses this ISBN.',
      fieldErrors: { isbn: 'This ISBN belongs to another book.' },
    });
    return;
  }

  db.prepare(
    `UPDATE books
     SET isbn = ?, title = ?, author = ?, publisher = ?, category = ?, publication_year = ?,
         total_copies = ?, available_copies = ?, shelf_location = ?, cover_image = ?
     WHERE id = ?`,
  ).run(
    isbn,
    title,
    author,
    publisher,
    category,
    publicationYear,
    totalCopies,
    availableCopies,
    shelfLocation,
    coverImage,
    id,
  );

  const book = db.prepare('SELECT * FROM books WHERE id = ?').get(id);
  res.json({ book, message: 'Book details updated.' });
});

router.delete('/:id', requireLibrarian, (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid book ID.' });
    return;
  }

  const db = getDb();
  syncOverdueIssues(db);

  const existing = db.prepare('SELECT id, title, isbn FROM books WHERE id = ?').get(id) as
    | { id: number; title: string; isbn: string }
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Book not found.' });
    return;
  }

  const activeCount = (
    db
      .prepare(
        `SELECT COUNT(*) AS count FROM issues WHERE book_id = ? AND status IN ('issued', 'overdue')`,
      )
      .get(id) as { count: number }
  ).count;

  if (activeCount > 0) {
    res.status(409).json({
      error: `Cannot delete "${existing.title}" because it has ${activeCount} active loan${activeCount === 1 ? '' : 's'}. Return all copies before deleting.`,
    });
    return;
  }

  db.exec('BEGIN IMMEDIATE');
  try {
    db.prepare(
      `UPDATE issues SET book_title_snapshot = ?, book_isbn_snapshot = ? WHERE book_id = ? AND book_title_snapshot = ''`,
    ).run(existing.title, existing.isbn, id);
    db.prepare('DELETE FROM books WHERE id = ?').run(id);
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  res.json({ ok: true, message: `"${existing.title}" deleted from catalogue.` });
});

export default router;
