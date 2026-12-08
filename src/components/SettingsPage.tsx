import React, { useEffect, useState } from 'react';
import { ApiError, apiRequest } from '../lib/api';
import type { LibrarySettings } from '../types';
import { FormField, TableSkeleton, inputClass, type FlashMessage } from './UiPrimitives';

export function SettingsPage({ onFlash }: { onFlash: (flash: FlashMessage) => void }) {
  const [loading, setLoading] = useState(true);
  const [libraryName, setLibraryName] = useState('');
  const [loanPeriodDays, setLoanPeriodDays] = useState('14');
  const [maxActiveLoans, setMaxActiveLoans] = useState('5');
  const [dailyFine, setDailyFine] = useState('0.50');
  const [maxFineCap, setMaxFineCap] = useState('25.00');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const data = await apiRequest<{ settings: LibrarySettings }>('/api/settings');
        const s = data.settings;
        setLibraryName(s.library_name);
        setLoanPeriodDays(String(s.loan_period_days));
        setMaxActiveLoans(String(s.max_active_loans));
        setDailyFine((s.daily_fine_cents / 100).toFixed(2));
        setMaxFineCap(s.max_fine_cap_cents !== null ? (s.max_fine_cap_cents / 100).toFixed(2) : '');
      } catch (err) {
        onFlash({
          type: 'error',
          text: err instanceof ApiError ? err.message : 'Unable to load settings.',
        });
      } finally {
        setLoading(false);
      }
    })();
  }, [onFlash]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!libraryName.trim()) errs.library_name = 'Library name is required.';
    const lp = Number(loanPeriodDays);
    const ml = Number(maxActiveLoans);
    if (!Number.isInteger(lp) || lp < 1 || lp > 90) {
      errs.loan_period_days = 'Must be between 1 and 90 days.';
    }
    if (!Number.isInteger(ml) || ml < 1 || ml > 25) {
      errs.max_active_loans = 'Must be between 1 and 25 loans.';
    }
    if (!/^\d+(\.\d{1,2})?$/.test(dailyFine.trim())) {
      errs.daily_fine = 'Enter a valid dollar rate (e.g., 0.50).';
    }
    if (maxFineCap.trim() && !/^\d+(\.\d{1,2})?$/.test(maxFineCap.trim())) {
      errs.max_fine_cap = 'Enter a valid dollar cap or leave blank for no cap.';
    }
    setFieldErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setSaving(true);
    try {
      const res = await apiRequest<{ message: string }>('/api/settings', {
        method: 'PUT',
        body: JSON.stringify({
          library_name: libraryName.trim(),
          loan_period_days: lp,
          max_active_loans: ml,
          daily_fine: dailyFine.trim(),
          max_fine_cap: maxFineCap.trim() || null,
        }),
      });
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

  return (
    <form
      onSubmit={handleSave}
      noValidate
      className="mx-auto max-w-2xl space-y-5 rounded-xl border border-[#D5E3F3] bg-white p-6"
    >
      <div>
        <h2 className="text-lg font-bold text-[#1F2A44]">Circulation & Fine Policy</h2>
        <p className="mt-1 text-sm text-[#4A5A7A]">
          Adjust default loan periods, borrowing limits, and daily late fine calculations.
        </p>
      </div>

      <FormField id="set-lib-name" label="Library Name" error={fieldErrors.library_name} required>
        <input
          id="set-lib-name"
          value={libraryName}
          onChange={(e) => setLibraryName(e.target.value)}
          className={inputClass(Boolean(fieldErrors.library_name))}
        />
      </FormField>

      <div className="grid gap-4 sm:grid-cols-2">
        <FormField
          id="set-loan-days"
          label="Default Loan Period (Days)"
          error={fieldErrors.loan_period_days}
          required
        >
          <input
            id="set-loan-days"
            type="number"
            min={1}
            max={90}
            value={loanPeriodDays}
            onChange={(e) => setLoanPeriodDays(e.target.value)}
            className={`${inputClass(Boolean(fieldErrors.loan_period_days))} font-mono-tabular`}
          />
        </FormField>

        <FormField
          id="set-max-loans"
          label="Max Active Loans per Member"
          error={fieldErrors.max_active_loans}
          required
        >
          <input
            id="set-max-loans"
            type="number"
            min={1}
            max={25}
            value={maxActiveLoans}
            onChange={(e) => setMaxActiveLoans(e.target.value)}
            className={`${inputClass(Boolean(fieldErrors.max_active_loans))} font-mono-tabular`}
          />
        </FormField>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <FormField
          id="set-daily-fine"
          label="Daily Late Fine ($)"
          error={fieldErrors.daily_fine}
          required
        >
          <input
            id="set-daily-fine"
            type="number"
            step="0.01"
            min="0"
            value={dailyFine}
            onChange={(e) => setDailyFine(e.target.value)}
            className={`${inputClass(Boolean(fieldErrors.daily_fine))} font-mono-tabular`}
          />
        </FormField>

        <FormField
          id="set-max-cap"
          label="Maximum Fine Cap ($ optional)"
          hint="Leave blank for no maximum cap"
          error={fieldErrors.max_fine_cap}
        >
          <input
            id="set-max-cap"
            type="number"
            step="0.01"
            min="0"
            value={maxFineCap}
            onChange={(e) => setMaxFineCap(e.target.value)}
            placeholder="e.g. 25.00"
            className={`${inputClass(Boolean(fieldErrors.max_fine_cap))} font-mono-tabular`}
          />
        </FormField>
      </div>

      <div className="flex justify-end border-t border-[#EEF5FD] pt-4">
        <button
          type="submit"
          disabled={saving}
          className="min-h-[42px] rounded-lg bg-[#2B5FC7] px-5 py-2 text-sm font-medium text-white hover:bg-[#214FA8] disabled:opacity-60"
        >
          {saving ? 'Saving...' : 'Save Settings'}
        </button>
      </div>
    </form>
  );
}
