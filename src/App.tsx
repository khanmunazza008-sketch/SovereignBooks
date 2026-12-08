import React, { useCallback, useEffect, useState } from 'react';
import { BooksPage } from './components/BooksPage';
import { DashboardPage } from './components/DashboardPage';
import { FinesPage } from './components/FinesPage';
import { ForbiddenPage } from './components/ForbiddenPage';
import { IssuesPage } from './components/IssuesPage';
import { Layout, type AppRoute } from './components/Layout';
import { LoginPage } from './components/LoginPage';
import { MainPage } from './components/MainPage';
import { MemberProfilePage, MembersPage } from './components/MembersPage';
import { ReportsPage } from './components/ReportsPage';
import { ReturnsPage } from './components/ReturnsPage';
import { SettingsPage } from './components/SettingsPage';
import { TableSkeleton, type FlashMessage } from './components/UiPrimitives';
import { apiRequest, setAuthMemoryTokens } from './lib/api';
import type { AuthUser, MemberRecord } from './types';

const LIBRARIAN_ONLY_ROUTES = new Set<string>(['/members', '/reports', '/settings']);

const ROUTE_META: Record<string, { title: string; subtitle: string; docTitle: string }> = {
  '/dashboard': {
    title: 'Dashboard',
    subtitle: 'Real-time library circulation, inventory, and fines overview',
    docTitle: 'Dashboard – SovereignBooks',
  },
  '/books': {
    title: 'Book Catalogue',
    subtitle: 'Search titles, check shelf locations, and manage inventory',
    docTitle: 'Book Catalogue – SovereignBooks',
  },
  '/members': {
    title: 'Library Members',
    subtitle: 'Manage reader accounts, statuses, and active borrowing records',
    docTitle: 'Members – SovereignBooks',
  },
  '/issues': {
    title: 'Book Loans',
    subtitle: 'Track issued books, due dates, and overdue items',
    docTitle: 'Loans – SovereignBooks',
  },
  '/returns': {
    title: 'Book Returns',
    subtitle: 'Process returned books and calculate late return fines',
    docTitle: 'Returns – SovereignBooks',
  },
  '/fines': {
    title: 'Fines & Payments',
    subtitle: 'Review late fees, record manual fines, and settle payments',
    docTitle: 'Fines – SovereignBooks',
  },
  '/reports': {
    title: 'Printable Reports',
    subtitle: 'Generate clean circulation, inventory, and financial summaries',
    docTitle: 'Reports – SovereignBooks',
  },
  '/settings': {
    title: 'Library Policy Settings',
    subtitle: 'Configure loan periods, active loan caps, and daily fine rates',
    docTitle: 'Settings – SovereignBooks',
  },
  '/profile': {
    title: 'My Profile',
    subtitle: 'View your membership details and update your contact information',
    docTitle: 'My Profile – SovereignBooks',
  },
};

function normalizePath(pathname: string): string {
  const clean = pathname.replace(/\/+$/, '') || '/';
  return clean;
}

function updateMetaRobots(isPrivate: boolean, title: string) {
  document.title = title;
  const robotsMeta = document.querySelector('meta[name="robots"]');
  if (robotsMeta) {
    robotsMeta.setAttribute('content', isPrivate ? 'noindex, nofollow' : 'index, follow');
  }
}

