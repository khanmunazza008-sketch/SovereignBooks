import React, { useCallback, useEffect, useState } from 'react';
import { ArrowRight, Menu, Search, X } from 'lucide-react';
import { apiRequest, formatMoney } from '../lib/api';
import type { AuthUser, BookRecord, LibrarySettings } from '../types';
import { BookCoverImage, RoyalLibraryLogo } from './RoyalLogo';
import { StatusTag, inputClass } from './UiPrimitives';

interface PublicOverviewResponse {
  settings: Omit<LibrarySettings, 'id'>;
  totals: {
    total_titles: number;
    total_copies: number;
    available_copies: number;
  };
  books: BookRecord[];
  categories: string[];
}

export function MainPage({
  user,
  onNavigateLogin,
  onNavigateDashboard,
}: {
  user: AuthUser | null;
  onNavigateLogin: () => void;
  onNavigateDashboard: () => void;
}) {
  const [data, setData] = useState<PublicOverviewResponse | null>(null);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('all');
  const [loading, setLoading] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const loadOverview = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (query.trim()) params.set('q', query.trim());
      if (category !== 'all') params.set('category', category);
      const res = await apiRequest<PublicOverviewResponse>(
        `/api/public/overview?${params.toString()}`,
      );
      setData(res);
    } catch {
      // Keep UI resilient if transient fetch error occurs
    } finally {
      setLoading(false);
    }
  }, [query, category]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadOverview();
    }, 150);
    return () => clearTimeout(timer);
  }, [loadOverview]);

  const primaryAction = user ? onNavigateDashboard : onNavigateLogin;
  const primaryLabel = user ? 'Open Dashboard' : 'Sign In';

  const settings = data?.settings;
  const totals = data?.totals;

  return (
    <div className="min-h-screen bg-[#F5F8FE] text-[#162040]">
      {/* Top Bar (3-zone contract: Wordmark — 4 Nav Links — 1 Primary Action) */}
      <header className="sticky top-0 z-30 border-b border-[#DFC78F]/70 bg-white/95 backdrop-blur-xs">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-8 px-4 sm:px-8">
          {/* Zone 1: Single-line Royal Crest Wordmark */}
          <a href="#top" className="shrink-0 whitespace-nowrap focus-visible:outline-2">
            <RoyalLibraryLogo size="sm" />
          </a>

          {/* Zone 2: 4 Clean Single-Line Nav Links */}
          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-6 text-sm font-medium text-[#48587B]"
          >
            <a
              href="#catalogue"
              className="transition-colors hover:text-[#1E3A8A] hover:underline underline-offset-4 whitespace-nowrap shrink-0"
            >
              Catalogue
            </a>
            <a
              href="#services"
              className="transition-colors hover:text-[#1E3A8A] hover:underline underline-offset-4 whitespace-nowrap shrink-0"
            >
              Services
            </a>
            <a
              href="#policies"
              className="transition-colors hover:text-[#1E3A8A] hover:underline underline-offset-4 whitespace-nowrap shrink-0"
            >
              Policies
            </a>
            <a
              href="#hours"
              className="transition-colors hover:text-[#1E3A8A] hover:underline underline-offset-4 whitespace-nowrap shrink-0"
            >
              Hours
            </a>
          </nav>

          {/* Zone 3: 1 Primary Action */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={primaryAction}
              className="hidden sm:inline-flex min-h-[40px] items-center justify-center rounded-lg bg-[#1E3A8A] px-4 py-2 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#172E6E] whitespace-nowrap shrink-0"
            >
              {primaryLabel}
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileMenuOpen}
              className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#D2E0F2] bg-[#EEF5FD] text-[#162040] md:hidden"
            >
              {mobileMenuOpen ? (
                <X className="h-5 w-5" aria-hidden="true" />
              ) : (
                <Menu className="h-5 w-5" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="border-t border-[#D2E0F2] bg-white px-4 py-4 md:hidden">
            <nav aria-label="Mobile navigation" className="flex flex-col space-y-2 text-sm font-medium">
              <a
                href="#catalogue"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-lg px-3 py-2 text-[#162040] hover:bg-[#EEF5FD]"
              >
                Catalogue
              </a>
              <a
                href="#services"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-lg px-3 py-2 text-[#162040] hover:bg-[#EEF5FD]"
              >
                Services
              </a>
              <a
                href="#policies"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-lg px-3 py-2 text-[#162040] hover:bg-[#EEF5FD]"
              >
                Policies
              </a>
              <a
                href="#hours"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-lg px-3 py-2 text-[#162040] hover:bg-[#EEF5FD]"
              >
                Hours
              </a>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  primaryAction();
                }}
                className="mt-2 min-h-[44px] w-full rounded-lg bg-[#1E3A8A] px-4 py-2 text-center text-sm font-semibold text-white"
              >
                {primaryLabel}
              </button>
            </nav>
          </div>
        )}
      </header>

      <main id="top">
        {/* Royal Hero Split */}
        <section className="border-b border-[#DFC78F]/60 bg-gradient-to-b from-white via-[#F5F8FE] to-[#EEF5FD]/70">
          <div className="mx-auto max-w-6xl px-4 py-12 sm:px-8 lg:py-16">
            <div className="grid items-stretch gap-10 lg:grid-cols-12">
              <div className="flex flex-col justify-center lg:col-span-6">
                <p className="text-sm font-semibold text-[#831843]">
                  Royal Pavilion Reading Room &amp; Civic Collection
                </p>
                <h1
                  className="mt-3 font-bold tracking-tight text-[#162040]"
                  style={{ fontSize: 'clamp(2.25rem, 4vw, 3.35rem)', lineHeight: 1.12 }}
                >
                  A distinguished library for timeless reading and effortless circulation
                </h1>
                <p className="mt-4 max-w-xl text-base text-[#48587B]">
                  Explore our clothbound catalogue in real time, verify shelf availability before your visit, and sign in to manage member loans, due dates, and fine balances.
                </p>

                <div className="mt-7 flex flex-wrap items-center gap-4">
                  <button
                    type="button"
                    onClick={primaryAction}
                    className="inline-flex min-h-[46px] items-center gap-2 rounded-lg bg-[#1E3A8A] px-6 py-2.5 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#172E6E] whitespace-nowrap"
                  >
                    <span>{user ? 'Go to Dashboard' : 'Member & Staff Sign In'}</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <a
                    href="#catalogue"
                    className="inline-flex min-h-[46px] items-center rounded-lg border border-[#DFC78F] bg-[#FDF2F6] px-5 py-2.5 text-sm font-semibold text-[#831843] transition-colors duration-150 hover:bg-[#FCE4EC] whitespace-nowrap"
                  >
                    Explore Book Gallery
                  </a>
                </div>
              </div>

              <div className="lg:col-span-6">
                <div className="royal-frame h-full overflow-hidden rounded-2xl bg-gradient-to-br from-[#DCEBFA] to-[#FCE4EC] p-2">
                  <div className="h-full overflow-hidden rounded-xl">
                    <img
                      src="/src/assets/images/library_reading_atrium_1796718517841.jpg"
                      alt="Sunlit SovereignBooks reading room with pale blue bookshelves and blush lounge seating"
                      referrerPolicy="no-referrer"
                      className="h-full min-h-[260px] w-full object-cover"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Full-Width 4-Column Live Stats Strip */}
            <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-xl border border-[#D2E0F2] bg-white p-4">
                <p className="text-xs font-medium text-[#48587B]">Catalogued Titles</p>
                <p className="mt-1 font-mono-tabular text-2xl font-bold text-[#162040]">
                  {totals ? totals.total_titles : '—'}
                </p>
              </div>
              <div className="rounded-xl border border-[#D2E0F2] bg-[#DCEBFA]/45 p-4">
                <p className="text-xs font-medium text-[#48587B]">Copies Ready to Borrow</p>
                <p className="mt-1 font-mono-tabular text-2xl font-bold text-[#162040]">
                  {totals ? `${totals.available_copies} / ${totals.total_copies}` : '—'}
                </p>
              </div>
              <div className="rounded-xl border border-[#F2C2D4] bg-[#FDF2F6] p-4">
                <p className="text-xs font-medium text-[#831843]">Standard Loan Period</p>
                <p className="mt-1 font-mono-tabular text-2xl font-bold text-[#162040]">
                  {settings ? `${settings.loan_period_days} days` : '14 days'}
                </p>
              </div>
              <div className="rounded-xl border border-[#DFC78F] bg-white p-4">
                <p className="text-xs font-medium text-[#48587B]">Daily Late Fee</p>
                <p className="mt-1 font-mono-tabular text-2xl font-bold text-[#162040]">
                  {settings ? formatMoney(settings.daily_fine_cents) : '$0.50'}
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Public Book Catalogue Gallery with Real Book Photos */}
        <section id="catalogue" className="mx-auto max-w-6xl px-4 py-14 sm:px-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="text-2xl font-bold text-[#162040]">The Royal Collection</h2>
              <p className="mt-1 text-sm text-[#48587B]">
                Browse photographed editions by title, author, ISBN, or subject.
              </p>
            </div>
            <button
              type="button"
              onClick={primaryAction}
              className="text-sm font-semibold text-[#1E3A8A] hover:underline whitespace-nowrap"
            >
              {user ? 'Manage in workspace →' : 'Sign in to borrow →'}
            </button>
          </div>

          <div className="mt-6 grid gap-3 rounded-xl border border-[#D2E0F2] bg-white p-4 md:grid-cols-12">
            <div className="md:col-span-8">
              <label htmlFor="public-cat-search" className="sr-only">
                Search public book catalogue
              </label>
              <div className="relative">
                <Search
                  className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#48587B]"
                  aria-hidden="true"
                />
                <input
                  id="public-cat-search"
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search by title, author, ISBN, or category..."
                  className={`${inputClass()} pl-10`}
                />
              </div>
            </div>
            <div className="md:col-span-4">
              <label htmlFor="public-cat-filter" className="sr-only">
                Filter catalogue by category
              </label>
              <select
                id="public-cat-filter"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className={inputClass()}
              >
                <option value="all">All Categories</option>
                {(data?.categories || []).map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {loading ? (
            <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {Array.from({ length: 4 }).map((_, idx) => (
                <div
                  key={idx}
                  className="h-80 animate-pulse rounded-xl border border-[#D2E0F2] bg-white p-4"
                />
              ))}
            </div>
          ) : !data || data.books.length === 0 ? (
            <div className="mt-6 rounded-xl border border-[#D2E0F2] bg-white p-10 text-center">
              <p className="text-base font-semibold text-[#162040]">No matching books found</p>
              <p className="mt-1 text-sm text-[#48587B]">
                Try a different search term or choose &ldquo;All Categories&rdquo;.
              </p>
            </div>
          ) : (
            <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {data.books.map((book) => (
                <article
                  key={book.id}
                  className="group flex flex-col justify-between overflow-hidden rounded-xl border border-[#D2E0F2] bg-white transition-all duration-150 hover:border-[#DFC78F] hover:shadow-sm"
                >
                  <div>
                    <div className="relative aspect-[3/4] w-full overflow-hidden bg-[#EEF5FD] p-3">
                      <BookCoverImage
                        coverUrl={book.cover_image}
                        title={book.title}
                        category={book.category}
                        className="h-full w-full transition-transform duration-200 group-hover:scale-[1.02]"
                      />
                    </div>
                    <div className="p-4 pb-3">
                      <p className="text-xs font-medium text-[#831843]">
                        {book.category} · {book.publication_year}
                      </p>
                      <h3 className="mt-1 line-clamp-2 font-royal-display text-base font-bold text-[#162040]">
                        {book.title}
                      </h3>
                      <p className="mt-0.5 text-xs text-[#48587B]">{book.author}</p>
                    </div>
                  </div>

                  <div className="border-t border-[#EEF5FD] bg-[#F5F8FE]/60 px-4 py-3">
                    <div className="flex items-center justify-between gap-2">
                      <StatusTag status={book.available_copies > 0 ? 'available' : 'unavailable'} />
                      <span className="font-mono-tabular text-xs font-semibold text-[#162040]">
                        {book.available_copies} / {book.total_copies}
                      </span>
                    </div>
                    <p className="mt-2 font-mono-tabular text-[11px] text-[#48587B]">
                      Shelf {book.shelf_location} · ISBN {book.isbn}
                    </p>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        {/* Services & Borrowing Policies */}
        <section id="services" className="border-t border-[#DFC78F]/60 bg-white py-14">
          <div className="mx-auto max-w-6xl px-4 sm:px-8">
            <h2 className="text-2xl font-bold text-[#162040]">Royal Library Services</h2>
            <p className="mt-1 text-sm text-[#48587B]">
              Dedicated portals for library members and circulation staff.
            </p>

            <div className="mt-8 grid gap-6 lg:grid-cols-12">
              <div className="grid gap-4 sm:grid-cols-2 lg:col-span-7">
                <div className="rounded-xl border border-[#D2E0F2] bg-[#F5F8FE] p-5">
                  <h3 className="font-royal-display text-base font-bold text-[#162040]">
                    01. Member Portal
                  </h3>
                  <p className="mt-2 text-sm text-[#48587B]">
                    Review active loans, upcoming due dates, overdue alerts, return history, and fine balances anytime. Update your contact details directly.
                  </p>
                </div>
                <div className="rounded-xl border border-[#D2E0F2] bg-[#F5F8FE] p-5">
                  <h3 className="font-royal-display text-base font-bold text-[#162040]">
                    02. Librarian Desk
                  </h3>
                  <p className="mt-2 text-sm text-[#48587B]">
                    Catalogue editions, register members, issue and return books with live fine previews, and print period inventory reports.
                  </p>
                </div>
                <div className="rounded-xl border border-[#F2C2D4] bg-[#FDF2F6] p-5 sm:col-span-2">
                  <h3 className="font-royal-display text-base font-bold text-[#162040]">
                    03. Transparent Late Fine Calculation
                  </h3>
                  <p className="mt-2 text-sm text-[#48587B]">
                    Books returned on or before their due date incur zero fees. Late returns calculate whole days overdue multiplied by the daily rate, capped at the library maximum.
                  </p>
                </div>
              </div>

              <div
                id="policies"
                className="royal-frame rounded-xl bg-[#EEF5FD]/65 p-6 lg:col-span-5"
              >
                <h3 className="font-royal-display text-lg font-bold text-[#162040]">
                  Borrowing Policies
                </h3>
                <dl className="mt-4 divide-y divide-[#D2E0F2] text-sm">
                  <div className="flex items-center justify-between py-3">
                    <dt className="text-[#48587B]">Standard loan period</dt>
                    <dd className="font-mono-tabular font-semibold text-[#162040]">
                      {settings ? `${settings.loan_period_days} days` : '14 days'}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between py-3">
                    <dt className="text-[#48587B]">Maximum active loans</dt>
                    <dd className="font-mono-tabular font-semibold text-[#162040]">
                      {settings ? `${settings.max_active_loans} books` : '5 books'}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between py-3">
                    <dt className="text-[#48587B]">Late return rate</dt>
                    <dd className="font-mono-tabular font-semibold text-[#162040]">
                      {settings ? `${formatMoney(settings.daily_fine_cents)} / day` : '$0.50 / day'}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between py-3">
                    <dt className="text-[#48587B]">Maximum late fine cap</dt>
                    <dd className="font-mono-tabular font-semibold text-[#162040]">
                      {settings && settings.max_fine_cap_cents !== null
                        ? formatMoney(settings.max_fine_cap_cents)
                        : 'No cap'}
                    </dd>
                  </div>
                </dl>

                <button
                  type="button"
                  onClick={primaryAction}
                  className="mt-5 flex min-h-[42px] w-full items-center justify-center rounded-lg bg-[#1E3A8A] px-4 py-2 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#172E6E]"
                >
                  {user ? 'Open My Workspace' : 'Sign In to Library Portal'}
                </button>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Quiet Footer */}
      <footer id="hours" className="border-t border-[#DFC78F]/60 bg-[#F5F8FE] py-10">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-6 px-4 text-sm text-[#48587B] sm:px-8">
          <RoyalLibraryLogo size="sm" />

          <p className="text-xs">
            Open Monday–Saturday, 9:00 AM – 7:00 PM · Closed Sundays &amp; Public Holidays
          </p>

          <div className="flex items-center gap-5 text-xs font-medium">
            <a href="#catalogue" className="hover:text-[#162040]">
              Catalogue
            </a>
            <a href="#policies" className="hover:text-[#162040]">
              Policies
            </a>
            <button
              type="button"
              onClick={primaryAction}
              className="font-semibold text-[#1E3A8A] hover:underline"
            >
              {primaryLabel}
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
