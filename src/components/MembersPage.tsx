import React, { useCallback, useEffect, useState } from 'react';
import { Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { ApiError, apiRequest, formatDate, formatMoney, todayLocalISO } from '../lib/api';
import type { MemberRecord } from '../types';
import {
  ConfirmModal,
  EmptyState,
  FormField,
  StatusTag,
  TableSkeleton,
  inputClass,
  type FlashMessage,
} from './UiPrimitives';

interface MemberFormState {
  full_name: string;
  email: string;
  username: string;
  password: string;
  phone: string;
  address: string;
  membership_start_date: string;
  status: 'active' | 'suspended';
}

export function MembersPage({
  onFlash,
  registerPrimaryAction,
}: {
  onFlash: (flash: FlashMessage) => void;
  registerPrimaryAction?: (node: React.ReactNode) => void;
}) {
  const [members, setMembers] = useState<MemberRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'suspended'>('all');

  const [formOpen, setFormOpen] = useState(false);
  const [editingMember, setEditingMember] = useState<MemberRecord | null>(null);
  const [form, setForm] = useState<MemberFormState>({
    full_name: '',
    email: '',
    username: '',
    password: '',
    phone: '',
    address: '',
    membership_start_date: todayLocalISO(),
    status: 'active',
  });
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<MemberRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadMembers = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (query.trim()) params.set('q', query.trim());
      if (statusFilter !== 'all') params.set('status', statusFilter);

      const data = await apiRequest<{ members: MemberRecord[] }>(
        `/api/members?${params.toString()}`,
      );
      setMembers(data.members);
    } catch (err) {
      onFlash({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Failed to load members.',
      });
    } finally {
      setLoading(false);
    }
  }, [query, statusFilter, onFlash]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadMembers();
    }, 150);
    return () => clearTimeout(timer);
  }, [loadMembers]);

  const openAdd = useCallback(() => {
    setEditingMember(null);
    setForm({
      full_name: '',
      email: '',
      username: '',
      password: '',
      phone: '',
      address: '',
      membership_start_date: todayLocalISO(),
      status: 'active',
    });
    setFieldErrors({});
    setFormOpen(true);
  }, []);

  useEffect(() => {
    if (!registerPrimaryAction) return;
    registerPrimaryAction(
      <button
        type="button"
        onClick={openAdd}
        className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-[#2B5FC7] px-4 py-2 text-sm font-medium text-white transition-colors duration-150 hover:bg-[#214FA8] whitespace-nowrap"
      >
        <Plus className="h-4 w-4" aria-hidden="true" />
        <span>Add Member</span>
      </button>,
    );
  }, [openAdd, registerPrimaryAction]);

  const openEdit = (m: MemberRecord) => {
    setEditingMember(m);
    setForm({
      full_name: m.full_name,
      email: m.email,
      username: m.username,
      password: '',
      phone: m.phone,
      address: m.address,
      membership_start_date: m.membership_start_date,
      status: m.status,
    });
    setFieldErrors({});
    setFormOpen(true);
  };

  const validateForm = (): boolean => {
    const errs: Record<string, string> = {};
    if (!form.full_name.trim()) errs.full_name = 'Full name is required.';
    if (!form.email.trim()) errs.email = 'Email address is required.';
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(form.email.trim())) {
      errs.email = 'Enter a valid email address.';
    }
    if (!editingMember) {
      if (!form.username.trim() || !/^[a-zA-Z0-9._-]{3,40}$/.test(form.username.trim())) {
        errs.username = 'Username must be 3–40 characters (letters, numbers, ., _, -).';
      }
      if (!form.password || form.password.length < 6) {
        errs.password = 'Initial password must be at least 6 characters.';
      }
    } else if (form.password && form.password.length < 6) {
      errs.password = 'New password must be at least 6 characters.';
    }
    if (!form.phone.trim()) errs.phone = 'Phone number is required.';
    if (!form.address.trim()) errs.address = 'Address is required.';
    if (!form.membership_start_date) errs.membership_start_date = 'Start date is required.';

    setFieldErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateForm()) return;

    setSaving(true);
    try {
      if (editingMember) {
        const res = await apiRequest<{ message: string }>(`/api/members/${editingMember.id}`, {
          method: 'PUT',
          body: JSON.stringify(form),
        });
        onFlash({ type: 'success', text: res.message });
      } else {
        const res = await apiRequest<{ message: string }>('/api/members', {
          method: 'POST',
          body: JSON.stringify(form),
        });
        onFlash({ type: 'success', text: res.message });
      }
      setFormOpen(false);
      await loadMembers();
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.fieldErrors) setFieldErrors(err.fieldErrors);
        onFlash({ type: 'error', text: err.message });
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await apiRequest<{ message: string }>(`/api/members/${deleteTarget.id}`, {
        method: 'DELETE',
      });
      onFlash({ type: 'success', text: res.message });
      setDeleteTarget(null);
      await loadMembers();
    } catch (err) {
      onFlash({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Unable to delete member.',
      });
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="rounded-xl border border-[#D5E3F3] bg-white p-4">
        <div className="grid gap-3 md:grid-cols-12">
          <div className="md:col-span-8">
            <label htmlFor="members-search" className="sr-only">
              Search members by name, email, or phone
            </label>
            <div className="relative">
              <Search
                className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#4A5A7A]"
                aria-hidden="true"
              />
              <input
                id="members-search"
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search by full name, email, or phone..."
                className={`${inputClass()} pl-10`}
              />
            </div>
          </div>
          <div className="md:col-span-4">
            <div
              role="group"
              aria-label="Filter by member status"
              className="flex min-h-[42px] items-center rounded-lg border border-[#D5E3F3] bg-[#F7FAFE] p-1"
            >
              {(['all', 'active', 'suspended'] as const).map((val) => {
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
        </div>
      </div>

      {loading ? (
        <TableSkeleton />
      ) : members.length === 0 ? (
        <EmptyState
          title="No members found"
          description="Add a library member to create their account and enable borrowing."
          actionLabel="Add Member"
          onAction={openAdd}
        />
      ) : (
        <>
          <div className="hidden overflow-hidden rounded-xl border border-[#D5E3F3] bg-white md:block">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[#D5E3F3] bg-[#EEF5FD] text-xs font-semibold text-[#1F2A44]">
                  <tr>
                    <th className="px-4 py-3">Member</th>
                    <th className="px-4 py-3">Contact</th>
                    <th className="px-4 py-3">Joined</th>
                    <th className="px-4 py-3 text-right">Active Loans</th>
                    <th className="px-4 py-3 text-right">Unpaid Fines</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF5FD]">
                  {members.map((m) => (
                    <tr key={m.id} className="transition-colors hover:bg-[#F7FAFE]">
                      <td className="px-4 py-3">
                        <p className="font-semibold text-[#1F2A44]">{m.full_name}</p>
                        <p className="font-mono-tabular text-xs text-[#4A5A7A]">@{m.username}</p>
                      </td>
                      <td className="px-4 py-3">
                        <p className="text-[#1F2A44]">{m.email}</p>
                        <p className="font-mono-tabular text-xs text-[#4A5A7A]">{m.phone}</p>
                      </td>
                      <td className="px-4 py-3 font-mono-tabular text-xs text-[#4A5A7A]">
                        {formatDate(m.membership_start_date)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono-tabular text-[#1F2A44]">
                        {m.active_loans_count ?? 0}
                      </td>
                      <td className="px-4 py-3 text-right font-mono-tabular font-medium text-[#1F2A44]">
                        {formatMoney(m.unpaid_fines_cents ?? 0)}
                      </td>
                      <td className="px-4 py-3">
                        <StatusTag status={m.status} />
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEdit(m)}
                            aria-label={`Edit ${m.full_name}`}
                            className="inline-flex h-8 items-center gap-1 rounded-md border border-[#D5E3F3] bg-white px-2.5 text-xs font-medium text-[#2B5FC7] hover:bg-[#EEF5FD]"
                          >
                            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Edit</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(m)}
                            aria-label={`Delete ${m.full_name}`}
                            className="inline-flex h-8 items-center gap-1 rounded-md border border-[#F3C4D5] bg-white px-2.5 text-xs font-medium text-[#881B43] hover:bg-[#FCE4EC]"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Delete</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="space-y-3 md:hidden">
            {members.map((m) => (
              <article key={m.id} className="rounded-xl border border-[#D5E3F3] bg-white p-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="text-base font-semibold text-[#1F2A44]">{m.full_name}</h3>
                    <p className="text-xs text-[#4A5A7A]">
                      @{m.username} · {m.email}
                    </p>
                  </div>
                  <StatusTag status={m.status} />
                </div>
                <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-[#4A5A7A]">
                  <span className="font-mono-tabular">{m.phone}</span>
                  <span className="font-mono-tabular">Loans: {m.active_loans_count ?? 0}</span>
                  <span className="font-mono-tabular font-medium text-[#1F2A44]">
                    Fines: {formatMoney(m.unpaid_fines_cents ?? 0)}
                  </span>
                </div>
                <div className="mt-4 flex gap-2">
                  <button
                    type="button"
                    onClick={() => openEdit(m)}
                    className="min-h-[38px] flex-1 rounded-lg border border-[#D5E3F3] bg-white px-3 py-1.5 text-xs font-medium text-[#2B5FC7]"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(m)}
                    className="min-h-[38px] flex-1 rounded-lg border border-[#F3C4D5] bg-white px-3 py-1.5 text-xs font-medium text-[#881B43]"
                  >
                    Delete
                  </button>
                </div>
              </article>
            ))}
          </div>
        </>
      )}

      {/* Add / Edit Member Modal */}
      {formOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[#1F2A44]/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="member-form-title"
        >
          <div className="my-8 w-full max-w-xl rounded-xl border border-[#D5E3F3] bg-white p-6 shadow-lg">
            <div className="flex items-center justify-between border-b border-[#EEF5FD] pb-3">
              <h2 id="member-form-title" className="text-lg font-bold text-[#1F2A44]">
                {editingMember ? 'Edit Member Account' : 'Add Member & Login Account'}
              </h2>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                aria-label="Close form"
                className="rounded-lg p-1.5 text-[#4A5A7A] hover:bg-[#EEF5FD]"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleSave} noValidate className="mt-4 space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <FormField id="mem-name" label="Full Name" error={fieldErrors.full_name} required>
                  <input
                    id="mem-name"
                    value={form.full_name}
                    onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                    className={inputClass(Boolean(fieldErrors.full_name))}
                  />
                </FormField>
                <FormField id="mem-email" label="Email Address" error={fieldErrors.email} required>
                  <input
                    id="mem-email"
                    type="email"
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    className={inputClass(Boolean(fieldErrors.email))}
                  />
                </FormField>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <FormField
                  id="mem-username"
                  label="Login Username"
                  error={fieldErrors.username}
                  required={!editingMember}
                >
                  <input
                    id="mem-username"
                    value={form.username}
                    disabled={Boolean(editingMember)}
                    onChange={(e) => setForm({ ...form, username: e.target.value })}
                    placeholder="e.g. jordan.lee"
                    className={`${inputClass(Boolean(fieldErrors.username))} font-mono-tabular`}
                  />
                </FormField>
                <FormField
                  id="mem-password"
                  label={editingMember ? 'Reset Password (optional)' : 'Initial Password'}
                  error={fieldErrors.password}
                  required={!editingMember}
                >
                  <input
                    id="mem-password"
                    type="password"
                    value={form.password}
                    onChange={(e) => setForm({ ...form, password: e.target.value })}
                    placeholder={editingMember ? 'Leave blank to keep current' : 'Minimum 6 characters'}
                    className={inputClass(Boolean(fieldErrors.password))}
                  />
                </FormField>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <FormField id="mem-phone" label="Phone Number" error={fieldErrors.phone} required>
                  <input
                    id="mem-phone"
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    placeholder="(555) 234-5678"
                    className={`${inputClass(Boolean(fieldErrors.phone))} font-mono-tabular`}
                  />
                </FormField>
                <FormField
                  id="mem-start"
                  label="Membership Start Date"
                  error={fieldErrors.membership_start_date}
                  required
                >
                  <input
                    id="mem-start"
                    type="date"
                    value={form.membership_start_date}
                    onChange={(e) => setForm({ ...form, membership_start_date: e.target.value })}
                    className={`${inputClass(Boolean(fieldErrors.membership_start_date))} font-mono-tabular`}
                  />
                </FormField>
              </div>

              <FormField id="mem-address" label="Street Address" error={fieldErrors.address} required>
                <input
                  id="mem-address"
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                  className={inputClass(Boolean(fieldErrors.address))}
                />
              </FormField>

              <FormField id="mem-status" label="Account Status" required>
                <select
                  id="mem-status"
                  value={form.status}
                  onChange={(e) =>
                    setForm({ ...form, status: e.target.value as 'active' | 'suspended' })
                  }
                  className={inputClass()}
                >
                  <option value="active">Active (can borrow books)</option>
                  <option value="suspended">Suspended (blocked from issuing)</option>
                </select>
              </FormField>

              <div className="flex flex-wrap justify-end gap-3 border-t border-[#EEF5FD] pt-4">
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  className="min-h-[40px] rounded-lg border border-[#D5E3F3] bg-white px-4 py-2 text-sm font-medium text-[#1F2A44] hover:bg-[#EEF5FD]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="min-h-[40px] rounded-lg bg-[#2B5FC7] px-5 py-2 text-sm font-medium text-white hover:bg-[#214FA8] disabled:opacity-60"
                >
                  {saving ? 'Saving...' : editingMember ? 'Save Changes' : 'Create Member'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete member account?"
        message={
          deleteTarget
            ? `Are you sure you want to remove ${deleteTarget.full_name} and their login account? Deletion is blocked if they have active loans or unpaid fines.`
            : ''
        }
        confirmLabel="Delete Member"
        busy={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
      />
    </div>
  );
}

export function MemberProfilePage({
  onFlash,
  onProfileUpdated,
}: {
  onFlash: (flash: FlashMessage) => void;
  onProfileUpdated: (member: MemberRecord) => void;
}) {
  const [member, setMember] = useState<MemberRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const data = await apiRequest<{ member: MemberRecord }>('/api/members/me');
        setMember(data.member);
        setPhone(data.member.phone);
        setAddress(data.member.address);
      } catch (err) {
        onFlash({
          type: 'error',
          text: err instanceof ApiError ? err.message : 'Unable to load your profile.',
        });
      } finally {
        setLoading(false);
      }
    })();
  }, [onFlash]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!phone.trim()) errs.phone = 'Phone number is required.';
    if (!address.trim()) errs.address = 'Address is required.';
    setFieldErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setSaving(true);
    try {
      const res = await apiRequest<{ member: MemberRecord; message: string }>('/api/members/me', {
        method: 'PUT',
        body: JSON.stringify({ phone: phone.trim(), address: address.trim() }),
      });
      setMember(res.member);
      onProfileUpdated(res.member);
      onFlash({ type: 'success', text: res.message });
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.fieldErrors) setFieldErrors(err.fieldErrors);
        onFlash({ type: 'error', text: err.message });
      }
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <TableSkeleton rows={4} />;
  if (!member) return null;

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div className="rounded-xl border border-[#D5E3F3] bg-white p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EEF5FD] pb-4">
          <div>
            <h2 className="text-lg font-bold text-[#1F2A44]">{member.full_name}</h2>
            <p className="text-sm text-[#4A5A7A]">
              @{member.username} · {member.email}
            </p>
          </div>
          <StatusTag status={member.status} />
        </div>

        <dl className="mt-4 grid gap-4 sm:grid-cols-2 text-sm">
          <div>
            <dt className="text-xs text-[#4A5A7A]">Membership Start Date</dt>
            <dd className="font-mono-tabular font-medium text-[#1F2A44]">
              {formatDate(member.membership_start_date)}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-[#4A5A7A]">Email Address (Library-Managed)</dt>
            <dd className="font-medium text-[#1F2A44]">{member.email}</dd>
          </div>
        </dl>
      </div>

      <form
        onSubmit={handleSave}
        noValidate
        className="rounded-xl border border-[#D5E3F3] bg-white p-6 space-y-4"
      >
        <h3 className="text-base font-semibold text-[#1F2A44]">Update Contact Details</h3>
        <p className="text-xs text-[#4A5A7A]">
          You can update your phone number and mailing address. Contact a librarian to update your name or account status.
        </p>

        <FormField id="profile-phone" label="Phone Number" error={fieldErrors.phone} required>
          <input
            id="profile-phone"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            className={`${inputClass(Boolean(fieldErrors.phone))} font-mono-tabular`}
          />
        </FormField>

        <FormField id="profile-address" label="Mailing Address" error={fieldErrors.address} required>
          <input
            id="profile-address"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            className={inputClass(Boolean(fieldErrors.address))}
          />
        </FormField>

        <div className="flex justify-end pt-2">
          <button
            type="submit"
            disabled={saving}
            className="min-h-[42px] rounded-lg bg-[#2B5FC7] px-5 py-2 text-sm font-medium text-white hover:bg-[#214FA8] disabled:opacity-60"
          >
            {saving ? 'Saving...' : 'Save Contact Details'}
          </button>
        </div>
      </form>
    </div>
  );
}