export default function App() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [booting, setBooting] = useState(true);
  const [currentPath, setCurrentPath] = useState<string>(() =>
    normalizePath(window.location.pathname),
  );
  const [flash, setFlash] = useState<FlashMessage | null>(null);
  const [primaryAction, setPrimaryAction] = useState<React.ReactNode>(null);

  const navigate = useCallback((path: string) => {
    const clean = normalizePath(path);
    if (window.location.pathname !== clean) {
      window.history.pushState({}, '', clean);
    }
    setCurrentPath(clean);
    setPrimaryAction(null);
    setFlash(null);
  }, []);

  useEffect(() => {
    const onPopState = () => {
      setCurrentPath(normalizePath(window.location.pathname));
      setPrimaryAction(null);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Restore session if secure cookie exists
  useEffect(() => {
    (async () => {
      try {
        const res = await apiRequest<{ csrfToken: string; user: AuthUser }>('/api/auth/me');
        setAuthMemoryTokens(null, res.csrfToken);
        setUser(res.user);
        if (currentPath === '/login') {
          navigate('/dashboard');
        }
      } catch {
        setUser(null);
        if (currentPath !== '/' && currentPath !== '/login') {
          navigate('/login');
        }
      } finally {
        setBooting(false);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!user || currentPath === '/') {
      updateMetaRobots(
        currentPath === '/login',
        currentPath === '/login'
          ? 'Sign In – SovereignBooks'
          : 'SovereignBooks – Catalogue, Loans & Fine Management',
      );
      return;
    }
    const meta = ROUTE_META[currentPath];
    if (meta) {
      updateMetaRobots(true, meta.docTitle);
    } else {
      updateMetaRobots(true, 'SovereignBooks');
    }
  }, [user, currentPath]);

  const handleLoginSuccess = (loggedInUser: AuthUser) => {
    setUser(loggedInUser);
    navigate('/dashboard');
  };

  const handleLogout = async () => {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // Ignore network errors during logout
    } finally {
      setAuthMemoryTokens(null, null);
      setUser(null);
      setFlash(null);
      navigate('/');
    }
  };

  const handleProfileUpdated = (updatedMember: MemberRecord) => {
    setUser((prev) => (prev ? { ...prev, member: updatedMember } : prev));
  };

  if (booting) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F7FAFE] p-6">
        <div className="w-full max-w-md">
          <TableSkeleton rows={3} />
        </div>
      </div>
    );
  }

  if (currentPath === '/') {
    return (
      <MainPage
        user={user}
        onNavigateLogin={() => navigate('/login')}
        onNavigateDashboard={() => navigate('/dashboard')}
      />
    );
  }

  if (!user) {
    return (
      <LoginPage
        onLoginSuccess={handleLoginSuccess}
        onBackHome={() => navigate('/')}
      />
    );
  }

  const effectivePath = currentPath === '/login' ? '/dashboard' : currentPath;
  const isForbidden =
    (user.role === 'member' && LIBRARIAN_ONLY_ROUTES.has(effectivePath)) ||
    (user.role === 'librarian' && effectivePath === '/profile');

  const meta = isForbidden
    ? {
        title: 'Access Denied',
        subtitle: 'You do not have permission to view this page',
      }
    : ROUTE_META[effectivePath] || ROUTE_META['/dashboard'];

  const renderContent = () => {
    if (isForbidden) {
      return <ForbiddenPage onBack={(p: AppRoute) => navigate(p)} />;
    }

    switch (effectivePath) {
      case '/books':
        return (
          <BooksPage
            role={user.role}
            onFlash={setFlash}
            registerPrimaryAction={setPrimaryAction}
          />
        );
      case '/members':
        return (
          <MembersPage
            onFlash={setFlash}
            registerPrimaryAction={setPrimaryAction}
          />
        );
      case '/issues':
        return (
          <IssuesPage
            role={user.role}
            onFlash={setFlash}
            registerPrimaryAction={setPrimaryAction}
          />
        );
      case '/returns':
        return (
          <ReturnsPage
            role={user.role}
            onFlash={setFlash}
            registerPrimaryAction={setPrimaryAction}
          />
        );
      case '/fines':
        return (
          <FinesPage
            role={user.role}
            onFlash={setFlash}
            registerPrimaryAction={setPrimaryAction}
          />
        );
      case '/reports':
        return (
          <ReportsPage
            onFlash={setFlash}
            registerPrimaryAction={setPrimaryAction}
          />
        );
      case '/settings':
        return <SettingsPage onFlash={setFlash} />;
      case '/profile':
        return (
          <MemberProfilePage
            onFlash={setFlash}
            onProfileUpdated={handleProfileUpdated}
          />
        );
      case '/dashboard':
      default:
        return (
          <DashboardPage
            onNavigate={(p: AppRoute) => navigate(p)}
            onFlash={setFlash}
          />
        );
    }
  };

  return (
    <Layout
      user={user}
      currentPath={effectivePath}
      pageTitle={
        user.role === 'member' && effectivePath === '/dashboard'
          ? `Welcome, ${user.member?.full_name || user.username}`
          : meta.title
      }
      pageSubtitle={meta.subtitle}
      primaryAction={isForbidden ? null : primaryAction}
      flash={flash}
      onDismissFlash={() => setFlash(null)}
      onNavigate={(p: AppRoute) => navigate(p)}
      onLogout={() => void handleLogout()}
    >
      {renderContent()}
    </Layout>
  );
}
