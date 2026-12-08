import React, { useCallback, useEffect, useState } from 'react';
import { Printer } from 'lucide-react';
import {
  ApiError,
  addDaysLocalISO,
  apiRequest,
  formatDate,
  formatMoney,
  todayLocalISO,
} from '../lib/api';
import type { ReportData } from '../types';
import { FormField, TableSkeleton, inputClass, type FlashMessage } from './UiPrimitives';

export function ReportsPage({
  onFlash,
  registerPrimaryAction,
}: {
  onFlash: (flash: FlashMessage) => void;
  registerPrimaryAction?: (node: React.ReactNode) => void;
}) {
  const today = todayLocalISO();
  const [startDate, setStartDate] = useState(addDaysLocalISO(today, -30));
  const [endDate, setEndDate] = useState(today);
  const [report, setReport] = useState<ReportData | null>(null);
  const [loading, setLoading] = useState(true);

  const loadReport = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        start_date: startDate,
        end_date: endDate,
      });
      const data = await apiRequest<ReportData>(`/api/reports?${params.toString()}`);
      setReport(data);
    } catch (err) {
      onFlash({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Unable to generate report.',
      });
    } finally {
      setLoading(false);
    }
  }, [startDate, endDate, onFlash]);

  useEffect(() => {
    void loadReport();
  }, [loadReport]);

  useEffect(() => {
    if (!registerPrimaryAction) return;
    registerPrimaryAction(
      <button
        type="button"
        onClick={() => window.print()}
        className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-[#2B5FC7] px-4 py-2 text-sm font-medium text-white transition-colors duration-150 hover:bg-[#214FA8] whitespace-nowrap"
      >
        <Printer className="h-4 w-4" aria-hidden="true" />
        <span>Print Report</span>
      </button>,
    );
  }, [registerPrimaryAction]);

  return (
    <div className="space-y-6">
      {/* Filter Controls (Hidden on Print) */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void loadReport();
        }}
        className="no-print rounded-xl border border-[#D5E3F3] bg-white p-4"
      >
        <div className="grid items-end gap-4 sm:grid-cols-3">
          <FormField id="rep-start" label="Period Start Date">
            <input
              id="rep-start"
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className={`${inputClass()} font-mono-tabular`}
            />
          </FormField>
          <FormField id="rep-end" label="Period End Date">
            <input
              id="rep-end"
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className={`${inputClass()} font-mono-tabular`}
            />
          </FormField>
          <button
            type="submit"
            className="min-h-[42px] rounded-lg border border-[#D5E3F3] bg-[#EEF5FD] px-4 py-2 text-sm font-semibold text-[#1F2A44] hover:bg-[#DCEBFA]"
          >
            Refresh Report
          </button>
        </div>
      </form>

      {loading ? (
        <TableSkeleton rows={6} />
      ) : !report ? null : (
        <div className="space-y-6">
          {/* Report Header (Visible on screen and print) */}
          <section className="print-surface rounded-xl border border-[#D5E3F3] bg-white p-6">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#D5E3F3] pb-4">
              <div>
                <h2 className="text-xl font-bold text-[#1F2A44]">
                  {report.settings.library_name} — Circulation & Inventory Report
                </h2>
                <p className="mt-1 text-sm text-[#4A5A7A]">
                  Report Period:{' '}
                  <span className="font-mono-tabular font-medium text-[#1F2A44]">
                    {formatDate(report.period.start_date)} to {formatDate(report.period.end_date)}
                  </span>
                </p>
              </div>
              <div className="text-right text-xs text-[#4A5A7A]">
                <p>Generated Date</p>
                <p className="font-mono-tabular font-semibold text-[#1F2A44]">
                  {formatDate(report.period.generated_at)}
                </p>
              </div>
            </div>

            {/* Fines & Inventory High-Level Summary */}
            <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="print-surface rounded-lg border border-[#D5E3F3] bg-[#F7FAFE] p-3.5">
                <p className="text-xs text-[#4A5A7A]">Total Titles / Copies</p>
                <p className="mt-1 font-mono-tabular text-lg font-bold text-[#1F2A44]">
                  {report.inventory.total_titles} / {report.inventory.total_copies}
                </p>
              </div>
              <div className="print-surface rounded-lg border border-[#D5E3F3] bg-[#F7FAFE] p-3.5">
                <p className="text-xs text-[#4A5A7A]">Available / On Loan</p>
                <p className="mt-1 font-mono-tabular text-lg font-bold text-[#1F2A44]">
                  {report.inventory.available_copies} / {report.inventory.on_loan_copies}
                </p>
              </div>
              <div className="print-surface rounded-lg border border-[#D5E3F3] bg-[#EEF5FD] p-3.5">
                <p className="text-xs text-[#4A5A7A]">Fines Collected in Period</p>
                <p className="mt-1 font-mono-tabular text-lg font-bold text-[#1F2A44]">
                  {formatMoney(report.finesSummary.collected_in_period_cents)}
                </p>
              </div>
              <div className="print-surface rounded-lg border border-[#F3C4D5] bg-[#FDF2F6] p-3.5">
                <p className="text-xs text-[#881B43]">Total Outstanding Fines</p>
                <p className="mt-1 font-mono-tabular text-lg font-bold text-[#1F2A44]">
                  {formatMoney(report.finesSummary.total_outstanding_cents)}
                </p>
              </div>
            </div>
          </section>

          {/* Overdue Items */}
          <section className="print-surface print-avoid-break rounded-xl border border-[#D5E3F3] bg-white p-6">
            <h3 className="text-base font-bold text-[#1F2A44]">
              1. Overdue Items ({report.overdueItems.length})
            </h3>
            {report.overdueItems.length === 0 ? (
              <p className="mt-2 text-sm text-[#4A5A7A]">No overdue items.</p>
            ) : (
              <div className="mt-3 overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-[#D5E3F3] text-xs font-semibold text-[#4A5A7A]">
                    <tr>
                      <th className="py-2 pr-4">Book</th>
                      <th className="py-2 pr-4">Member</th>
                      <th className="py-2 pr-4">Issued</th>
                      <th className="py-2">Due Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EEF5FD]">
                    {report.overdueItems.map((item) => (
                      <tr key={item.id}>
                        <td className="py-2 pr-4 font-medium">{item.book_title}</td>
                        <td className="py-2 pr-4">{item.member_name}</td>
                        <td className="py-2 pr-4 font-mono-tabular text-xs">
                          {formatDate(item.issue_date)}
                        </td>
                        <td className="py-2 font-mono-tabular text-xs font-semibold text-[#881B43]">
                          {formatDate(item.due_date)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Loans Issued & Returned in Period */}
          <div className="grid gap-6 lg:grid-cols-2">
            <section className="print-surface print-avoid-break rounded-xl border border-[#D5E3F3] bg-white p-6">
              <h3 className="text-base font-bold text-[#1F2A44]">
                2. Loans Issued in Period ({report.issuedInPeriod.length})
              </h3>
              {report.issuedInPeriod.length === 0 ? (
                <p className="mt-2 text-sm text-[#4A5A7A]">No loans issued in this period.</p>
              ) : (
                <table className="mt-3 w-full text-left text-xs">
                  <thead className="border-b border-[#D5E3F3] font-semibold text-[#4A5A7A]">
                    <tr>
                      <th className="py-2 pr-3">Book</th>
                      <th className="py-2 pr-3">Member</th>
                      <th className="py-2">Issued</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EEF5FD]">
                    {report.issuedInPeriod.map((row) => (
                      <tr key={row.id}>
                        <td className="py-2 pr-3 font-medium">{row.book_title}</td>
                        <td className="py-2 pr-3">{row.member_name}</td>
                        <td className="py-2 font-mono-tabular">{formatDate(row.issue_date)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>

            <section className="print-surface print-avoid-break rounded-xl border border-[#D5E3F3] bg-white p-6">
              <h3 className="text-base font-bold text-[#1F2A44]">
                3. Returns in Period ({report.returnedInPeriod.length})
              </h3>
              {report.returnedInPeriod.length === 0 ? (
                <p className="mt-2 text-sm text-[#4A5A7A]">No books returned in this period.</p>
              ) : (
                <table className="mt-3 w-full text-left text-xs">
                  <thead className="border-b border-[#D5E3F3] font-semibold text-[#4A5A7A]">
                    <tr>
                      <th className="py-2 pr-3">Book</th>
                      <th className="py-2 pr-3">Member</th>
                      <th className="py-2 pr-3">Returned</th>
                      <th className="py-2 text-right">Fine</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EEF5FD]">
                    {report.returnedInPeriod.map((row) => (
                      <tr key={row.id}>
                        <td className="py-2 pr-3 font-medium">{row.book_title}</td>
                        <td className="py-2 pr-3">{row.member_name}</td>
                        <td className="py-2 pr-3 font-mono-tabular">{formatDate(row.return_date)}</td>
                        <td className="py-2 text-right font-mono-tabular font-semibold">
                          {formatMoney(row.fine_cents)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>
          </div>

          {/* Book Inventory Catalogue */}
          <section className="print-surface rounded-xl border border-[#D5E3F3] bg-white p-6">
            <h3 className="text-base font-bold text-[#1F2A44]">
              4. Book Inventory ({report.inventory.books.length} titles)
            </h3>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#D5E3F3] font-semibold text-[#4A5A7A]">
                  <tr>
                    <th className="py-2 pr-3">ISBN</th>
                    <th className="py-2 pr-3">Title</th>
                    <th className="py-2 pr-3">Author</th>
                    <th className="py-2 pr-3">Shelf</th>
                    <th className="py-2 text-right">Available / Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF5FD]">
                  {report.inventory.books.map((b) => (
                    <tr key={b.id}>
                      <td className="py-2 pr-3 font-mono-tabular">{b.isbn}</td>
                      <td className="py-2 pr-3 font-medium">{b.title}</td>
                      <td className="py-2 pr-3">{b.author}</td>
                      <td className="py-2 pr-3 font-mono-tabular">{b.shelf_location}</td>
                      <td className="py-2 text-right font-mono-tabular">
                        {b.available_copies} / {b.total_copies}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
