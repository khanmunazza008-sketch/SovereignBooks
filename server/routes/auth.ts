import { Router } from 'express';
import {
  clearSessionCookie,
  createSessionToken,
  extractSessionFromRequest,
  setSessionCookie,
  verifyPassword,
} from '../auth.ts';
import { getDb, syncOverdueIssues } from '../db.ts';
import { cleanString } from '../validation.ts';

const router = Router();
const MAX_ATTEMPTS = 5;
const WINDOW_MS = 15 * 60 * 1000; // 15 minutes

router.post('/login', (req, res) => {
  const identifierRaw = cleanString(req.body?.identifier, 254).toLowerCase();
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  const errors: Record<string, string> = {};
  if (!identifierRaw) errors.identifier = 'Email or username is required.';
  if (!password) errors.password = 'Password is required.';
  if (Object.keys(errors).length > 0) {
    res.status(400).json({ error: 'Please fill in all required fields.', fieldErrors: errors });
    return;
  }

  const db = getDb();
  const now = Date.now();

  const attemptRow = db
    .prepare('SELECT identifier, attempts, first_attempt_at, locked_until FROM login_attempts WHERE identifier = ?')
    .get(identifierRaw) as
    | { identifier: string; attempts: number; first_attempt_at: number; locked_until: number | null }
    | undefined;

  if (attemptRow?.locked_until && attemptRow.locked_until > now) {
    const minsLeft = Math.ceil((attemptRow.locked_until - now) / 60000);
    res.status(429).json({
      error: `Too many failed sign-in attempts. Account temporarily locked for ${minsLeft} minute${minsLeft === 1 ? '' : 's'}.`,
      lockedUntil: attemptRow.locked_until,
    });
    return;
  }

  const user = db
    .prepare(
      'SELECT id, username, email, password_hash, role FROM users WHERE LOWER(email) = ? OR LOWER(username) = ?',
    )
    .get(identifierRaw, identifierRaw) as
    | { id: number; username: string; email: string; password_hash: string; role: 'librarian' | 'member' }
    | undefined;

  if (!user || !verifyPassword(password, user.password_hash)) {
    let nextAttempts = 1;
    let firstAttemptAt = now;
    if (attemptRow && now - attemptRow.first_attempt_at <= WINDOW_MS) {
      nextAttempts = attemptRow.attempts + 1;
      firstAttemptAt = attemptRow.first_attempt_at;
    }
    const lockedUntil = nextAttempts >= MAX_ATTEMPTS ? now + WINDOW_MS : null;
    db.prepare(
      `INSERT INTO login_attempts (identifier, attempts, first_attempt_at, locked_until)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(identifier) DO UPDATE SET
         attempts = excluded.attempts,
         first_attempt_at = excluded.first_attempt_at,
         locked_until = excluded.locked_until`,
    ).run(identifierRaw, nextAttempts, firstAttemptAt, lockedUntil);

    if (lockedUntil) {
      res.status(429).json({
        error: 'Too many failed sign-in attempts. Sign-in locked for 15 minutes.',
        lockedUntil,
      });
      return;
    }

    const remaining = MAX_ATTEMPTS - nextAttempts;
    res.status(401).json({
      error: `Invalid email/username or password. ${remaining} attempt${remaining === 1 ? '' : 's'} remaining before temporary lockout.`,
    });
    return;
  }

  // Clear attempts on success
  db.prepare('DELETE FROM login_attempts WHERE identifier = ?').run(identifierRaw);
  syncOverdueIssues(db);

  const member =
    user.role === 'member'
      ? db
          .prepare(
            'SELECT id, full_name, email, phone, address, membership_start_date, status FROM members WHERE user_id = ?',
          )
          .get(user.id)
      : null;

  const { token, payload } = createSessionToken({
    userId: user.id,
    username: user.username,
    email: user.email,
    role: user.role,
  });

  setSessionCookie(req, res, token);
  res.json({
    token,
    csrfToken: payload.csrfToken,
    user: {
      id: user.id,
      username: user.username,
      email: user.email,
      role: user.role,
      member,
    },
  });
});

router.post('/logout', (req, res) => {
  clearSessionCookie(req, res);
  res.json({ ok: true });
});

router.get('/me', (req, res) => {
  const session = extractSessionFromRequest(req);
  if (!session) {
    res.status(401).json({ error: 'Not authenticated.' });
    return;
  }

  const db = getDb();
  syncOverdueIssues(db);

  const user = db
    .prepare('SELECT id, username, email, role FROM users WHERE id = ?')
    .get(session.userId) as
    | { id: number; username: string; email: string; role: 'librarian' | 'member' }
    | undefined;

  if (!user) {
    clearSessionCookie(req, res);
    res.status(401).json({ error: 'User no longer exists.' });
    return;
  }

  const member =
    user.role === 'member'
      ? db
          .prepare(
            'SELECT id, full_name, email, phone, address, membership_start_date, status FROM members WHERE user_id = ?',
          )
          .get(user.id)
      : null;

  res.json({
    csrfToken: session.csrfToken,
    user: {
      id: user.id,
      username: user.username,
      email: user.email,
      role: user.role,
      member,
    },
  });
});

export default router;
