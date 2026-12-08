import React, { useState } from 'react';
import {
  ArrowLeftRight,
  BookMarked,
  BookOpen,
  DollarSign,
  FileText,
  LayoutDashboard,
  LogOut,
  Menu,
  RotateCcw,
  Settings,
  UserCircle2,
  Users,
  X,
} from 'lucide-react';
import type { AuthUser } from '../types';
import { RoyalLibraryLogo } from './RoyalLogo';
import { FlashBanner, type FlashMessage } from './UiPrimitives';

export type AppRoute =
  | '/dashboard'
  | '/books'
  | '/members'
  | '/issues'
  | '/returns'
  | '/fines'
  | '/reports'
  | '/settings'
  | '/profile';

interface NavItem {
  path: AppRoute;
  label: string;
  Icon: React.ComponentType<{ className?: string }>;
}

const LIBRARIAN_NAV: NavItem[] = [
  { path: '/dashboard', label: 'Dashboard', Icon: LayoutDashboard },
  { path: '/books', label: 'Books', Icon: BookOpen },
  { path: '/members', label: 'Members', Icon: Users },
  { path: '/issues', label: 'Issue Books', Icon: ArrowLeftRight },
  { path: '/returns', label: 'Returns', Icon: RotateCcw },
  { path: '/fines', label: 'Fines', Icon: DollarSign },
  { path: '/reports', label: 'Reports', Icon: FileText },
  { path: '/settings', label: 'Settings', Icon: Settings },
];

const MEMBER_NAV: NavItem[] = [
  { path: '/dashboard', label: 'My Dashboard', Icon: LayoutDashboard },
  { path: '/books', label: 'Catalogue', Icon: BookOpen },
  { path: '/issues', label: 'My Loans', Icon: BookMarked },
  { path: '/returns', label: 'Return History', Icon: RotateCcw },
  { path: '/fines', label: 'My Fines', Icon: DollarSign },
  { path: '/profile', label: 'My Profile', Icon: UserCircle2 },
];

