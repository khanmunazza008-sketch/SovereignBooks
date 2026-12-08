import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { ApiError, apiRequest, formatDate, formatMoney, todayLocalISO } from '../lib/api';
import type { FineRecord, MemberRecord, UserRole } from '../types';
import {
  ConfirmModal,
  EmptyState,
  FormField,
  StatusTag,
  TableSkeleton,
  inputClass,
  type FlashMessage,
} from './UiPrimitives';

export function FinesPage({
  role,
  onFlash,
  registerPrimaryAction,
}: {
  role: UserRole;
  onFlash: (flash: FlashMessage) => void;
  registerPrimaryAction?: (node: React.ReactNode) => void;
}) {
  const isLibrarian = role === 'librarian';
  const [fines, setFines] = useState<FineRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'unpaid' | 'paid'>('all');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  // Add/Edit fine modal
  const [formOpen, setFormOpen] = useState(false);
  const [editingFine, setEditingFine] = useState<FineRecord | null>(null);
  const [members, setMembers] = useState<MemberRecord[]>([]);
  const [memberId, setMemberId] = useState('');
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [createdDate, setCreatedDate] = useState(todayLocalISO());
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const [payingId, setPayingId] = useState<number | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<FineRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadFines = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (query.trim()) params.set('q', query.trim());
      if (statusFilter !== 'all') params.set('status', statusFilter);
      if (fromDate) params.set('from', fromDate);
      if (toDate) params.set('to', toDate);

      const data = await apiRequest<{ fines: FineRecord[] }>(`/api/fines?${params.toString()}`);
      setFines(data.fines);
    } catch (err) {
      onFlash({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Failed to load fines.',
      });
    } finally {
      setLoading(false);
    }
  }, [query, statusFilter, fromDate, toDate, onFlash]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadFines();
    }, 150);
    return () => clearTimeout(timer);
  }, [loadFines]);

  const openAdd = useCallback(async () => {
    try {
      const mRes = await apiRequest<{ members: MemberRecord[] }>('/api/members');
      setMembers(mRes.members);
      setEditingFine(null);
      setMemberId('');
      setAmount('');
      setReason('');
      setCreatedDate(todayLocalISO());
      setFieldErrors({});
      setFormOpen(true);
    } catch (err) {
      onFlash({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Could not load members.',
      });
    }
  }, [onFlash]);

  useEffect(() => {
    if (!registerPrimaryAction) return;
    if (isLibrarian) {
      registerPrimaryAction(
        <button
          type="button"
          onClick={() => void openAdd()}
          className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-[#2B5FC7] px-4 py-2 text-sm font-medium text-white transition-colors duration-150 hover:bg-[#214FA8] whitespace-nowrap"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>Add Manual Fine</span>
        </button>,
      );
    } else {
      registerPrimaryAction(null);
    }
  }, [isLibrarian, openAdd, registerPrimaryAction]);

  const openEdit = (fine: FineRecord) => {
    setEditingFine(fine);
    setMemberId(String(fine.member_id || ''));
    setAmount((fine.amount_cents / 100).toFixed(2));
    setReason(fine.reason);
    setCreatedDate(fine.created_date);
    setFieldErrors({});
    setFormOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!editingFine && !memberId) errs.member_id = 'Select a member.';
    if (!/^\d+(\.\d{1,2})?$/.test(amount.trim()) || Number(amount) <= 0) {
      errs.amount = 'Enter a valid positive amount (e.g. 5.00).';
    }
    if (!reason.trim()) errs.reason = 'Provide a reason for this fine.';
    setFieldErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setSaving(true);
    try {
      if (editingFine) {
        const res = await apiRequest<{ message: string }>(`/api/fines/${editingFine.id}`, {
          method: 'PUT',
          body: JSON.stringify({ amount: amount.trim(), reason: reason.trim() }),
        });
        onFlash({ type: 'success', text: res.message });
      } else {
        const res = await apiRequest<{ message: string }>('/api/fines', {
          method: 'POST',
          body: JSON.stringify({
            member_id: Number(memberId),
            amount: amount.trim(),
            reason: reason.trim(),
            created_date: createdDate,
          }),
        });
        onFlash({ type: 'success', text: res.message });
      }
      setFormOpen(false);
      await loadFines();
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.fieldErrors) setFieldErrors(err.fieldErrors);
        onFlash({ type: 'error', text: err.message });
      }
    } finally {
      setSaving(false);
    }
  };

  const handleMarkPaid = async (fine: FineRecord) => {
    setPayingId(fine.id);
    try {
      const res = await apiRequest<{ message: string }>(`/api/fines/${fine.id}/pay`, {
        method: 'POST',
      });
      onFlash({ type: 'success', text: res.message });
      await loadFines();
    } catch (err) {
      onFlash({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Unable to mark fine as paid.',
      });
    } finally {
      setPayingId(null);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await apiRequest<{ message: string }>(`/api/fines/${deleteTarget.id}`, {
        method: 'DELETE',
      });
      onFlash({ type: 'success', text: res.message });
      setDeleteTarget(null);
      await loadFines();
    } catch (err) {
      onFlash({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Unable to delete fine.',
      });
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  const unpaidTotalCents = fines
    .filter((f) => f.status === 'unpaid')
    .reduce((acc, f) => acc + f.amount_cents, 0);

  return (
    <div className="space-y-5">
      {/* Unpaid summary bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#F3C4D5] bg-[#FDF2F6] px-5 py-4">
        <div>
          <p className="text-xs font-medium text-[#881B43]">
            {isLibrarian ? 'Outstanding Unpaid Fines (Filtered)' : 'Your Outstanding Unpaid Fines'}
          </p>
          <p className="mt-0.5 font-mono-tabular text-2xl font-bold text-[#1F2A44]">
            {formatMoney(unpaidTotalCents)}
          </p>
        </div>
        {!isLibrarian && unpaidTotalCents > 0 && (
          <p className="text-xs text-[#881B43]">
            Please pay outstanding fines at the circulation desk before borrowing new books.
          </p>
        )}
      </div>

      {/* Filters */}
      <div className="rounded-xl border border-[#D5E3F3] bg-white p-4">
        <div className="grid gap-3 md:grid-cols-12">
          <div className="md:col-span-4">
            <label htmlFor="fines-search" className="sr-only">
              Search fines
            </label>
            <div className="relative">
              <Search
                className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#4A5A7A]"
                aria-hidden="true"
              />
              <input
                id="fines-search"
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={isLibrarian ? 'Search member or reason...' : 'Search by reason...'}
                className={`${inputClass()} pl-10`}
              />
            </div>
          </div>

          <div className="md:col-span-4">
            <div
              role="group"
              aria-label="Filter fines by payment status"
              className="flex min-h-[42px] items-center rounded-lg border border-[#D5E3F3] bg-[#F7FAFE] p-1"
            >
              {(['all', 'unpaid', 'paid'] as const).map((val) => {
                const active = statusFilter === val;
                return (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setStatusFilter(val)}
                    className={`flex-1 rounded-md px-2.5 py-1.5 text-xs font-medium capitalize transition-colors duration-150 whitespace-nowrap ${
                      active
                        ? 'bg-white text-[#1F2A44] shadow-xs'
                        : 'text-[#4A5A7A] hover:text-[#1F2A44]'
                    }`}
                  >
                    {val}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="md:col-span-2">
            <input
              type="date"
              aria-label="Fine created from date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className={`${inputClass()} font-mono-tabular`}
            />
          </div>
          <div className="md:col-span-2">
            <input
              type="date"
              aria-label="Fine created to date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className={`${inputClass()} font-mono-tabular`}
            />
          </div>
        </div>
      </div>

      {loading ? (
        <TableSkeleton />
      ) : fines.length === 0 ? (
        <EmptyState
          title="No fines found"
          description={
            isLibrarian
              ? 'Late returns and manual fines will appear here.'
              : 'You have no fines matching these filters.'
          }
          actionLabel={isLibrarian ? 'Add Manual Fine' : undefined}
          onAction={isLibrarian ? () => void openAdd() : undefined}
        />
      ) : (
        <>
          <div className="hidden overflow-hidden rounded-xl border border-[#D5E3F3] bg-white md:block">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[#D5E3F3] bg-[#EEF5FD] text-xs font-semibold text-[#1F2A44]">
                  <tr>
                    {isLibrarian && <th className="px-4 py-3">Member</th>}
                    <th className="px-4 py-3">Reason</th>
                    <th className="px-4 py-3">Created</th>
                    <th className="px-4 py-3">Paid Date</th>
                    <th className="px-4 py-3 text-right">Amount</th>
                    <th className="px-4 py-3">Status</th>
                    {isLibrarian && <th className="px-4 py-3 text-right">Actions</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF5FD]">
                  {fines.map((fine) => (
                    <tr key={fine.id} className="transition-colors hover:bg-[#F7FAFE]">
                      {isLibrarian && (
                        <td className="px-4 py-3 font-medium text-[#1F2A44]">
                          {fine.member_name}
                        </td>
                      )}
                      <td className="px-4 py-3 text-[#1F2A44]">{fine.reason}</td>
                      <td className="px-4 py-3 font-mono-tabular text-xs text-[#4A5A7A]">
                        {formatDate(fine.created_date)}
                      </td>
                      <td className="px-4 py-3 font-mono-tabular text-xs text-[#4A5A7A]">
                        {formatDate(fine.paid_date)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono-tabular font-semibold text-[#1F2A44]">
                        {formatMoney(fine.amount_cents)}
                      </td>
                      <td className="px-4 py-3">
                        <StatusTag status={fine.status} />
                      </td>
                      {isLibrarian && (
                        <td className="px-4 py-3 text-right">
                          {fine.status === 'unpaid' ? (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={payingId === fine.id}
                                onClick={() => void handleMarkPaid(fine)}
                                className="inline-flex h-8 items-center gap-1 rounded-md bg-[#2B5FC7] px-2.5 text-xs font-medium text-white hover:bg-[#214FA8] disabled:opacity-50"
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>{payingId === fine.id ? 'Paying...' : 'Mark Paid'}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => openEdit(fine)}
                                aria-label={`Edit fine for ${fine.member_name}`}
                                className="inline-flex h-8 items-center gap-1 rounded-md border border-[#D5E3F3] bg-white px-2.5 text-xs font-medium text-[#2B5FC7] hover:bg-[#EEF5FD]"
                              >
                                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Edit</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(fine)}
                                aria-label={`Delete fine for ${fine.member_name}`}
                                className="inline-flex h-8 items-center gap-1 rounded-md border border-[#F3C4D5] bg-white px-2.5 text-xs font-medium text-[#881B43] hover:bg-[#FCE4EC]"
                              >
                                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Delete</span>
                              </button>
                            </div>
                          ) : (
                            <span className="text-xs text-[#4A5A7A]">Settled</span>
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
            {fines.map((fine) => (
              <article key={fine.id} className="rounded-xl border border-[#D5E3F3] bg-white p-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="text-base font-semibold text-[#1F2A44]">
                      {formatMoney(fine.amount_cents)}
                    </h3>
                    {isLibrarian && (
                      <p className="text-xs font-medium text-[#4A5A7A]">{fine.member_name}</p>
                    )}
                  </div>
                  <StatusTag status={fine.status} />
                </div>
                <p className="mt-2 text-sm text-[#1F2A44]">{fine.reason}</p>
                <p className="mt-1 font-mono-tabular text-xs text-[#4A5A7A]">
                  Created: {formatDate(fine.created_date)}
                  {fine.paid_date ? ` · Paid: ${formatDate(fine.paid_date)}` : ''}
                </p>
                {isLibrarian && fine.status === 'unpaid' && (
                  <div className="mt-4 flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={payingId === fine.id}
                      onClick={() => void handleMarkPaid(fine)}
                      className="min-h-[38px] flex-1 rounded-lg bg-[#2B5FC7] px-3 py-1.5 text-xs font-medium text-white"
                    >
                      Mark Paid
                    </button>
                    <button
                      type="button"
                      onClick={() => openEdit(fine)}
                      className="min-h-[38px] rounded-lg border border-[#D5E3F3] bg-white px-3 py-1.5 text-xs font-medium text-[#2B5FC7]"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(fine)}
                      className="min-h-[38px] rounded-lg border border-[#F3C4D5] bg-white px-3 py-1.5 text-xs font-medium text-[#881B43]"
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

      {/* Add / Edit Manual Fine Modal */}
      {formOpen && isLibrarian && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1F2A44]/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="fine-form-title"
        >
          <div className="w-full max-w-md rounded-xl border border-[#D5E3F3] bg-white p-6 shadow-lg">
            <div className="flex items-center justify-between border-b border-[#EEF5FD] pb-3">
              <h2 id="fine-form-title" className="text-lg font-bold text-[#1F2A44]">
                {editingFine ? 'Edit Unpaid Fine' : 'Add Manual Fine'}
              </h2>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                aria-label="Close modal"
                className="rounded-lg p-1.5 text-[#4A5A7A] hover:bg-[#EEF5FD]"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleSave} noValidate className="mt-4 space-y-4">
              {!editingFine && (
                <FormField id="fine-member" label="Member" error={fieldErrors.member_id} required>
                  <select
                    id="fine-member"
                    value={memberId}
                    onChange={(e) => setMemberId(e.target.value)}
                    className={inputClass(Boolean(fieldErrors.member_id))}
                  >
                    <option value="">Choose a member...</option>
                    {members.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.full_name} ({m.email})
                      </option>
                    ))}
                  </select>
                </FormField>
              )}

              <FormField id="fine-amount" label="Amount ($)" error={fieldErrors.amount} required>
                <input
                  id="fine-amount"
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="5.00"
                  className={`${inputClass(Boolean(fieldErrors.amount))} font-mono-tabular`}
                />
              </FormField>

              <FormField id="fine-reason" label="Reason" error={fieldErrors.reason} required>
                <input
                  id="fine-reason"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="e.g., Damaged cover or lost book replacement"
                  className={inputClass(Boolean(fieldErrors.reason))}
                />
              </FormField>

              {!editingFine && (
                <FormField id="fine-date" label="Created Date" error={fieldErrors.created_date}>
                  <input
                    id="fine-date"
                    type="date"
                    value={createdDate}
                    onChange={(e) => setCreatedDate(e.target.value)}
                    className={`${inputClass()} font-mono-tabular`}
                  />
                </FormField>
              )}

              <div className="flex justify-end gap-3 border-t border-[#EEF5FD] pt-4">
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  className="min-h-[40px] rounded-lg border border-[#D5E3F3] bg-white px-4 py-2 text-sm font-medium text-[#1F2A44]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="min-h-[40px] rounded-lg bg-[#2B5FC7] px-5 py-2 text-sm font-medium text-white hover:bg-[#214FA8] disabled:opacity-60"
                >
                  {saving ? 'Saving...' : editingFine ? 'Save Fine' : 'Add Fine'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete unpaid fine?"
        message={
          deleteTarget
            ? `Delete this unpaid fine of ${formatMoney(deleteTarget.amount_cents)} for ${deleteTarget.member_name}? Only unpaid fines created in error can be removed.`
            : ''
        }
        confirmLabel="Delete Fine"
        busy={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
      />
    </div>
  );
}
