import React, { useState } from 'react';
import { AlertCircle, ArrowLeft, Eye, EyeOff, Lock, User } from 'lucide-react';
import { ApiError, apiRequest, setAuthMemoryTokens } from '../lib/api';
import type { AuthUser } from '../types';
import { RoyalLibraryLogo } from './RoyalLogo';
import { FormField, inputClass } from './UiPrimitives';

interface LoginResponse {
  token: string;
  csrfToken: string;
  user: AuthUser;
}

export function LoginPage({
  onLoginSuccess,
  onBackHome,
}: {
  onLoginSuccess: (user: AuthUser) => void;
  onBackHome?: () => void;
}) {
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submitLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!identifier.trim()) errs.identifier = 'Enter your email address or username.';
    if (!password) errs.password = 'Enter your password.';
    setFieldErrors(errs);
    setFormError(null);
    if (Object.keys(errs).length > 0) return;

    setBusy(true);
    try {
      const data = await apiRequest<LoginResponse>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ identifier: identifier.trim(), password }),
      });
      setAuthMemoryTokens(data.token, data.csrfToken);
      onLoginSuccess(data.user);
    } catch (err) {
      if (err instanceof ApiError) {
        setFormError(err.message);
        if (err.fieldErrors) setFieldErrors(err.fieldErrors);
      } else {
        setFormError('Unable to reach the server. Please try again.');
      }
    } finally {
      setBusy(false);
    }
  };

  const fillDemo = (demoIdentifier: string, demoPassword: string) => {
    setIdentifier(demoIdentifier);
    setPassword(demoPassword);
    setFieldErrors({});
    setFormError(null);
  };

  return (
    <div className="min-h-screen bg-[#F5F8FE] lg:grid lg:grid-cols-12">
      {/* Left Architectural Showcase */}
      <div className="relative hidden lg:col-span-7 lg:flex lg:flex-col lg:justify-between lg:border-r lg:border-[#DFC78F]/60 lg:bg-[#DCEBFA]/55 lg:p-10">
        <RoyalLibraryLogo size="md" subtitle="Royal Reading Room & Circulation" />

        <div className="royal-frame my-8 overflow-hidden rounded-2xl bg-[#EEF5FD] p-2">
          <div className="relative aspect-[4/3] w-full overflow-hidden rounded-xl bg-gradient-to-br from-[#DCEBFA] to-[#FCE4EC]">
            <img
              src="/src/assets/images/library_reading_atrium_1796718517841.jpg"
              alt="Sunlit SovereignBooks reading room with pale blue bookshelves and blush lounge seating"
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover"
            />
          </div>
        </div>

        <div className="max-w-xl">
          <h2 className="text-2xl font-bold text-[#162040]">
            Calm, organized circulation for readers and staff
          </h2>
          <p className="mt-2 text-sm text-[#48587B]">
            Search the catalogue, manage member loans and due dates, calculate late return fines automatically, and print period inventory reports.
          </p>
        </div>
      </div>

      {/* Right Sign-In Column */}
      <main className="flex min-h-screen flex-col justify-center px-4 py-10 sm:px-8 lg:col-span-5 lg:bg-white lg:px-12">
        <div className="mx-auto w-full max-w-md">
          <div className="mb-8 lg:hidden">
            <RoyalLibraryLogo size="md" />
          </div>

          {onBackHome && (
            <button
              type="button"
              onClick={onBackHome}
              className="mb-6 inline-flex items-center gap-1.5 text-sm font-medium text-[#2B5FC7] hover:underline"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>Back to Main Page</span>
            </button>
          )}

          <h1 className="text-2xl font-bold text-[#1F2A44]">Sign in to your account</h1>
          <p className="mt-1.5 text-sm text-[#4A5A7A]">
            Enter your librarian or member credentials to open your workspace.
          </p>

          {formError && (
            <div
              role="alert"
              className="mt-5 flex items-start gap-2.5 rounded-lg border border-[#F3C4D5] bg-[#FCE4EC] px-4 py-3 text-sm text-[#881B43]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <p className="font-medium">{formError}</p>
            </div>
          )}

          <form onSubmit={submitLogin} noValidate className="mt-6 space-y-4">
            <FormField
              id="login-identifier"
              label="Email or Username"
              error={fieldErrors.identifier}
              required
            >
              <div className="relative">
                <User
                  className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#4A5A7A]"
                  aria-hidden="true"
                />
                <input
                  id="login-identifier"
                  type="text"
                  autoComplete="username"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  aria-invalid={Boolean(fieldErrors.identifier)}
                  aria-describedby={fieldErrors.identifier ? 'login-identifier-error' : undefined}
                  placeholder="librarian@bayside.lib or clara"
                  className={`${inputClass(Boolean(fieldErrors.identifier))} pl-10`}
                />
              </div>
            </FormField>

            <FormField
              id="login-password"
              label="Password"
              error={fieldErrors.password}
              required
            >
              <div className="relative">
                <Lock
                  className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#4A5A7A]"
                  aria-hidden="true"
                />
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  aria-invalid={Boolean(fieldErrors.password)}
                  aria-describedby={fieldErrors.password ? 'login-password-error' : undefined}
                  placeholder="Enter your password"
                  className={`${inputClass(Boolean(fieldErrors.password))} pr-10 pl-10`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute top-1/2 right-2.5 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-md text-[#4A5A7A] hover:bg-[#EEF5FD]"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Eye className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            </FormField>

            <button
              type="submit"
              disabled={busy}
              className="mt-2 flex min-h-[44px] w-full items-center justify-center rounded-lg bg-[#2B5FC7] px-5 py-2.5 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#214FA8] disabled:opacity-60"
            >
              {busy ? 'Signing in...' : 'Sign In'}
            </button>
          </form>

          {/* Demo Accounts Quick-Fill */}
          <div className="mt-8 rounded-xl border border-[#D5E3F3] bg-[#F7FAFE] p-4">
            <h2 className="text-sm font-semibold text-[#1F2A44]">Demo Accounts</h2>
            <p className="mt-0.5 text-xs text-[#4A5A7A]">
              Select a seeded account below to fill credentials:
            </p>
            <div className="mt-3 space-y-2">
              <button
                type="button"
                onClick={() => fillDemo('librarian@bayside.lib', 'Librarian@2026')}
                className="flex w-full items-center justify-between rounded-lg border border-[#D5E3F3] bg-white px-3.5 py-2.5 text-left text-xs transition-colors duration-150 hover:border-[#5B8DEF] hover:bg-[#EEF5FD]"
              >
                <div>
                  <span className="font-semibold text-[#1F2A44]">Librarian Admin</span>
                  <span className="ml-2 font-mono-tabular text-[#4A5A7A]">librarian@bayside.lib</span>
                </div>
                <span className="font-medium text-[#2B5FC7]">Use</span>
              </button>

              <button
                type="button"
                onClick={() => fillDemo('clara.bennett@bayside.lib', 'Member@2026')}
                className="flex w-full items-center justify-between rounded-lg border border-[#F3C4D5] bg-white px-3.5 py-2.5 text-left text-xs transition-colors duration-150 hover:bg-[#FDF2F6]"
              >
                <div>
                  <span className="font-semibold text-[#1F2A44]">Member: Clara Bennett</span>
                  <span className="ml-2 font-mono-tabular text-[#4A5A7A]">clara</span>
                </div>
                <span className="font-medium text-[#881B43]">Use</span>
              </button>

              <button
                type="button"
                onClick={() => fillDemo('marcus.chen@bayside.lib', 'Member@2026')}
                className="flex w-full items-center justify-between rounded-lg border border-[#F3C4D5] bg-white px-3.5 py-2.5 text-left text-xs transition-colors duration-150 hover:bg-[#FDF2F6]"
              >
                <div>
                  <span className="font-semibold text-[#1F2A44]">Member: Marcus Chen</span>
                  <span className="ml-2 font-mono-tabular text-[#4A5A7A]">marcus (overdue & fine)</span>
                </div>
                <span className="font-medium text-[#881B43]">Use</span>
              </button>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
