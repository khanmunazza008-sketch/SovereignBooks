import React, { useEffect } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Ban,
  BookOpen,
  CheckCircle2,
  Clock,
  X,
} from 'lucide-react';

export type SemanticStatus =
  | 'available'
  | 'unavailable'
  | 'issued'
  | 'overdue'
  | 'returned'
  | 'active'
  | 'suspended'
  | 'unpaid'
  | 'paid';

const STATUS_CONFIG: Record<
  SemanticStatus,
  { label: string; bg: string; text: string; border: string; Icon: React.ComponentType<{ className?: string }> }
> = {
  available: {
    label: 'Available',
    bg: 'bg-[#DCEBFA]',
    text: 'text-[#1F2A44]',
    border: 'border-[#B8D4F5]',
    Icon: CheckCircle2,
  },
  unavailable: {
    label: 'Checked Out',
    bg: 'bg-[#FCE4EC]',
    text: 'text-[#881B43]',
    border: 'border-[#F3C4D5]',
    Icon: Ban,
  },
  issued: {
    label: 'Issued',
    bg: 'bg-[#DCEBFA]',
    text: 'text-[#1F2A44]',
    border: 'border-[#B8D4F5]',
    Icon: BookOpen,
  },
  overdue: {
    label: 'Overdue',
    bg: 'bg-[#FCE4EC]',
    text: 'text-[#881B43]',
    border: 'border-[#F3C4D5]',
    Icon: AlertTriangle,
  },
  returned: {
    label: 'Returned',
    bg: 'bg-[#EEF5FD]',
    text: 'text-[#4A5A7A]',
    border: 'border-[#D5E3F3]',
    Icon: CheckCircle2,
  },
  active: {
    label: 'Active',
    bg: 'bg-[#DCEBFA]',
    text: 'text-[#1F2A44]',
    border: 'border-[#B8D4F5]',
    Icon: CheckCircle2,
  },
  suspended: {
    label: 'Suspended',
    bg: 'bg-[#FCE4EC]',
    text: 'text-[#881B43]',
    border: 'border-[#F3C4D5]',
    Icon: Ban,
  },
  unpaid: {
    label: 'Unpaid',
    bg: 'bg-[#FCE4EC]',
    text: 'text-[#881B43]',
    border: 'border-[#F3C4D5]',
    Icon: Clock,
  },
  paid: {
    label: 'Paid',
    bg: 'bg-[#DCEBFA]',
    text: 'text-[#1F2A44]',
    border: 'border-[#B8D4F5]',
    Icon: CheckCircle2,
  },
};