export function Layout({
  user,
  currentPath,
  pageTitle,
  pageSubtitle,
  primaryAction,
  flash,
  onDismissFlash,
  onNavigate,
  onLogout,
  children,
}: {
  user: AuthUser;
  currentPath: string;
  pageTitle: string;
  pageSubtitle?: string;
  primaryAction?: React.ReactNode;
  flash: FlashMessage | null;
  onDismissFlash: () => void;
  onNavigate: (path: AppRoute) => void;
  onLogout: () => void;
  children: React.ReactNode;
}) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const navItems = user.role === 'librarian' ? LIBRARIAN_NAV : MEMBER_NAV;
  const displayName = user.member?.full_name || user.username;

  const handleNavClick = (path: AppRoute) => {
    setMobileMenuOpen(false);
    onNavigate(path);
  };

  return (
    <div className="min-h-screen bg-[#F5F8FE] text-[#162040] lg:flex">
      {/* Mobile Top Bar (strictly compact, <= 15% mobile viewport) */}
      <header className="no-print sticky top-0 z-30 flex h-14 items-center justify-between border-b border-[#DFC78F]/70 bg-white px-4 lg:hidden">
        <button
          type="button"
          onClick={() => handleNavClick('/dashboard')}
          className="flex items-center text-left focus-visible:outline-2"
        >
          <RoyalLibraryLogo size="sm" />
        </button>

        <button
          type="button"
          onClick={() => setMobileMenuOpen(true)}
          aria-label="Open navigation menu"
          aria-expanded={mobileMenuOpen}
          className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#D2E0F2] bg-[#EEF5FD] text-[#162040]"
        >
          <Menu className="h-5 w-5" aria-hidden="true" />
        </button>
      </header>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="no-print fixed inset-0 z-50 flex lg:hidden" role="dialog" aria-modal="true" aria-label="Navigation menu">
          <div
            className="fixed inset-0 bg-[#162040]/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 flex w-72 max-w-[85vw] flex-col border-r border-[#D2E0F2] bg-white">
            <div className="flex h-14 items-center justify-between border-b border-[#DFC78F]/60 px-4">
              <RoyalLibraryLogo size="sm" />
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation menu"
                className="flex h-9 w-9 items-center justify-center rounded-lg text-[#48587B] hover:bg-[#EEF5FD]"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
            <nav aria-label="Main navigation" className="flex-1 space-y-1 overflow-y-auto p-3">
              {navItems.map(({ path, label, Icon }) => {
                const active = currentPath === path;
                return (
                  <button
                    key={path}
                    type="button"
                    onClick={() => handleNavClick(path)}
                    aria-current={active ? 'page' : undefined}
                    className={`flex w-full min-h-[44px] items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors duration-150 whitespace-nowrap ${
                      active
                        ? 'bg-[#DCEBFA] text-[#162040]'
                        : 'text-[#48587B] hover:bg-[#EEF5FD] hover:text-[#162040]'
                    }`}
                  >
                    <Icon
                      className={`h-4 w-4 shrink-0 ${active ? 'text-[#1E3A8A]' : 'text-[#48587B]'}`}
                      aria-hidden="true"
                    />
                    <span>{label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="border-t border-[#D2E0F2] bg-[#FDF2F6] p-4">
              <p className="truncate text-sm font-semibold text-[#162040]">{displayName}</p>
              <p className="text-xs capitalize text-[#831843]">{user.role} account</p>
              <button
                type="button"
                onClick={onLogout}
                className="mt-3 flex w-full min-h-[40px] items-center justify-center gap-2 rounded-lg border border-[#F2C2D4] bg-white px-3 py-2 text-sm font-medium text-[#831843] hover:bg-[#FCE4EC]"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                <span>Sign Out</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Desktop Sidebar */}
      <aside className="no-print hidden lg:flex lg:w-64 lg:shrink-0 lg:flex-col lg:border-r lg:border-[#DFC78F]/60 lg:bg-white">
        <div className="flex h-16 items-center border-b border-[#DFC78F]/60 px-4">
          <button
            type="button"
            onClick={() => handleNavClick('/dashboard')}
            className="text-left focus-visible:outline-2"
          >
            <RoyalLibraryLogo size="sm" />
          </button>
        </div>

        <nav aria-label="Main navigation" className="flex-1 space-y-1 p-3">
          {navItems.map(({ path, label, Icon }) => {
            const active = currentPath === path;
            return (
              <button
                key={path}
                type="button"
                onClick={() => handleNavClick(path)}
                aria-current={active ? 'page' : undefined}
                className={`flex w-full min-h-[40px] items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors duration-150 whitespace-nowrap ${
                  active
                    ? 'bg-[#DCEBFA] text-[#1F2A44]'
                    : 'text-[#4A5A7A] hover:bg-[#EEF5FD] hover:text-[#1F2A44]'
                }`}
              >
                <Icon
                  className={`h-4 w-4 shrink-0 ${active ? 'text-[#2B5FC7]' : 'text-[#4A5A7A]'}`}
                  aria-hidden="true"
                />
                <span>{label}</span>
              </button>
            );
          })}
        </nav>

        <div className="m-3 rounded-xl border border-[#F3C4D5] bg-[#FDF2F6] p-4">
          <p className="truncate text-sm font-semibold text-[#1F2A44]">{displayName}</p>
          <p className="mt-0.5 text-xs text-[#881B43]">
            {user.role === 'librarian' ? 'Librarian Administrator' : 'Library Member'}
          </p>
          <button
            type="button"
            onClick={onLogout}
            className="mt-3 flex w-full min-h-[38px] items-center justify-center gap-2 rounded-lg border border-[#F3C4D5] bg-white px-3 py-1.5 text-xs font-semibold text-[#881B43] transition-colors duration-150 hover:bg-[#FCE4EC] whitespace-nowrap"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Main Content Viewport */}
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="no-print border-b border-[#D5E3F3] bg-white px-4 py-4 sm:px-8">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4">
            <div className="min-w-0">
              <h1>{pageTitle}</h1>
              {pageSubtitle && (
                <p className="mt-0.5 text-sm text-[#4A5A7A]">{pageSubtitle}</p>
              )}
            </div>
            {primaryAction && <div className="shrink-0">{primaryAction}</div>}
          </div>
        </div>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-8">
          <FlashBanner flash={flash} onDismiss={onDismissFlash} />
          {children}
        </main>
      </div>
    </div>
  );
}
