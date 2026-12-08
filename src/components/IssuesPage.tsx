import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import {
  ApiError,
  addDaysLocalISO,
  apiRequest,
  formatDate,
  formatMoney,
  todayLocalISO,
} from '../lib/api';
import type { BookRecord, IssueRecord, LibrarySettings, MemberRecord, UserRole } from '../types';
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

export function IssuesPage({
  role,
  onFlash,
  registerPrimaryAction,
}: {
  role: UserRole;
  onFlash: (flash: FlashMessage) => void;
  registerPrimaryAction?: (node: React.ReactNode) => void;
}) {
  const isLibrarian = role === 'librarian';
  const [issues, setIssues] = useState<IssueRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'issued' | 'overdue' | 'returned'>('all');

  // Issue modal state
  const [issueModalOpen, setIssueModalOpen] = useState(false);
  const [members, setMembers] = useState<MemberRecord[]>([]);
  const [books, setBooks] = useState<BookRecord[]>([]);
  const [settings, setSettings] = useState<LibrarySettings | null>(null);
  const [selectedMemberId, setSelectedMemberId] = useState('');
  const [selectedBookId, setSelectedBookId] = useState('');
  const [issueDate, setIssueDate] = useState(todayLocalISO());
  const [dueDate, setDueDate] = useState('');
  const [issueNotes, setIssueNotes] = useState('');
  const [issueErrors, setIssueErrors] = useState<Record<string, string>>({});
  const [savingIssue, setSavingIssue] = useState(false);

  // Edit due date modal state
  const [editTarget, setEditTarget] = useState<IssueRecord | null>(null);
  const [editDueDate, setEditDueDate] = useState('');
  const [editReason, setEditReason] = useState('');
  const [editErrors, setEditErrors] = useState<Record<string, string>>({});
  const [savingEdit, setSavingEdit] = useState(false);

  // Delete modal
  const [deleteTarget, setDeleteTarget] = useState<IssueRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadIssues = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (query.trim()) params.set('q', query.trim());
      if (statusFilter !== 'all') params.set('status', statusFilter);

      const data = await apiRequest<{ issues: IssueRecord[] }>(`/api/issues?${params.toString()}`);
      setIssues(data.issues);
    } catch (err) {
      onFlash({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Failed to load loans.',
      });
    } finally {
      setLoading(false);
    }
  }, [query, statusFilter, onFlash]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadIssues();
    }, 150);
    return () => clearTimeout(timer);
  }, [loadIssues]);

  const openIssueModal = useCallback(async () => {
    try {
      const [mRes, bRes, sRes] = await Promise.all([
        apiRequest<{ members: MemberRecord[] }>('/api/members'),
        apiRequest<{ books: BookRecord[] }>('/api/books'),
        apiRequest<{ settings: LibrarySettings }>('/api/settings'),
      ]);
      setMembers(mRes.members);
      setBooks(bRes.books);
      setSettings(sRes.settings);
      const today = todayLocalISO();
      setIssueDate(today);
      setDueDate(addDaysLocalISO(today, sRes.settings.loan_period_days));
      setSelectedMemberId('');
      setSelectedBookId('');
      setIssueNotes('');
      setIssueErrors({});
      setIssueModalOpen(true);
    } catch (err) {
      onFlash({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Could not open issue form.',
      });
    }
  }, [onFlash]);

  useEffect(() => {
    if (!registerPrimaryAction) return;
    if (isLibrarian) {
      registerPrimaryAction(
        <button
          type="button"
          onClick={() => void openIssueModal()}
          className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-[#1E3A8A] px-4 py-2 text-sm font-medium text-white transition-colors duration-150 hover:bg-[#172E6E] whitespace-nowrap"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>Issue Book</span>
        </button>,
      );
    } else {
      registerPrimaryAction(null);
    }
  }, [isLibrarian, openIssueModal, registerPrimaryAction]);

  const selectedMember = members.find((m) => String(m.id) === selectedMemberId);
  const selectedBook = books.find((b) => String(b.id) === selectedBookId);

  const memberBlockReason = (() => {
    if (!selectedMember || !settings) return null;
    if (selectedMember.status === 'suspended') {
      return `${selectedMember.full_name}'s membership is suspended.`;
    }
    if ((selectedMember.unpaid_fines_cents ?? 0) > 0) {
      return `${selectedMember.full_name} has ${formatMoney(selectedMember.unpaid_fines_cents)} in unpaid fines.`;
    }
    if ((selectedMember.active_loans_count ?? 0) >= settings.max_active_loans) {
      return `${selectedMember.full_name} is at the maximum limit of ${settings.max_active_loans} active loans.`;
    }
    return null;
  })();

  const handleIssueSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!selectedMemberId) errs.member_id = 'Select a member.';
    if (!selectedBookId) errs.book_id = 'Select a book.';
    if (!issueDate) errs.issue_date = 'Issue date is required.';
    if (!dueDate) errs.due_date = 'Due date is required.';
    else if (dueDate < issueDate) errs.due_date = 'Due date cannot be earlier than issue date.';
    setIssueErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setSavingIssue(true);
    try {
      const res = await apiRequest<{ message: string }>('/api/issues', {
        method: 'POST',
        body: JSON.stringify({
          member_id: Number(selectedMemberId),
          book_id: Number(selectedBookId),
          issue_date: issueDate,
          due_date: dueDate,
          notes: issueNotes,
        }),
      });
      onFlash({ type: 'success', text: res.message });
      setIssueModalOpen(false);
      await loadIssues();
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.fieldErrors) setIssueErrors(err.fieldErrors);
        onFlash({ type: 'error', text: err.message });
      }
    } finally {
      setSavingIssue(false);
    }
  };

  const openEditModal = (issue: IssueRecord) => {
    setEditTarget(issue);
    setEditDueDate(issue.due_date);
    setEditReason(issue.notes || '');
    setEditErrors({});
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTarget) return;
    const errs: Record<string, string> = {};
    if (!editDueDate) errs.due_date = 'Due date is required.';
    else if (editDueDate < editTarget.issue_date) {
      errs.due_date = 'Due date cannot be before issue date.';
    }
    if (!editReason.trim()) errs.notes = 'Provide a reason for changing the due date.';
    setEditErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setSavingEdit(true);
    try {
      const res = await apiRequest<{ message: string }>(`/api/issues/${editTarget.id}`, {
        method: 'PUT',
        body: JSON.stringify({ due_date: editDueDate, notes: editReason.trim() }),
      });
      onFlash({ type: 'success', text: res.message });
      setEditTarget(null);
      await loadIssues();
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
      const res = await apiRequest<{ message: string }>(`/api/issues/${deleteTarget.id}`, {
        method: 'DELETE',
      });
      onFlash({ type: 'success', text: res.message });
      setDeleteTarget(null);
      await loadIssues();
    } catch (err) {
      onFlash({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Unable to delete loan.',
      });
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  const overdueLoansCount = issues.filter((i) => i.status === 'overdue').length;

  return (
    <div className="space-y-5">
      {!isLibrarian && overdueLoansCount > 0 && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl border border-[#F2C2D4] bg-[#FCE4EC] px-4 py-3.5 text-sm text-[#831843]"
        >
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <div>
            <p className="font-semibold">
              You have {overdueLoansCount} overdue loan{overdueLoansCount === 1 ? '' : 's'}
            </p>
            <p className="mt-0.5 text-xs">
              Please return overdue books promptly to prevent additional daily late fines.
            </p>
          </div>
        </div>
      )}

      {/* Search & Status Filters */}
      <div className="rounded-xl border border-[#D2E0F2] bg-white p-4">
        <div className="grid gap-3 md:grid-cols-12">
          <div className="md:col-span-6">
            <label htmlFor="issues-search" className="sr-only">
              Search loans by book or member
            </label>
            <div className="relative">
              <Search
                className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#48587B]"
                aria-hidden="true"
              />
              <input
                id="issues-search"
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={
                  isLibrarian
                    ? 'Search by member name, book title, or ISBN...'
                    : 'Search by book title or ISBN...'
                }
                className={`${inputClass()} pl-10`}
              />
            </div>
          </div>

          <div className="md:col-span-6">
            <div
              role="group"
              aria-label="Filter loans by status"
              className="flex min-h-[42px] flex-wrap items-center rounded-lg border border-[#D2E0F2] bg-[#F5F8FE] p-1"
            >
              {(['all', 'active', 'overdue', 'issued', 'returned'] as const).map((val) => {
                const active = statusFilter === val;
                return (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setStatusFilter(val)}
                    className={`flex-1 rounded-md px-2.5 py-1.5 text-xs font-medium capitalize transition-colors duration-150 whitespace-nowrap ${
                      active
                        ? 'bg-white text-[#162040] shadow-xs'
                        : 'text-[#48587B] hover:text-[#162040]'
                    }`}
                  >
                    {val}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {loading ? (
        <TableSkeleton />
      ) : issues.length === 0 ? (
        <EmptyState
          title="No loan records found"
          description={
            isLibrarian
              ? 'Issue a book to a member to track circulation and due dates.'
              : 'Your active and past book loans will appear here.'
          }
          actionLabel={isLibrarian ? 'Issue Book' : undefined}
          onAction={isLibrarian ? () => void openIssueModal() : undefined}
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
                    <th className="px-4 py-3">Issue Date</th>
                    <th className="px-4 py-3">Due Date</th>
                    <th className="px-4 py-3">Status</th>
                    {isLibrarian && <th className="px-4 py-3 text-right">Actions</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF5FD]">
                  {issues.map((item) => (
                    <tr
                      key={item.id}
                      className={`transition-colors ${
                        item.status === 'overdue'
                          ? 'bg-[#FDF2F6]/65 hover:bg-[#FDF2F6]'
                          : 'hover:bg-[#F5F8FE]'
                      }`}
                    >
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3.5">
                          <BookCoverImage
                            coverUrl={item.book_cover_image}
                            title={item.book_title}
                            category={item.book_category || ''}
                            className="h-14 w-11 shrink-0"
                          />
                          <div>
                            <p className="font-semibold text-[#162040]">{item.book_title}</p>
                            {item.book_author && (
                              <p className="text-xs text-[#48587B]">{item.book_author}</p>
                            )}
                            <p className="font-mono-tabular text-xs text-[#48587B]">
                              ISBN: {item.book_isbn}
                              {item.notes ? ` · Note: ${item.notes}` : ''}
                            </p>
                          </div>
                        </div>
                      </td>
                      {isLibrarian && (
                        <td className="px-4 py-3">
                          <p className="font-medium text-[#162040]">{item.member_name}</p>
                          <p className="text-xs text-[#48587B]">{item.member_email}</p>
                        </td>
                      )}
                      <td className="px-4 py-3 font-mono-tabular text-xs text-[#48587B]">
                        {formatDate(item.issue_date)}
                      </td>
                      <td className="px-4 py-3 font-mono-tabular text-xs font-medium text-[#162040]">
                        {formatDate(item.due_date)}
                      </td>
                      <td className="px-4 py-3">
                        <StatusTag status={item.status} />
                      </td>
                      {isLibrarian && (
                        <td className="px-4 py-3 text-right">
                          {item.status !== 'returned' ? (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => openEditModal(item)}
                                className="inline-flex h-8 items-center gap-1 rounded-md border border-[#D2E0F2] bg-white px-2.5 text-xs font-medium text-[#1E3A8A] hover:bg-[#EEF5FD]"
                              >
                                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Due Date</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(item)}
                                className="inline-flex h-8 items-center gap-1 rounded-md border border-[#F2C2D4] bg-white px-2.5 text-xs font-medium text-[#831843] hover:bg-[#FCE4EC]"
                              >
                                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Delete</span>
                              </button>
                            </div>
                          ) : (
                            <span className="text-xs text-[#48587B]">
                              Returned {formatDate(item.return_date)}
                            </span>
                          )}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="space-y-3 md:hidden">
            {issues.map((item) => (
              <article
                key={item.id}
                className={`rounded-xl border p-4 ${
                  item.status === 'overdue'
                    ? 'border-[#F2C2D4] bg-[#FDF2F6]'
                    : 'border-[#D2E0F2] bg-white'
                }`}
              >
                <div className="flex items-start gap-3.5">
                  <BookCoverImage
                    coverUrl={item.book_cover_image}
                    title={item.book_title}
                    category={item.book_category || ''}
                    className="h-20 w-15 shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-base font-semibold text-[#162040]">{item.book_title}</h3>
                      <StatusTag status={item.status} />
                    </div>
                    {item.book_author && (
                      <p className="mt-0.5 text-xs text-[#48587B]">{item.book_author}</p>
                    )}
                    {isLibrarian && (
                      <p className="mt-0.5 text-xs text-[#48587B]">Member: {item.member_name}</p>
                    )}
                    <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-[#48587B]">
                      <span className="font-mono-tabular">Issued: {formatDate(item.issue_date)}</span>
                      <span className="font-mono-tabular font-medium text-[#162040]">
                        Due: {formatDate(item.due_date)}
                      </span>
                    </div>
                    {item.notes && <p className="mt-1.5 text-xs text-[#48587B]">Note: {item.notes}</p>}
                  </div>
                </div>
                {isLibrarian && item.status !== 'returned' && (
                  <div className="mt-4 flex gap-2">
                    <button
                      type="button"
                      onClick={() => openEditModal(item)}
                      className="min-h-[38px] flex-1 rounded-lg border border-[#D2E0F2] bg-white px-3 py-1.5 text-xs font-medium text-[#1E3A8A]"
                    >
                      Edit Due Date
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(item)}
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

      {/* Issue Book Modal */}
      {issueModalOpen && isLibrarian && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[#162040]/45 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="issue-form-title"
        >
          <div className="my-6 max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[#DFC78F] bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-[#EEF5FD] pb-3">
              <div>
                <h2 id="issue-form-title" className="font-royal-display text-xl font-bold text-[#162040]">
                  Issue a Book
                </h2>
                <p className="text-xs text-[#48587B]">
                  Choose a patron and select a hardcover edition from the royal collection.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIssueModalOpen(false)}
                aria-label="Close issue modal"
                className="rounded-lg p-1.5 text-[#48587B] hover:bg-[#EEF5FD]"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleIssueSubmit} noValidate className="mt-4 space-y-4">
              <FormField id="issue-member" label="Select Member" error={issueErrors.member_id} required>
                <select
                  id="issue-member"
                  value={selectedMemberId}
                  onChange={(e) => setSelectedMemberId(e.target.value)}
                  className={inputClass(Boolean(issueErrors.member_id))}
                >
                  <option value="">Choose a member...</option>
                  {members.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.full_name} ({m.status} · {m.active_loans_count ?? 0} loans
                      {(m.unpaid_fines_cents ?? 0) > 0
                        ? ` · ${formatMoney(m.unpaid_fines_cents)} unpaid`
                        : ''}
                      )
                    </option>
                  ))}
                </select>
              </FormField>

              {memberBlockReason && (
                <div
                  role="alert"
                  className="rounded-lg border border-[#F2C2D4] bg-[#FCE4EC] px-3.5 py-2.5 text-xs font-medium text-[#831843]"
                >
                  Blocked from borrowing: {memberBlockReason}
                </div>
              )}

              <FormField id="issue-book" label="Select Book" error={issueErrors.book_id} required>
                <select
                  id="issue-book"
                  value={selectedBookId}
                  onChange={(e) => setSelectedBookId(e.target.value)}
                  className={inputClass(Boolean(issueErrors.book_id))}
                >
                  <option value="">Choose a book...</option>
                  {books.map((b) => (
                    <option key={b.id} value={b.id} disabled={b.available_copies < 1}>
                      {b.title} — {b.available_copies} of {b.total_copies} available ({b.isbn})
                    </option>
                  ))}
                </select>
              </FormField>

              {/* Visual Book Edition Picker */}
              <div>
                <p className="mb-2 text-xs font-semibold text-[#162040]">
                  Catalogue Editions (click a cover to select)
                </p>
                <div className="grid max-h-52 grid-cols-2 gap-2.5 overflow-y-auto rounded-xl border border-[#D2E0F2] bg-[#F5F8FE] p-2.5 sm:grid-cols-4">
                  {books.map((b) => {
                    const isSelected = String(b.id) === selectedBookId;
                    const unavailable = b.available_copies < 1;
                    return (
                      <button
                        key={b.id}
                        type="button"
                        disabled={unavailable}
                        onClick={() => setSelectedBookId(String(b.id))}
                        className={`flex flex-col items-start rounded-lg border p-2 text-left transition-colors ${
                          isSelected
                            ? 'border-[#1E3A8A] bg-white ring-2 ring-[#DFC78F]'
                            : unavailable
                              ? 'cursor-not-allowed border-[#E4EDF8] bg-white/60 opacity-55'
                              : 'border-[#D2E0F2] bg-white hover:border-[#1E3A8A]/60 hover:bg-[#EEF5FD]/50'
                        }`}
                      >
                        <BookCoverImage
                          coverUrl={b.cover_image}
                          title={b.title}
                          category={b.category}
                          className="aspect-[4/3] w-full"
                        />
                        <p className="mt-1.5 line-clamp-2 text-xs font-semibold text-[#162040]">
                          {b.title}
                        </p>
                        <p className="mt-auto pt-1 font-mono-tabular text-[11px] text-[#48587B]">
                          {b.available_copies}/{b.total_copies} avail.
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Selected Book Edition Preview Card */}
              {selectedBook && (
                <div className="flex items-start gap-4 rounded-xl border border-[#DFC78F] bg-gradient-to-r from-[#EEF5FD] via-white to-[#FDF2F6] p-3.5">
                  <BookCoverImage
                    coverUrl={selectedBook.cover_image}
                    title={selectedBook.title}
                    category={selectedBook.category}
                    className="h-24 w-18 shrink-0 shadow-sm"
                  />
                  <div className="min-w-0 flex-1 text-xs">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <h3 className="font-royal-display text-base font-bold text-[#162040]">
                        {selectedBook.title}
                      </h3>
                      <StatusTag
                        status={selectedBook.available_copies > 0 ? 'available' : 'unavailable'}
                      />
                    </div>
                    <p className="mt-0.5 font-medium text-[#48587B]">
                      {selectedBook.author} · {selectedBook.category}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[#48587B]">
                      <span className="font-mono-tabular">ISBN: {selectedBook.isbn}</span>
                      <span className="font-mono-tabular">Shelf: {selectedBook.shelf_location}</span>
                      <span className="font-mono-tabular font-semibold text-[#162040]">
                        {selectedBook.available_copies} of {selectedBook.total_copies} copies available
                      </span>
                    </div>
                  </div>
                </div>
              )}

              {selectedBook && selectedBook.available_copies < 1 && (
                <p className="text-xs font-medium text-[#831843]">
                  No copies of this book are currently available.
                </p>
              )}

              <div className="grid gap-4 sm:grid-cols-2">
                <FormField id="issue-date" label="Issue Date" error={issueErrors.issue_date} required>
                  <input
                    id="issue-date"
                    type="date"
                    value={issueDate}
                    onChange={(e) => {
                      const next = e.target.value;
                      setIssueDate(next);
                      if (next && settings) {
                        setDueDate(addDaysLocalISO(next, settings.loan_period_days));
                      }
                    }}
                    className={`${inputClass(Boolean(issueErrors.issue_date))} font-mono-tabular`}
                  />
                </FormField>

                <FormField
                  id="issue-due"
                  label="Due Date"
                  hint={settings ? `Default: ${settings.loan_period_days} days` : undefined}
                  error={issueErrors.due_date}
                  required
                >
                  <input
                    id="issue-due"
                    type="date"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className={`${inputClass(Boolean(issueErrors.due_date))} font-mono-tabular`}
                  />
                </FormField>
              </div>

              <FormField id="issue-notes" label="Notes (optional)">
                <input
                  id="issue-notes"
                  value={issueNotes}
                  onChange={(e) => setIssueNotes(e.target.value)}
                  placeholder="Optional circulation note"
                  className={inputClass()}
                />
              </FormField>

              <div className="flex flex-wrap justify-end gap-3 border-t border-[#EEF5FD] pt-4">
                <button
                  type="button"
                  onClick={() => setIssueModalOpen(false)}
                  className="min-h-[40px] rounded-lg border border-[#D2E0F2] bg-white px-4 py-2 text-sm font-medium text-[#162040] hover:bg-[#EEF5FD]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingIssue || Boolean(memberBlockReason)}
                  className="min-h-[40px] rounded-lg bg-[#1E3A8A] px-5 py-2 text-sm font-medium text-white hover:bg-[#172E6E] disabled:opacity-50"
                >
                  {savingIssue ? 'Issuing...' : 'Confirm Issue'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Due Date Modal */}
      {editTarget && isLibrarian && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#162040]/45 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-due-title"
        >
          <div className="w-full max-w-md rounded-2xl border border-[#DFC78F] bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-[#EEF5FD] pb-3">
              <h2 id="edit-due-title" className="font-royal-display text-lg font-bold text-[#162040]">
                Edit Due Date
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
                <p className="mt-0.5">Member: <strong className="text-[#162040]">{editTarget.member_name}</strong></p>
              </div>
            </div>
            <form onSubmit={handleEditSubmit} noValidate className="mt-4 space-y-4">
              <FormField id="edit-due-date" label="New Due Date" error={editErrors.due_date} required>
                <input
                  id="edit-due-date"
                  type="date"
                  value={editDueDate}
                  onChange={(e) => setEditDueDate(e.target.value)}
                  className={`${inputClass(Boolean(editErrors.due_date))} font-mono-tabular`}
                />
              </FormField>
              <FormField
                id="edit-due-reason"
                label="Reason for Change"
                error={editErrors.notes}
                required
              >
                <input
                  id="edit-due-reason"
                  value={editReason}
                  onChange={(e) => setEditReason(e.target.value)}
                  placeholder="e.g., Member requested 7-day extension"
                  className={inputClass(Boolean(editErrors.notes))}
                />
              </FormField>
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
                  {savingEdit ? 'Saving...' : 'Update Due Date'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete loan record?"
        message={
          deleteTarget
            ? `Remove this active loan of "${deleteTarget.book_title}" for ${deleteTarget.member_name}? This should only be used to correct a mistaken entry and will restore 1 available copy.`
            : ''
        }
        confirmLabel="Delete Loan"
        busy={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
      />
    </div>
  );
}