export function StatusTag({ status }: { status: SemanticStatus }) {
  const cfg = STATUS_CONFIG[status];
  const Icon = cfg.Icon;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-medium whitespace-nowrap ${cfg.bg} ${cfg.text} ${cfg.border}`}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{cfg.label}</span>
    </span>
  );
}

export interface FlashMessage {
  type: 'success' | 'error';
  text: string;
}

export function FlashBanner({
  flash,
  onDismiss,
}: {
  flash: FlashMessage | null;
  onDismiss: () => void;
}) {
  if (!flash) return null;
  const isError = flash.type === 'error';
  return (
    <div
      role={isError ? 'alert' : 'status'}
      className={`no-print mb-5 flex items-start justify-between gap-3 rounded-lg border px-4 py-3 text-sm transition-opacity duration-150 ${
        isError
          ? 'border-[#F3C4D5] bg-[#FCE4EC] text-[#881B43]'
          : 'border-[#B8D4F5] bg-[#DCEBFA] text-[#1F2A44]'
      }`}
    >
      <div className="flex items-start gap-2.5">
        {isError ? (
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        ) : (
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        )}
        <p className="font-medium">{flash.text}</p>
      </div>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss notification"
        className="rounded p-1 hover:bg-black/5 focus-visible:outline-2"
      >
        <X className="h-4 w-4" aria-hidden="true" />
      </button>
    </div>
  );
}

export function ConfirmModal({
  open,
  title,
  message,
  confirmLabel = 'Delete',
  busy = false,
  onCancel,
  onConfirm,
}: {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  busy?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) onCancel();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, busy, onCancel]);

  if (!open) return null;

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-[#1F2A44]/40 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-modal-title"
    >
      <div className="w-full max-w-md rounded-xl border border-[#D5E3F3] bg-white p-6 shadow-lg">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#FCE4EC] text-[#881B43]">
            <AlertTriangle className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0 flex-1">
            <h3 id="confirm-modal-title" className="text-base font-semibold text-[#1F2A44]">
              {title}
            </h3>
            <p className="mt-1.5 text-sm text-[#4A5A7A]">{message}</p>
          </div>
        </div>
        <div className="mt-6 flex flex-wrap items-center justify-end gap-3">
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            className="min-h-[40px] rounded-lg border border-[#D5E3F3] bg-white px-4 py-2 text-sm font-medium text-[#1F2A44] transition-colors duration-150 hover:bg-[#EEF5FD] disabled:opacity-50 whitespace-nowrap"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onConfirm}
            className="min-h-[40px] rounded-lg bg-[#881B43] px-4 py-2 text-sm font-medium text-white transition-colors duration-150 hover:bg-[#6E1435] disabled:opacity-60 whitespace-nowrap"
          >
            {busy ? 'Processing...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

export function FormField({
  id,
  label,
  error,
  hint,
  required,
  children,
}: {
  id: string;
  label: string;
  error?: string;
  hint?: string;
  required?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium text-[#1F2A44]">
        {label}
        {required && (
          <span className="ml-0.5 text-[#881B43]" aria-hidden="true">
            *
          </span>
        )}
      </label>
      {children}
      {hint && !error && <p className="text-xs text-[#4A5A7A]">{hint}</p>}
      {error && (
        <p id={`${id}-error`} role="alert" className="text-xs font-medium text-[#881B43]">
          {error}
        </p>
      )}
    </div>
  );
}

export const inputClass = (hasError?: boolean) =>
  `w-full min-h-[42px] rounded-lg border bg-white px-3.5 py-2 text-sm text-[#1F2A44] placeholder-[#7C8BA8] transition-colors duration-150 focus:outline-none focus:ring-2 ${
    hasError
      ? 'border-[#D95B86] focus:border-[#881B43] focus:ring-[#FCE4EC]'
      : 'border-[#D5E3F3] focus:border-[#2B5FC7] focus:ring-[#DCEBFA]'
  } disabled:bg-[#F7FAFE] disabled:text-[#4A5A7A]`;

export function EmptyState({
  title,
  description,
  actionLabel,
  onAction,
}: {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div className="rounded-xl border border-[#D5E3F3] bg-white px-6 py-12 text-center">
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-[#EEF5FD] text-[#2B5FC7]">
        <BookOpen className="h-6 w-6" aria-hidden="true" />
      </div>
      <h3 className="mt-4 text-base font-semibold text-[#1F2A44]">{title}</h3>
      <p className="mx-auto mt-1.5 max-w-md text-sm text-[#4A5A7A]">{description}</p>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="mt-5 inline-flex min-h-[42px] items-center justify-center rounded-lg bg-[#2B5FC7] px-5 py-2 text-sm font-medium text-white transition-colors duration-150 hover:bg-[#214FA8] whitespace-nowrap"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}

export function TableSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div className="overflow-hidden rounded-xl border border-[#D5E3F3] bg-white">
      <div className="border-b border-[#D5E3F3] bg-[#EEF5FD] px-4 py-3">
        <div className="h-4 w-48 animate-pulse rounded bg-[#D5E3F3]" />
      </div>
      <div className="divide-y divide-[#EEF5FD]">
        {Array.from({ length: rows }).map((_, i) => (
          <div key={i} className="flex items-center justify-between gap-4 px-4 py-3.5">
            <div className="h-4 w-1/3 animate-pulse rounded bg-[#EEF5FD]" />
            <div className="h-4 w-1/4 animate-pulse rounded bg-[#EEF5FD]" />
            <div className="h-4 w-20 animate-pulse rounded bg-[#FCE4EC]/70" />
          </div>
        ))}
      </div>
    </div>
  );
}
