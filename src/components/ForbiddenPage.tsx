import React from 'react';
import { ShieldAlert } from 'lucide-react';
import type { AppRoute } from './Layout';

export function ForbiddenPage({ onBack }: { onBack: (path: AppRoute) => void }) {
  return (
    <div className="mx-auto max-w-lg rounded-xl border border-[#F3C4D5] bg-white p-8 text-center">
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-[#FCE4EC] text-[#881B43]">
        <ShieldAlert className="h-6 w-6" aria-hidden="true" />
      </div>
      <h2 className="mt-4 text-xl font-bold text-[#1F2A44]">403 — Access Restricted</h2>
      <p className="mt-2 text-sm text-[#4A5A7A]">
        This section is available only to library staff. Your member account does not have permission to view or modify administrative records.
      </p>
      <button
        type="button"
        onClick={() => onBack('/dashboard')}
        className="mt-6 inline-flex min-h-[42px] items-center justify-center rounded-lg bg-[#2B5FC7] px-5 py-2 text-sm font-medium text-white hover:bg-[#214FA8]"
      >
        Return to My Dashboard
      </button>
    </div>
  );
}
