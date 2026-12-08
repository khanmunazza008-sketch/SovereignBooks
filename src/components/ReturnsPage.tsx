import React, { useCallback, useEffect, useState } from 'react';
import { Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { ApiError, apiRequest, formatDate, formatMoney, todayLocalISO } from '../lib/api';
import type { IssueRecord, ReturnRecord, UserRole } from '../types';
import { BookCoverImage } from './RoyalLogo';
import {
  ConfirmModal,
  EmptyState,
  FormField,
  StatusTag,
  TableSkeleton,
  inputClass,
  type FlashMessage,
} from './UiPrimitives';

interface FinePreview {
  due_date: string;
  return_date: string;
  days_late: number;
  daily_fine_cents: number;
  max_fine_cap_cents: number | null;
  fine_cents: number;
}

export function ReturnsPage({
  role,
  onFlash,
  registerPrimaryAction,
}: {
  role: UserRole;
  onFlash: (flash: FlashMessage) => void;
  registerPrimaryAction?: (node: React.ReactNode) => void;
}) {
  const isLibrarian = role === 'librarian';
  const [returnsList, setReturnsList] = useState<ReturnRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  // Record return modal
  const [recordOpen, setRecordOpen] = useState(false);
  const [activeIssues, setActiveIssues] = useState<IssueRecord[]>([]);
  const [selectedIssueId, setSelectedIssueId] = useState('');
  const [returnDate, setReturnDate] = useState(todayLocalISO());
  const [preview, setPreview] = useState<FinePreview | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  // Edit return modal
  const [editTarget, setEditTarget] = useState<ReturnRecord | null>(null);
  const [editReturnDate, setEditReturnDate] = useState('');
  const [editPreview, setEditPreview] = useState<FinePreview | null>(null);
  const [editErrors, setEditErrors] = useState<Record<string, string>>({});
  const [savingEdit, setSavingEdit] = useState(false);

  // Delete modal
  const [deleteTarget, setDeleteTarget] = useState<ReturnRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadReturns = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (query.trim()) params.set('q', query.trim());
      if (fromDate) params.set('from', fromDate);
      if (toDate) params.set('to', toDate);

      const data = await apiRequest<{ returns: ReturnRecord[] }>(
        `/api/returns?${params.toString()}`,
      );
      setReturnsList(data.returns);
    } catch (err) {
      onFlash({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Failed to load returns.',
      });
    } finally {
      setLoading(false);
    }
  }, [query, fromDate, toDate, onFlash]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadReturns();
    }, 150);
    return () => clearTimeout(timer);
  }, [loadReturns]);

  const openRecordModal = useCallback(async () => {
    try {
      const data = await apiRequest<{ issues: IssueRecord[] }>('/api/issues?status=active');
      setActiveIssues(data.issues);
      setSelectedIssueId('');
      setReturnDate(todayLocalISO());
      setPreview(null);
      setFormErrors({});
      setRecordOpen(true);
    } catch (err) {
      onFlash({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Could not load active loans.',
      });
    }
  }, [onFlash]);

  useEffect(() => {
    if (!registerPrimaryAction) return;
    if (isLibrarian) {
      registerPrimaryAction(
        <button
          type="button"
          onClick={() => void openRecordModal()}
          className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-[#1E3A8A] px-4 py-2 text-sm font-medium text-white transition-colors duration-150 hover:bg-[#172E6E] whitespace-nowrap"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>Record Return</span>
        </button>,
      );
    } else {
      registerPrimaryAction(null);
    }
  }, [isLibrarian, openRecordModal, registerPrimaryAction]);

  const selectedIssue = activeIssues.find((iss) => String(iss.id) === selectedIssueId);

  // Live fine preview before saving return
  useEffect(() => {
    if (!recordOpen || !selectedIssueId || !returnDate) {
      setPreview(null);
      return;
    }
    let cancelled = false;
    setPreviewLoading(true);
    apiRequest<FinePreview>(
      `/api/returns/preview?issue_id=${encodeURIComponent(selectedIssueId)}&return_date=${encodeURIComponent(returnDate)}`,
    )
      .then((res) => {
        if (!cancelled) setPreview(res);
      })
      .catch(() => {
        if (!cancelled) setPreview(null);
      })
      .finally(() => {
        if (!cancelled) setPreviewLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [recordOpen, selectedIssueId, returnDate]);

  // Live fine preview for editing return date
  useEffect(() => {
    if (!editTarget || !editReturnDate) {
      setEditPreview(null);
      return;
    }
    let cancelled = false;
    apiRequest<FinePreview>(
      `/api/returns/preview?issue_id=${editTarget.issue_id}&return_date=${encodeURIComponent(editReturnDate)}`,
    )
      .then((res) => {
        if (!cancelled) setEditPreview(res);
      })
      .catch(() => {
        if (!cancelled) setEditPreview(null);
      });
    return () => {
      cancelled = true;
    };
  }, [editTarget, editReturnDate]);

  const handleRecordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!selectedIssueId) errs.issue_id = 'Select an active loan to return.';
    if (!returnDate) errs.return_date = 'Enter a return date.';
    setFormErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setSaving(true);
    try {
      const res = await apiRequest<{ message: string }>('/api/returns', {
        method: 'POST',
        body: JSON.stringify({
          issue_id: Number(selectedIssueId),
          return_date: returnDate,
        }),
      });
      onFlash({ type: 'success', text: res.message });
      setRecordOpen(false);
      await loadReturns();
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.fieldErrors) setFormErrors(err.fieldErrors);
        onFlash({ type: 'error', text: err.message });
      }
    } finally {
      setSaving(false);
    }
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTarget) return;
    const errs: Record<string, string> = {};
    if (!editReturnDate) errs.return_date = 'Enter a valid return date.';
    setEditErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setSavingEdit(true);
    try {
      const res = await apiRequest<{ message: string }>(`/api/returns/${editTarget.id}`, {
        method: 'PUT',
        body: JSON.stringify({ return_date: editReturnDate }),
      });
      onFlash({ type: 'success', text: res.message });
      setEditTarget(null);
      await loadReturns();
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.fieldErrors) setEditErrors(err.fieldErrors);
        onFlash({ type: 'error', text: err.message });
      }
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await apiRequest<{ message: string }>(`/api/returns/${deleteTarget.id}`, {
        method: 'DELETE',
      });
      onFlash({ type: 'success', text: res.message });
      setDeleteTarget(null);
      await loadReturns();
    } catch (err) {
      onFlash({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Unable to delete return.',
      });
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="rounded-xl border border-[#D2E0F2] bg-white p-4">
        <div className="grid gap-3 md:grid-cols-12">
          <div className="md:col-span-6">
            <label htmlFor="returns-search" className="sr-only">
              Search returns by book or member
            </label>
            <div className="relative">
              <Search
                className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#48587B]"
                aria-hidden="true"
              />
              <input
                id="returns-search"
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={
                  isLibrarian ? 'Search by member or book title...' : 'Search by book title...'
                }
                className={`${inputClass()} pl-10`}
              />
            </div>
          </div>

          <div className="md:col-span-3">
            <label htmlFor="returns-from" className="sr-only">
              Return date from
            </label>
            <input
              id="returns-from"
              type="date"
              aria-label="Return date from"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className={`${inputClass()} font-mono-tabular`}
            />
          </div>
          <div className="md:col-span-3">
            <label htmlFor="returns-to" className="sr-only">
              Return date to
            </label>
            <input
              id="returns-to"
              type="date"
              aria-label="Return date to"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className={`${inputClass()} font-mono-tabular`}
            />
          </div>
        </div>
      </div>

      {loading ? (
        <TableSkeleton />
      ) : returnsList.length === 0 ? (
        <EmptyState
          title="No returns recorded"
          description={
            isLibrarian
              ? 'Record a book return to restore inventory and calculate any late fines.'
              : 'Your completed book returns will appear here.'
          }
          actionLabel={isLibrarian ? 'Record Return' : undefined}
          onAction={isLibrarian ? () => void openRecordModal() : undefined}
        />
      ) : (
        <>
          <div className="hidden overflow-hidden rounded-xl border border-[#D2E0F2] bg-white md:block">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[#D2E0F2] bg-[#EEF5FD] text-xs font-semibold text-[#162040]">
                  <tr>
                    <th className="px-4 py-3">Book Edition</th>
                    {isLibrarian && <th className="px-4 py-3">Member</th>}
                    <th className="px-4 py-3">Due Date</th>
                    <th className="px-4 py-3">Return Date</th>
                    <th className="px-4 py-3 text-right">Days Late</th>
                    <th className="px-4 py-3 text-right">Fine</th>
                    {isLibrarian && <th className="px-4 py-3 text-right">Actions</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF5FD]">
                  {returnsList.map((ret) => (
                    <tr key={ret.id} className="transition-colors hover:bg-[#F5F8FE]">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3.5">
                          <BookCoverImage
                            coverUrl={ret.book_cover_image}
                            title={ret.book_title}
                            category={ret.book_category || ''}
                            className="h-14 w-11 shrink-0"
                          />
                          <div>
                            <p className="font-semibold text-[#162040]">{ret.book_title}</p>
                            {ret.book_author && (
                              <p className="text-xs text-[#48587B]">{ret.book_author}</p>
                            )}
                            <p className="font-mono-tabular text-xs text-[#48587B]">
                              ISBN: {ret.book_isbn}
                            </p>
                          </div>
                        </div>
                      </td>
                      {isLibrarian && (
                        <td className="px-4 py-3 font-medium text-[#162040]">
                          {ret.member_name}
                        </td>
                      )}
                      <td className="px-4 py-3 font-mono-tabular text-xs text-[#48587B]">
                        {formatDate(ret.due_date)}
                      </td>
                      <td className="px-4 py-3 font-mono-tabular text-xs font-medium text-[#162040]">
                        {formatDate(ret.return_date)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono-tabular">
                        {ret.days_late > 0 ? (
                          <span className="font-semibold text-[#831843]">{ret.days_late}d</span>
                        ) : (
                          <span className="text-[#48587B]">0d</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right font-mono-tabular">
                        <div className="inline-flex items-center gap-2">
                          <span className="font-semibold text-[#162040]">
                            {formatMoney(ret.fine_cents)}
                          </span>
                          {ret.fine_status && <StatusTag status={ret.fine_status} />}
                        </div>
                      </td>
                      {isLibrarian && (
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setEditTarget(ret);
                                setEditReturnDate(ret.return_date);
                                setEditErrors({});
                              }}
                              className="inline-flex h-8 items-center gap-1 rounded-md border border-[#D2E0F2] bg-white px-2.5 text-xs font-medium text-[#1E3A8A] hover:bg-[#EEF5FD]"
                            >
                              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Edit</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(ret)}
                              className="inline-flex h-8 items-center gap-1 rounded-md border border-[#F2C2D4] bg-white px-2.5 text-xs font-medium text-[#831843] hover:bg-[#FCE4EC]"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Delete</span>
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="space-y-3 md:hidden">
            {returnsList.map((ret) => (
              <article key={ret.id} className="rounded-xl border border-[#D2E0F2] bg-white p-4">
                <div className="flex items-start gap-3.5">
                  <BookCoverImage
                    coverUrl={ret.book_cover_image}
                    title={ret.book_title}
                    category={ret.book_category || ''}
                    className="h-20 w-15 shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-base font-semibold text-[#162040]">{ret.book_title}</h3>
                      {ret.fine_status ? (
                        <StatusTag status={ret.fine_status} />
                      ) : (
                        <StatusTag status="returned" />
                      )}
                    </div>
                    {ret.book_author && (
                      <p className="mt-0.5 text-xs text-[#48587B]">{ret.book_author}</p>
                    )}
                    {isLibrarian && (
                      <p className="mt-0.5 text-xs text-[#48587B]">Member: {ret.member_name}</p>
                    )}
                    <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-[#48587B]">
                      <span className="font-mono-tabular">Due: {formatDate(ret.due_date)}</span>
                      <span className="font-mono-tabular">Returned: {formatDate(ret.return_date)}</span>
                      <span className="font-mono-tabular font-medium text-[#162040]">
                        Late: {ret.days_late}d · Fine: {formatMoney(ret.fine_cents)}
                      </span>
                    </div>
                  </div>
                </div>
                {isLibrarian && (
                  <div className="mt-4 flex gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setEditTarget(ret);
                        setEditReturnDate(ret.return_date);
                        setEditErrors({});
                      }}
                      className="min-h-[38px] flex-1 rounded-lg border border-[#D2E0F2] bg-white px-3 py-1.5 text-xs font-medium text-[#1E3A8A]"
                    >
                      Edit Date
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(ret)}
                      className="min-h-[38px] flex-1 rounded-lg border border-[#F2C2D4] bg-white px-3 py-1.5 text-xs font-medium text-[#831843]"
                    >
                      Delete
                    </button>
                  </div>
                )}
              </article>
            ))}
          </div>
        </>
      )}

      {/* Record Return Modal with Visual Book Picker & Live Fine Calculation Preview */}
      {recordOpen && isLibrarian && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[#162040]/45 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="record-return-title"
        >
          <div className="my-6 max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[#DFC78F] bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-[#EEF5FD] pb-3">
              <div>
                <h2 id="record-return-title" className="font-royal-display text-xl font-bold text-[#162040]">
                  Record Book Return
                </h2>
                <p className="text-xs text-[#48587B]">
                  Select an active loan edition to restore shelf availability and calculate any late fee.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRecordOpen(false)}
                aria-label="Close modal"
                className="rounded-lg p-1.5 text-[#48587B] hover:bg-[#EEF5FD]"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleRecordSubmit} noValidate className="mt-4 space-y-4">
              <FormField id="return-issue" label="Active Loan" error={formErrors.issue_id} required>
                <select
                  id="return-issue"
                  value={selectedIssueId}
                  onChange={(e) => setSelectedIssueId(e.target.value)}
                  className={inputClass(Boolean(formErrors.issue_id))}
                >
                  <option value="">Select an active loan...</option>
                  {activeIssues.map((iss) => (
                    <option key={iss.id} value={iss.id}>
                      {iss.book_title} — {iss.member_name} (Due {formatDate(iss.due_date)})
                    </option>
                  ))}
                </select>
              </FormField>

              {/* Visual Active Loans Cover Grid */}
              {activeIssues.length > 0 && (
                <div>
                  <p className="mb-2 text-xs font-semibold text-[#162040]">
                    Active Loans on Circulation (click a cover to select)
                  </p>
                  <div className="grid max-h-52 grid-cols-2 gap-2.5 overflow-y-auto rounded-xl border border-[#D2E0F2] bg-[#F5F8FE] p-2.5 sm:grid-cols-4">
                    {activeIssues.map((iss) => {
                      const isSelected = String(iss.id) === selectedIssueId;
                      const isOverdue = iss.status === 'overdue';
                      return (
                        <button
                          key={iss.id}
                          type="button"
                          onClick={() => setSelectedIssueId(String(iss.id))}
                          className={`flex flex-col items-start rounded-lg border p-2 text-left transition-colors ${
                            isSelected
                              ? 'border-[#1E3A8A] bg-white ring-2 ring-[#DFC78F]'
                              : isOverdue
                                ? 'border-[#F2C2D4] bg-[#FDF2F6]/75 hover:border-[#831843]'
                                : 'border-[#D2E0F2] bg-white hover:border-[#1E3A8A]/60 hover:bg-[#EEF5FD]/50'
                          }`}
                        >
                          <BookCoverImage
                            coverUrl={iss.book_cover_image}
                            title={iss.book_title}
                            category={iss.book_category || ''}
                            className="aspect-[4/3] w-full"
                          />
                          <p className="mt-1.5 line-clamp-2 text-xs font-semibold text-[#162040]">
                            {iss.book_title}
                          </p>
                          <p className="mt-0.5 truncate w-full text-[11px] text-[#48587B]">
                            {iss.member_name}
                          </p>
                          <p
                            className={`mt-auto pt-1 font-mono-tabular text-[11px] font-medium ${
                              isOverdue ? 'text-[#831843]' : 'text-[#48587B]'
                            }`}
                          >
                            Due {formatDate(iss.due_date)}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Selected Active Loan Book Preview Card */}
              {selectedIssue && (
                <div className="flex items-start gap-4 rounded-xl border border-[#DFC78F] bg-gradient-to-r from-[#EEF5FD] via-white to-[#FDF2F6] p-3.5">
                  <BookCoverImage
                    coverUrl={selectedIssue.book_cover_image}
                    title={selectedIssue.book_title}
                    category={selectedIssue.book_category || ''}
                    className="h-24 w-18 shrink-0 shadow-sm"
                  />
                  <div className="min-w-0 flex-1 text-xs">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <h3 className="font-royal-display text-base font-bold text-[#162040]">
                        {selectedIssue.book_title}
                      </h3>
                      <StatusTag status={selectedIssue.status} />
                    </div>
                    {selectedIssue.book_author && (
                      <p className="mt-0.5 font-medium text-[#48587B]">{selectedIssue.book_author}</p>
                    )}
                    <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[#48587B]">
                      <span>
                        Borrower: <strong className="text-[#162040]">{selectedIssue.member_name}</strong>
                      </span>
                      <span className="font-mono-tabular">ISBN: {selectedIssue.book_isbn}</span>
                      <span className="font-mono-tabular">
                        Issued: {formatDate(selectedIssue.issue_date)}
                      </span>
                    </div>
                  </div>
                </div>
              )}

              <FormField id="return-date" label="Return Date" error={formErrors.return_date} required>
                <input
                  id="return-date"
                  type="date"
                  value={returnDate}
                  onChange={(e) => setReturnDate(e.target.value)}
                  className={`${inputClass(Boolean(formErrors.return_date))} font-mono-tabular`}
                />
              </FormField>

              {/* Fine Preview Box */}
              {previewLoading && (
                <p className="text-xs text-[#48587B]">Calculating late fine...</p>
              )}
              {preview && (
                <div
                  className={`rounded-xl border p-4 text-sm ${
                    preview.fine_cents > 0
                      ? 'border-[#F2C2D4] bg-[#FDF2F6]'
                      : 'border-[#B8D4F5] bg-[#EEF5FD]'
                  }`}
                >
                  <p className="font-semibold text-[#162040]">Fine Calculation Preview</p>
                  <dl className="mt-2 grid grid-cols-2 gap-2 text-xs">
                    <div>
                      <dt className="text-[#48587B]">Due Date</dt>
                      <dd className="font-mono-tabular font-medium text-[#162040]">
                        {formatDate(preview.due_date)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[#48587B]">Days Late</dt>
                      <dd className="font-mono-tabular font-semibold text-[#162040]">
                        {preview.days_late} day{preview.days_late === 1 ? '' : 's'}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[#48587B]">Daily Rate</dt>
                      <dd className="font-mono-tabular text-[#162040]">
                        {formatMoney(preview.daily_fine_cents)} / day
                        {preview.max_fine_cap_cents !== null
                          ? ` (cap ${formatMoney(preview.max_fine_cap_cents)})`
                          : ''}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[#48587B]">Fine to Create</dt>
                      <dd
                        className={`font-mono-tabular text-base font-bold ${
                          preview.fine_cents > 0 ? 'text-[#831843]' : 'text-[#162040]'
                        }`}
                      >
                        {formatMoney(preview.fine_cents)}
                      </dd>
                    </div>
                  </dl>
                </div>
              )}

              <div className="flex justify-end gap-3 border-t border-[#EEF5FD] pt-4">
                <button
                  type="button"
                  onClick={() => setRecordOpen(false)}
                  className="min-h-[40px] rounded-lg border border-[#D2E0F2] bg-white px-4 py-2 text-sm font-medium text-[#162040] hover:bg-[#EEF5FD]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="min-h-[40px] rounded-lg bg-[#1E3A8A] px-5 py-2 text-sm font-medium text-white hover:bg-[#172E6E] disabled:opacity-60"
                >
                  {saving ? 'Saving...' : 'Save Return'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Return Date Modal */}
      {editTarget && isLibrarian && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#162040]/45 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-return-title"
        >
          <div className="w-full max-w-md rounded-2xl border border-[#DFC78F] bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-[#EEF5FD] pb-3">
              <h2 id="edit-return-title" className="font-royal-display text-lg font-bold text-[#162040]">
                Edit Return Date
              </h2>
              <button
                type="button"
                onClick={() => setEditTarget(null)}
                aria-label="Close modal"
                className="rounded-lg p-1.5 text-[#48587B] hover:bg-[#EEF5FD]"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
            <div className="mt-3 flex items-center gap-3 rounded-lg border border-[#D2E0F2] bg-[#F5F8FE] p-3">
              <BookCoverImage
                coverUrl={editTarget.book_cover_image}
                title={editTarget.book_title}
                category={editTarget.book_category || ''}
                className="h-14 w-11 shrink-0"
              />
              <div className="min-w-0 text-xs text-[#48587B]">
                <p className="truncate font-semibold text-[#162040]">{editTarget.book_title}</p>
                <p className="mt-0.5">
                  Member: <strong className="text-[#162040]">{editTarget.member_name}</strong> · Due:{' '}
                  <span className="font-mono-tabular">{formatDate(editTarget.due_date)}</span>
                </p>
              </div>
            </div>
            <form onSubmit={handleEditSubmit} noValidate className="mt-4 space-y-4">
              <FormField
                id="edit-ret-date"
                label="Corrected Return Date"
                error={editErrors.return_date}
                required
              >
                <input
                  id="edit-ret-date"
                  type="date"
                  value={editReturnDate}
                  onChange={(e) => setEditReturnDate(e.target.value)}
                  className={`${inputClass(Boolean(editErrors.return_date))} font-mono-tabular`}
                />
              </FormField>

              {editPreview && (
                <div className="rounded-lg border border-[#D2E0F2] bg-[#EEF5FD] p-3 text-xs text-[#162040]">
                  Recalculated: <strong className="font-mono-tabular">{editPreview.days_late}</strong>{' '}
                  day(s) late →{' '}
                  <strong className="font-mono-tabular">{formatMoney(editPreview.fine_cents)}</strong>
                </div>
              )}

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setEditTarget(null)}
                  className="min-h-[40px] rounded-lg border border-[#D2E0F2] bg-white px-4 py-2 text-sm font-medium text-[#162040] hover:bg-[#EEF5FD]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="min-h-[40px] rounded-lg bg-[#1E3A8A] px-5 py-2 text-sm font-medium text-white hover:bg-[#172E6E] disabled:opacity-60"
                >
                  {savingEdit ? 'Recalculating...' : 'Update Return'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete return record?"
        message={
          deleteTarget
            ? `Deleting this return for "${deleteTarget.book_title}" will reopen the loan, decrease available copies by 1, and remove any unpaid fine created from this return.`
            : ''
        }
        confirmLabel="Delete Return"
        busy={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
      />
    </div>
  );
}
