import React, { useEffect, useState } from 'react';
import { AlertTriangle, ArrowRight } from 'lucide-react';
import { ApiError, apiRequest, formatDate, formatMoney } from '../lib/api';
import type { LibrarianDashboardData, MemberDashboardData } from '../types';
import type { AppRoute } from './Layout';
import { StatusTag, TableSkeleton, type FlashMessage } from './UiPrimitives';

function MetricTile({
  label,
  value,
  subtext,
  tone = 'blue',
}: {
  label: string;
  value: string | number;
  subtext?: string;
  tone?: 'blue' | 'pink' | 'neutral';
}) {
  const surface =
    tone === 'pink'
      ? 'border-[#F3C4D5] bg-[#FDF2F6]'
      : tone === 'blue'
        ? 'border-[#D5E3F3] bg-[#EEF5FD]/70'
        : 'border-[#D5E3F3] bg-white';

  return (
    <div className={`rounded-xl border p-4 ${surface}`}>
      <p className="text-xs font-medium text-[#4A5A7A]">{label}</p>
      <p className="mt-1.5 font-mono-tabular text-2xl font-bold text-[#1F2A44]">{value}</p>
      {subtext && <p className="mt-1 text-xs text-[#4A5A7A]">{subtext}</p>}
    </div>
  );
}

