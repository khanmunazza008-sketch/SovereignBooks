import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { hashPassword } from './auth.ts';
import { addDaysISO, todayISO } from './validation.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_PATH = path.join(DATA_DIR, 'library.db');

let dbInstance: DatabaseSync | null = null;

export function getDb(): DatabaseSync {
  if (dbInstance) return dbInstance;

  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }

  const db = new DatabaseSync(DB_PATH);
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA journal_mode = WAL;');

  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('librarian', 'member')),
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS login_attempts (
      identifier TEXT PRIMARY KEY,
      attempts INTEGER NOT NULL DEFAULT 0,
      first_attempt_at INTEGER NOT NULL,
      locked_until INTEGER
    );

    CREATE TABLE IF NOT EXISTS settings (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      library_name TEXT NOT NULL DEFAULT 'SovereignBooks',
      loan_period_days INTEGER NOT NULL DEFAULT 14,
      max_active_loans INTEGER NOT NULL DEFAULT 5,
      daily_fine_cents INTEGER NOT NULL DEFAULT 50,
      max_fine_cap_cents INTEGER
    );

    CREATE TABLE IF NOT EXISTS books (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      isbn TEXT UNIQUE NOT NULL,
      title TEXT NOT NULL,
      author TEXT NOT NULL,
      publisher TEXT NOT NULL,
      category TEXT NOT NULL,
      publication_year INTEGER NOT NULL,
      total_copies INTEGER NOT NULL CHECK(total_copies >= 0),
      available_copies INTEGER NOT NULL CHECK(available_copies >= 0 AND available_copies <= total_copies),
      shelf_location TEXT NOT NULL,
      added_date TEXT NOT NULL,
      cover_image TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS members (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER UNIQUE NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      full_name TEXT NOT NULL,
      email TEXT UNIQUE NOT NULL,
      phone TEXT NOT NULL,
      address TEXT NOT NULL,
      membership_start_date TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('active', 'suspended'))
    );

    CREATE TABLE IF NOT EXISTS issues (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      book_id INTEGER REFERENCES books(id) ON DELETE SET NULL,
      member_id INTEGER REFERENCES members(id) ON DELETE SET NULL,
      book_title_snapshot TEXT NOT NULL DEFAULT '',
      book_isbn_snapshot TEXT NOT NULL DEFAULT '',
      member_name_snapshot TEXT NOT NULL DEFAULT '',
      issue_date TEXT NOT NULL,
      due_date TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('issued', 'returned', 'overdue')),
      notes TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS returns (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      issue_id INTEGER UNIQUE NOT NULL REFERENCES issues(id) ON DELETE CASCADE,
      return_date TEXT NOT NULL,
      days_late INTEGER NOT NULL DEFAULT 0,
      fine_cents INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS fines (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      member_id INTEGER REFERENCES members(id) ON DELETE SET NULL,
      member_name_snapshot TEXT NOT NULL DEFAULT '',
      return_id INTEGER REFERENCES returns(id) ON DELETE SET NULL,
      amount_cents INTEGER NOT NULL CHECK(amount_cents >= 0),
      reason TEXT NOT NULL DEFAULT 'Late return',
      status TEXT NOT NULL CHECK(status IN ('unpaid', 'paid')),
      created_date TEXT NOT NULL,
      paid_date TEXT
    );
  `);

  migrateSchema(db);
  dbInstance = db;
  seedIfEmpty(db);
  syncOverdueIssues(db);
  return db;
}

const SEEDED_BOOK_COVERS: Record<string, string> = {
  '9780262033848': '/src/assets/images/book_algorithms_royal_1796719317196.jpg',
  '9780143127550': '/src/assets/images/book_literature_blush_1796719316341.jpg',
  '9780300251210': '/src/assets/images/book_architecture_urban_1796719319101.jpg',
  '9780134685991': '/src/assets/images/book_algorithms_royal_1796719317196.jpg',
  '9780393354324': '/src/assets/images/book_astrophysics_celestial_1796719319623.jpg',
  '9780812981605': '/src/assets/images/book_psychology_economics_1796719317692.jpg',
  '9780141036144': '/src/assets/images/book_classics_vintage_1796719318561.jpg',
  '9780691156781': '/src/assets/images/book_psychology_economics_1796719317692.jpg',
};

function migrateSchema(db: DatabaseSync): void {
  const cols = db.prepare('PRAGMA table_info(books)').all() as Array<{ name: string }>;
  if (!cols.some((c) => c.name === 'cover_image')) {
    db.exec(`ALTER TABLE books ADD COLUMN cover_image TEXT NOT NULL DEFAULT ''`);
  }
  const updateCover = db.prepare(
    `UPDATE books SET cover_image = ? WHERE isbn = ? AND cover_image = ''`,
  );
  for (const [isbn, coverPath] of Object.entries(SEEDED_BOOK_COVERS)) {
    updateCover.run(coverPath, isbn);
  }
  db.prepare(
    `UPDATE settings SET library_name = 'SovereignBooks' WHERE id = 1 AND library_name IN ('Bayside Civic Library', 'Bayside Royal Library')`,
  ).run();
}

export function syncOverdueIssues(db: DatabaseSync): void {
  const today = todayISO();
  db.prepare(`UPDATE issues SET status = 'overdue' WHERE status = 'issued' AND due_date < ?`).run(
    today,
  );
  db.prepare(`UPDATE issues SET status = 'issued' WHERE status = 'overdue' AND due_date >= ?`).run(
    today,
  );
}

function seedIfEmpty(db: DatabaseSync): void {
  const settingsCount = db.prepare('SELECT COUNT(*) AS count FROM settings').get() as {
    count: number;
  };
  if (settingsCount.count === 0) {
    db.prepare(
      `INSERT INTO settings (id, library_name, loan_period_days, max_active_loans, daily_fine_cents, max_fine_cap_cents)
       VALUES (1, 'SovereignBooks', 14, 5, 50, 2500)`,
    ).run();
  }

  const userCount = db.prepare('SELECT COUNT(*) AS count FROM users').get() as { count: number };
  if (userCount.count > 0) return;

  const today = todayISO();
  const libPass = process.env.LIBRARIAN_SEED_PASSWORD || 'Librarian@2026';
  const memPass = process.env.MEMBER_SEED_PASSWORD || 'Member@2026';

  db.exec('BEGIN IMMEDIATE');
  try {
    const insertUser = db.prepare(
      `INSERT INTO users (username, email, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?)`,
    );

    insertUser.run('librarian', 'librarian@bayside.lib', hashPassword(libPass), 'librarian', today);

    const claraUser = insertUser.run(
      'clara',
      'clara.bennett@bayside.lib',
      hashPassword(memPass),
      'member',
      today,
    );
    const marcusUser = insertUser.run(
      'marcus',
      'marcus.chen@bayside.lib',
      hashPassword(memPass),
      'member',
      today,
    );

    const insertMember = db.prepare(
      `INSERT INTO members (user_id, full_name, email, phone, address, membership_start_date, status)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    );

    const claraMember = insertMember.run(
      Number(claraUser.lastInsertRowid),
      'Clara Bennett',
      'clara.bennett@bayside.lib',
      '(555) 234-8910',
      '42 Harborview Lane, Apt 3B',
      addDaysISO(today, -120),
      'active',
    );
    const marcusMember = insertMember.run(
      Number(marcusUser.lastInsertRowid),
      'Marcus Chen',
      'marcus.chen@bayside.lib',
      '(555) 819-4421',
      '118 Meadowbrook Avenue',
      addDaysISO(today, -90),
      'active',
    );

    const insertBook = db.prepare(
      `INSERT INTO books (isbn, title, author, publisher, category, publication_year, total_copies, available_copies, shelf_location, added_date, cover_image)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );

    const b1 = insertBook.run(
      '9780262033848',
      'Introduction to Algorithms',
      'Thomas H. Cormen',
      'MIT Press',
      'Computer Science',
      2022,
      4,
      3,
      'CS-A12',
      addDaysISO(today, -180),
      SEEDED_BOOK_COVERS['9780262033848'],
    );
    const b2 = insertBook.run(
      '9780143127550',
      'Everything I Never Told You',
      'Celeste Ng',
      'Penguin Books',
      'Literature',
      2015,
      3,
      2,
      'LIT-B04',
      addDaysISO(today, -150),
      SEEDED_BOOK_COVERS['9780143127550'],
    );
    const b3 = insertBook.run(
      '9780300251210',
      'The Death and Life of Great American Cities',
      'Jane Jacobs',
      'Vintage Books',
      'Architecture & Urbanism',
      1992,
      3,
      3,
      'ARC-C02',
      addDaysISO(today, -140),
      SEEDED_BOOK_COVERS['9780300251210'],
    );
    insertBook.run(
      '9780134685991',
      'Effective Java',
      'Joshua Bloch',
      'Addison-Wesley',
      'Computer Science',
      2018,
      2,
      2,
      'CS-A08',
      addDaysISO(today, -110),
      SEEDED_BOOK_COVERS['9780134685991'],
    );
    insertBook.run(
      '9780393354324',
      'Astrophysics for People in a Hurry',
      'Neil deGrasse Tyson',
      'W. W. Norton',
      'Science',
      2017,
      5,
      5,
      'SCI-D11',
      addDaysISO(today, -95),
      SEEDED_BOOK_COVERS['9780393354324'],
    );
    insertBook.run(
      '9780812981605',
      'The Power of Habit',
      'Charles Duhigg',
      'Random House',
      'Psychology',
      2014,
      3,
      3,
      'PSY-E03',
      addDaysISO(today, -75),
      SEEDED_BOOK_COVERS['9780812981605'],
    );
    insertBook.run(
      '9780141036144',
      '1984',
      'George Orwell',
      'Penguin Classics',
      'Literature',
      2008,
      6,
      6,
      'LIT-B09',
      addDaysISO(today, -60),
      SEEDED_BOOK_COVERS['9780141036144'],
    );
    insertBook.run(
      '9780691156781',
      'Thinking, Fast and Slow',
      'Daniel Kahneman',
      'Princeton University Press',
      'Economics',
      2013,
      2,
      2,
      'ECO-F01',
      addDaysISO(today, -45),
      SEEDED_BOOK_COVERS['9780691156781'],
    );

    const insertIssue = db.prepare(
      `INSERT INTO issues (book_id, member_id, issue_date, due_date, status, notes)
       VALUES (?, ?, ?, ?, ?, ?)`,
    );

    // 1. Active on-time loan for Clara
    insertIssue.run(
      Number(b1.lastInsertRowid),
      Number(claraMember.lastInsertRowid),
      addDaysISO(today, -3),
      addDaysISO(today, 11),
      'issued',
      '',
    );

    // 2. Overdue loan for Marcus (6 days overdue)
    insertIssue.run(
      Number(b2.lastInsertRowid),
      Number(marcusMember.lastInsertRowid),
      addDaysISO(today, -20),
      addDaysISO(today, -6),
      'overdue',
      '',
    );

    // 3. Returned loan with late fine for Marcus (3 days late -> $1.50 unpaid)
    const lateIssue = insertIssue.run(
      Number(b3.lastInsertRowid),
      Number(marcusMember.lastInsertRowid),
      addDaysISO(today, -25),
      addDaysISO(today, -11),
      'returned',
      '',
    );

    const lateReturn = db
      .prepare(
        `INSERT INTO returns (issue_id, return_date, days_late, fine_cents)
         VALUES (?, ?, ?, ?)`,
      )
      .run(Number(lateIssue.lastInsertRowid), addDaysISO(today, -8), 3, 150);

    db.prepare(
      `INSERT INTO fines (member_id, return_id, amount_cents, reason, status, created_date, paid_date)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      Number(marcusMember.lastInsertRowid),
      Number(lateReturn.lastInsertRowid),
      150,
      'Late return (3 days late)',
      'unpaid',
      addDaysISO(today, -8),
      null,
    );

    // 4. Paid fine from earlier month/day for Clara (history)
    const claraPastIssue = insertIssue.run(
      Number(b2.lastInsertRowid),
      Number(claraMember.lastInsertRowid),
      addDaysISO(today, -35),
      addDaysISO(today, -21),
      'returned',
      '',
    );
    const claraReturn = db
      .prepare(
        `INSERT INTO returns (issue_id, return_date, days_late, fine_cents)
         VALUES (?, ?, ?, ?)`,
      )
      .run(Number(claraPastIssue.lastInsertRowid), addDaysISO(today, -19), 2, 100);

    db.prepare(
      `INSERT INTO fines (member_id, return_id, amount_cents, reason, status, created_date, paid_date)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      Number(claraMember.lastInsertRowid),
      Number(claraReturn.lastInsertRowid),
      100,
      'Late return (2 days late)',
      'paid',
      addDaysISO(today, -19),
      addDaysISO(today, -2),
    );

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}
