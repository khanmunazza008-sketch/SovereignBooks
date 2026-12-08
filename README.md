# SovereignBooks — Library Management System

A responsive full-stack library management web application built with **TypeScript**, **React**, **Express**, and **SQLite** (`node:sqlite`), designed with a soft light blue and light pink theme.

## Demo Credentials

The database is automatically seeded on first startup with hashed (`scrypt`) passwords:

| Role | Name | Username | Email | Password |
| --- | --- | --- | --- | --- |
| **Librarian (Admin)** | Library Staff | `librarian` | `librarian@bayside.lib` | `Librarian@2026` |
| **Member 1** | Clara Bennett | `clara` | `clara.bennett@bayside.lib` | `Member@2026` |
| **Member 2** | Marcus Chen | `marcus` | `marcus.chen@bayside.lib` | `Member@2026` |

> Note: Marcus Chen is seeded with one overdue loan and one unpaid late fine (`$1.50`) so you can immediately verify overdue warnings and borrowing restrictions.

## Key Features

- **Authentication & Role Access**: Email/username + password login, brute-force protection (5 failed attempts lock for 15 minutes), `scrypt` password hashing, signed sessions, CSRF verification, and server-enforced librarian vs. member RBAC (`403` on unauthorized access).
- **Book Catalogue**: Add, edit, delete (blocked when active loans exist), search by title/author/ISBN/category, filter by category and availability, and view details.
- **Members**: Add members (creates a linked login account), edit status (`active` / `suspended`), delete (blocked when active loans or unpaid fines exist), search, and member self-service contact updates.
- **Issues (Loans)**: Configurable loan period (default 14 days) and loan limit (default 5), blocks suspended members or members with unpaid fines, edit due date with reason, and mistake deletion.
- **Returns & Automatic Late Fines**: Live fine preview before saving, automatic whole-day late calculation (`days_late × daily_rate`, optional cap), date edit recalculation, and return deletion reversal.
- **Fines**: View unpaid/paid fines, add manual fines, edit unpaid fines, mark as paid, and delete unpaid fines created in error.
- **Dashboard & Printable Reports**: Role-specific dashboards and a date-range printable report with dedicated `@media print` styling.

## Run Locally

1. Install dependencies:
   ```bash
   npm install
   ```
2. Start the development server on port `3000`:
   ```bash
   npm run dev
   ```
3. Build for production and start:
   ```bash
   npm run build
   npm start
   ```