export function DashboardPage({
  onNavigate,
  onFlash,
}: {
  onNavigate: (path: AppRoute) => void;
  onFlash: (flash: FlashMessage) => void;
}) {
  const [data, setData] = useState<LibrarianDashboardData | MemberDashboardData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      setLoading(true);
      try {
        const res = await apiRequest<LibrarianDashboardData | MemberDashboardData>('/api/dashboard');
        setData(res);
      } catch (err) {
        onFlash({
          type: 'error',
          text: err instanceof ApiError ? err.message : 'Unable to load dashboard totals.',
        });
      } finally {
        setLoading(false);
      }
    })();
  }, [onFlash]);

  if (loading) return <TableSkeleton rows={6} />;
  if (!data) return null;

  if (data.role === 'librarian') {
    const t = data.totals;
    return (
      <div className="space-y-6">
        {/* KPI Grid */}
        <section aria-label="Library overview totals" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <MetricTile label="Total Book Titles" value={t.total_books} subtext={`${t.total_copies} total copies`} tone="blue" />
          <MetricTile label="Available Copies" value={t.available_copies} subtext={`${t.copies_on_loan} copies on loan`} tone="neutral" />
          <MetricTile label="Active Members" value={t.active_members} subtext={`${t.active_loans} active loans`} tone="blue" />
          <MetricTile
            label="Overdue Loans"
            value={t.overdue_loans}
            subtext={t.overdue_loans > 0 ? 'Requires follow-up' : 'All loans on schedule'}
            tone={t.overdue_loans > 0 ? 'pink' : 'neutral'}
          />
          <MetricTile
            label="Copies on Loan"
            value={t.copies_on_loan}
            tone="neutral"
          />
          <MetricTile
            label="Active Loans"
            value={t.active_loans}
            tone="neutral"
          />
          <MetricTile
            label="Unpaid Fines Total"
            value={formatMoney(t.unpaid_fines_cents)}
            tone={t.unpaid_fines_cents > 0 ? 'pink' : 'neutral'}
          />
          <MetricTile
            label="Collected This Month"
            value={formatMoney(t.fines_collected_this_month_cents)}
            tone="blue"
          />
        </section>

        {/* Two-column lists: Overdue Loans + Recent Activity */}
        <div className="grid gap-6 lg:grid-cols-12">
          <section className="rounded-xl border border-[#D5E3F3] bg-white lg:col-span-7">
            <div className="flex items-center justify-between border-b border-[#EEF5FD] px-5 py-4">
              <h2 className="text-base font-semibold text-[#1F2A44]">Overdue Loans</h2>
              <button
                type="button"
                onClick={() => onNavigate('/issues')}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#2B5FC7] hover:underline whitespace-nowrap"
              >
                <span>View all loans</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
            {data.overdueList.length === 0 ? (
              <p className="px-5 py-8 text-center text-sm text-[#4A5A7A]">
                No overdue loans at the moment.
              </p>
            ) : (
              <div className="divide-y divide-[#EEF5FD]">
                {data.overdueList.map((item) => (
                  <div
                    key={item.id}
                    className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-[#1F2A44]">
                        {item.book_title}
                      </p>
                      <p className="text-xs text-[#4A5A7A]">
                        {item.member_name} · {item.member_email}
                      </p>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="font-mono-tabular text-xs font-medium text-[#881B43]">
                        Due {formatDate(item.due_date)}
                      </span>
                      <StatusTag status="overdue" />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="rounded-xl border border-[#D5E3F3] bg-white lg:col-span-5">
            <div className="flex items-center justify-between border-b border-[#EEF5FD] px-5 py-4">
              <h2 className="text-base font-semibold text-[#1F2A44]">Recent Activity</h2>
              <button
                type="button"
                onClick={() => onNavigate('/returns')}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#2B5FC7] hover:underline whitespace-nowrap"
              >
                <span>Returns</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
            {data.recentActivity.length === 0 ? (
              <p className="px-5 py-8 text-center text-sm text-[#4A5A7A]">No recent activity.</p>
            ) : (
              <div className="divide-y divide-[#EEF5FD]">
                {data.recentActivity.map((act, idx) => (
                  <div key={`${act.event_type}-${act.id}-${idx}`} className="px-5 py-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold capitalize text-[#2B5FC7]">
                        {act.event_type === 'issue' ? 'Book Issued' : 'Book Returned'}
                      </span>
                      <span className="font-mono-tabular text-xs text-[#4A5A7A]">
                        {formatDate(act.event_date)}
                      </span>
                    </div>
                    <p className="mt-0.5 truncate text-sm font-medium text-[#1F2A44]">
                      {act.book_title}
                    </p>
                    <p className="text-xs text-[#4A5A7A]">
                      {act.member_name} · {act.detail}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    );
  }

  // Member personal dashboard
  const mt = data.totals;
  return (
    <div className="space-y-6">
      {mt.overdue_loans > 0 && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl border border-[#F3C4D5] bg-[#FCE4EC] px-4 py-3.5 text-sm text-[#881B43]"
        >
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <div>
            <p className="font-semibold">
              {mt.overdue_loans} overdue book{mt.overdue_loans === 1 ? '' : 's'} on your account
            </p>
            <p className="mt-0.5 text-xs">
              Please return overdue items as soon as possible to limit daily late fees.
            </p>
          </div>
        </div>
      )}

      <section aria-label="Your library summary" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricTile label="Active Loans" value={mt.active_loans} tone="blue" />
        <MetricTile
          label="Next Due Date"
          value={mt.next_due_date ? formatDate(mt.next_due_date) : 'None'}
          tone="neutral"
        />
        <MetricTile
          label="Overdue Books"
          value={mt.overdue_loans}
          tone={mt.overdue_loans > 0 ? 'pink' : 'neutral'}
        />
        <MetricTile
          label="Unpaid Fines"
          value={formatMoney(mt.unpaid_fines_cents)}
          tone={mt.unpaid_fines_cents > 0 ? 'pink' : 'blue'}
        />
      </section>

      <section className="rounded-xl border border-[#D5E3F3] bg-white">
        <div className="flex items-center justify-between border-b border-[#EEF5FD] px-5 py-4">
          <h2 className="text-base font-semibold text-[#1F2A44]">Your Current Loans</h2>
          <button
            type="button"
            onClick={() => onNavigate('/books')}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#2B5FC7] hover:underline whitespace-nowrap"
          >
            <span>Browse catalogue</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
        {data.activeLoans.length === 0 ? (
          <p className="px-5 py-8 text-center text-sm text-[#4A5A7A]">
            You do not have any books checked out right now.
          </p>
        ) : (
          <div className="divide-y divide-[#EEF5FD]">
            {data.activeLoans.map((loan) => (
              <div
                key={loan.id}
                className={`flex flex-wrap items-center justify-between gap-3 px-5 py-4 ${
                  loan.status === 'overdue' ? 'bg-[#FDF2F6]/65' : ''
                }`}
              >
                <div>
                  <p className="font-semibold text-[#1F2A44]">{loan.book_title}</p>
                  <p className="font-mono-tabular text-xs text-[#4A5A7A]">
                    Issued {formatDate(loan.issue_date)} · Due {formatDate(loan.due_date)}
                  </p>
                </div>
                <StatusTag status={loan.status} />
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
