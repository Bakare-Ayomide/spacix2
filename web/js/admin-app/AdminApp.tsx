import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Activity,
  Bell,
  Command,
  Cpu,
  CreditCard,
  Database,
  Film,
  Flag,
  Image,
  Layers,
  LifeBuoy,
  LogOut,
  Menu,
  Search,
  Shield,
  Sliders,
  Users,
  X,
} from 'lucide-react';
import { apiRequest, clearAuthSession, getAuthToken, setAuthSession } from './api';
import { OverviewView } from './OverviewView';
import { UsersView } from './UsersView';
import { GenerationsView } from './GenerationsView';
import { ProvidersView } from './ProvidersView';
import { FinanceView } from './FinanceView';
import { PlansView } from './PlansView';
import { StudioFeaturesView } from './StudioFeaturesView';
import { ModerationView } from './ModerationView';
import { NotificationsView, SupportView } from './CommunicationsViews';
import { SecurityView, SystemView } from './SecuritySystemViews';
import { FrontendAssetsView } from './FrontendAssetsView';
import type { AdminModuleId, AdminUserSession, UserRecord } from './types';
import { AdminButton, AdminDialog } from './ui';

interface NavItem {
  id: AdminModuleId;
  label: string;
  group: string;
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'overview', label: 'Command Center', group: 'Platform', icon: Activity },
  { id: 'users', label: 'User Management', group: 'Platform', icon: Users },
  { id: 'generations', label: 'AI Generations', group: 'AI Engine', icon: Film },
  { id: 'providers', label: 'AI Providers', group: 'AI Engine', icon: Cpu },
  { id: 'studio', label: 'Studio & Features', group: 'AI Engine', icon: Sliders },
  { id: 'finance', label: 'Finance & Credits', group: 'Monetization', icon: CreditCard },
  { id: 'plans', label: 'Subscriptions & Plans', group: 'Monetization', icon: Layers },
  { id: 'moderation', label: 'Content Moderation', group: 'Trust & Comms', icon: Flag },
  { id: 'notifications', label: 'Notifications', group: 'Trust & Comms', icon: Bell },
  { id: 'support', label: 'Support & Reports', group: 'Trust & Comms', icon: LifeBuoy },
  { id: 'security', label: 'Security & RBAC', group: 'System', icon: Shield },
  { id: 'system', label: 'System & Database', group: 'System', icon: Database },
  { id: 'assets', label: 'Frontend Assets', group: 'System', icon: Image },
];

function parseModuleFromHash(): AdminModuleId {
  const hash = window.location.hash || '';
  const match = /^#\/admin\/([a-z0-9_-]+)/i.exec(hash);
  if (match) {
    const candidate = match[1].toLowerCase() as AdminModuleId;
    if (NAV_ITEMS.some((i) => i.id === candidate)) return candidate;
  }
  return 'overview';
}

export function AdminApp() {
  const [sessionUser, setSessionUser] = useState<AdminUserSession | null>(null);
  const [authChecking, setAuthChecking] = useState(true);
  const [activeMod, setActiveMod] = useState<AdminModuleId>(() => parseModuleFromHash());
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Command palette
  const [cmdOpen, setCmdOpen] = useState(false);
  const [cmdQuery, setCmdQuery] = useState('');
  const [cmdUsers, setCmdUsers] = useState<UserRecord[]>([]);

  // Login form state (no hardcoded default password in frontend JS)
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loginLoading, setLoginLoading] = useState(false);

  // Toast notifications
  const [toasts, setToasts] = useState<Array<{ id: number; text: string; error?: boolean }>>([]);
  const notify = useCallback((text: string, error = false) => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev.slice(-3), { id, text, error }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3600);
  }, []);

  const verifySession = useCallback(async () => {
    const token = getAuthToken();
    if (!token) {
      setSessionUser(null);
      setAuthChecking(false);
      return;
    }
    setAuthChecking(true);
    try {
      const me = await apiRequest<AdminUserSession>('/api/auth/me.php');
      if (me && me.permissions && me.permissions.length > 0) {
        setSessionUser(me);
        setAuthSession(token, me);
      } else {
        setSessionUser(null);
      }
    } catch {
      setSessionUser(null);
    } finally {
      setAuthChecking(false);
    }
  }, []);

  useEffect(() => {
    verifySession();
  }, [verifySession]);

  useEffect(() => {
    const onHash = () => setActiveMod(parseModuleFromHash());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    if (!cmdOpen || !sessionUser || cmdQuery.trim().length < 2) {
      setCmdUsers([]);
      return;
    }
    const t = setTimeout(async () => {
      try {
        const res = await apiRequest<{ items: UserRecord[] }>(
          `/api/admin/users.php?limit=5&search=${encodeURIComponent(cmdQuery.trim())}`
        );
        setCmdUsers(res.items || []);
      } catch {
        setCmdUsers([]);
      }
    }, 200);
    return () => clearTimeout(t);
  }, [cmdOpen, cmdQuery, sessionUser]);

  const navigate = (mod: AdminModuleId) => {
    setActiveMod(mod);
    setMobileMenuOpen(false);
    const targetHash = mod === 'overview' ? '#/admin' : `#/admin/${mod}`;
    if (window.location.hash !== targetHash) {
      window.location.hash = targetHash;
    }
  };

  const allowedNavItems = useMemo(() => {
    const perms = sessionUser?.permissions || [];
    if (perms.includes('*')) return NAV_ITEMS;
    return NAV_ITEMS.filter((item) => perms.includes(item.id));
  }, [sessionUser]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    setLoginLoading(true);
    try {
      const res = await apiRequest<{ success: boolean; token: string; user: AdminUserSession }>('/api/auth/login.php', {
        method: 'POST',
        skipAuth: true,
        body: { email: loginEmail, password: loginPassword },
      });
      if (!res.user?.permissions?.length) {
        setLoginError('This account does not have Administrator privileges.');
        return;
      }
      setAuthSession(res.token, res.user);
      setSessionUser(res.user);
      setLoginPassword('');
      notify(`Authenticated as ${res.user.name}`);
    } catch (err: any) {
      setLoginError(err?.message || 'Authentication failed');
    } finally {
      setLoginLoading(false);
    }
  };

  const handleSignOut = async () => {
    try {
      await apiRequest('/api/auth/logout.php', { method: 'POST' });
    } catch {
      // ignore network error on logout
    }
    clearAuthSession();
    setSessionUser(null);
    notify('Signed out of Admin Console');
  };

  if (authChecking) {
    return (
      <div className="flontmie-admin min-h-[calc(100vh-var(--top))] flex items-center justify-center p-6">
        <div className="text-center space-y-2">
          <div className="w-7 h-7 border-2 border-[#2a2a33] border-t-[#38bdf8] rounded-full animate-spin mx-auto" />
          <div className="text-xs text-[#8f8f9b]">Verifying Admin RBAC Session...</div>
        </div>
      </div>
    );
  }

  if (!sessionUser) {
    return (
      <div className="flontmie-admin min-h-[calc(100vh-var(--top))] flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-[#111114] border border-[#26262f] rounded-2xl p-6 sm:p-8 shadow-2xl space-y-5">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#38bdf8]">
              <Shield className="w-4 h-4" /> FLONTMIE Control Plane
            </div>
            <h1 className="text-2xl font-bold text-white tracking-tight">Admin Console Sign In</h1>
            <p className="text-xs text-[#8f8f9b]">
              Authenticate with a MySQL-verified Super Admin or Staff account.
            </p>
          </div>

          {loginError && (
            <div className="p-3 rounded-lg bg-[#ef4444]/10 border border-[#ef4444]/30 text-xs text-[#fca5a5]">
              {loginError}
            </div>
          )}

          <form onSubmit={handleLogin} className="space-y-3.5">
            <div>
              <label className="block text-xs text-[#9898a3] mb-1">Admin Email</label>
              <input
                type="email"
                required
                autoComplete="email"
                value={loginEmail}
                onChange={(e) => setLoginEmail(e.target.value)}
                placeholder="admin@domain.com"
                className="w-full h-10 px-3 rounded-lg bg-[#17171c] border border-[#2a2a35] text-sm outline-none focus:border-[#38bdf8]"
              />
            </div>
            <div>
              <label className="block text-xs text-[#9898a3] mb-1">Password</label>
              <input
                type="password"
                required
                autoComplete="current-password"
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                placeholder="Enter account password"
                className="w-full h-10 px-3 rounded-lg bg-[#17171c] border border-[#2a2a35] text-sm outline-none focus:border-[#38bdf8]"
              />
            </div>
            <AdminButton type="submit" variant="primary" className="w-full h-10" disabled={loginLoading}>
              {loginLoading ? 'Verifying Credentials...' : 'Sign In to Admin Console'}
            </AdminButton>
          </form>
        </div>
      </div>
    );
  }

  const groups = Array.from(new Set(allowedNavItems.map((i) => i.group)));
  const activeNav = allowedNavItems.find((i) => i.id === activeMod) || allowedNavItems[0];

  const renderActiveView = () => {
    switch (activeNav?.id || 'overview') {
      case 'overview':
        return <OverviewView onNavigate={navigate} />;
      case 'users':
        return <UsersView onNotify={notify} />;
      case 'generations':
        return <GenerationsView onNotify={notify} />;
      case 'providers':
        return <ProvidersView onNotify={notify} />;
      case 'finance':
        return <FinanceView onNotify={notify} />;
      case 'plans':
        return <PlansView onNotify={notify} />;
      case 'studio':
        return <StudioFeaturesView onNotify={notify} />;
      case 'moderation':
        return <ModerationView onNotify={notify} />;
      case 'notifications':
        return <NotificationsView onNotify={notify} />;
      case 'support':
        return <SupportView onNotify={notify} />;
      case 'security':
        return <SecurityView onNotify={notify} />;
      case 'system':
        return <SystemView onNotify={notify} />;
      case 'assets':
        return <FrontendAssetsView />;
      default:
        return <OverviewView onNavigate={navigate} />;
    }
  };

  const sidebarContent = (
    <div className="flex flex-col h-full justify-between p-3 gap-4 overflow-y-auto">
      <div className="space-y-4">
        {groups.map((grp) => (
          <div key={grp} className="space-y-1">
            <div className="px-2.5 text-[10px] font-semibold uppercase tracking-wider text-[#6f6f7b]">{grp}</div>
            {allowedNavItems
              .filter((i) => i.group === grp)
              .map((item) => {
                const Icon = item.icon;
                const active = activeNav?.id === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigate(item.id)}
                    className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-[13px] font-medium transition-colors cursor-pointer text-left ${
                      active
                        ? 'bg-[#38bdf8] text-[#04131d] font-semibold'
                        : 'text-[#b4b4be] hover:text-white hover:bg-[#19191f]'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
          </div>
        ))}
      </div>

      <div className="pt-3 border-t border-[#222229] space-y-2">
        <div className="px-2.5">
          <div className="text-xs font-semibold text-white truncate">{sessionUser.name}</div>
          <div className="text-[11px] text-[#787885] truncate">{sessionUser.role}</div>
        </div>
        <AdminButton size="sm" variant="ghost" className="w-full justify-start text-[#f87171]" onClick={handleSignOut}>
          <LogOut className="w-3.5 h-3.5" /> Sign Out
        </AdminButton>
      </div>
    </div>
  );

  return (
    <div className="flontmie-admin min-h-[calc(100vh-var(--top))] flex flex-col bg-[#09090b] text-[#f4f4f5]">
      {/* Sticky Sub-Header */}
      <header className="sticky top-[var(--top)] z-30 h-13 px-4 border-b border-[#202026] bg-[#0c0c0f]/95 backdrop-blur flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            aria-label="Toggle admin sidebar"
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="lg:hidden p-1.5 rounded-lg bg-[#16161b] border border-[#26262f] text-[#d4d4d8] cursor-pointer"
          >
            {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>
          <span className="text-xs font-semibold text-[#38bdf8] hidden sm:inline">FLONTMIE ADMIN</span>
          <span className="text-[#4a4a55] hidden sm:inline">/</span>
          <span className="text-sm font-semibold text-white truncate">{activeNav?.label}</span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setCmdOpen(true)}
            className="h-8 px-2.5 rounded-lg bg-[#141418] border border-[#26262f] hover:border-[#38bdf8]/50 text-xs text-[#9898a3] flex items-center gap-2 cursor-pointer"
          >
            <Search className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Quick Jump & Search...</span>
            <kbd className="hidden md:inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-[#1d1d24] text-[10px] text-[#a1a1aa]">
              <Command className="w-2.5 h-2.5" />K
            </kbd>
          </button>
          <AdminButton size="sm" variant="ghost" title="Notifications" onClick={() => navigate('notifications')}>
            <Bell className="w-4 h-4" />
          </AdminButton>
        </div>
      </header>

      <div className="flex-1 flex relative">
        {/* Desktop Sidebar */}
        <aside className="hidden lg:block w-60 shrink-0 border-r border-[#202026] bg-[#0d0d10]">
          <div className="sticky top-[calc(var(--top)+52px)] h-[calc(100vh-var(--top)-52px)]">{sidebarContent}</div>
        </aside>

        {/* Mobile Drawer Sidebar */}
        {mobileMenuOpen && (
          <div className="lg:hidden fixed inset-0 z-50 flex">
            <div className="fixed inset-0 bg-black/70" onClick={() => setMobileMenuOpen(false)} />
            <aside className="relative z-10 w-64 max-w-[80vw] h-full bg-[#0d0d10] border-r border-[#24242b]">
              {sidebarContent}
            </aside>
          </div>
        )}

        {/* Main Content Canvas */}
        <main className="flex-1 min-w-0 p-4 sm:p-6">
          <div className="max-w-7xl mx-auto">
            <AnimatePresence mode="wait">
              <motion.div
                key={activeNav?.id || 'overview'}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.15 }}
              >
                {renderActiveView()}
              </motion.div>
            </AnimatePresence>
          </div>
        </main>
      </div>

      {/* Global Command Menu */}
      <AdminDialog open={cmdOpen} onOpenChange={setCmdOpen} title="Global Command Menu" maxWidth="max-w-lg">
        <div className="space-y-3 text-xs">
          <div className="relative">
            <Search className="w-4 h-4 text-[#787885] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              autoFocus
              value={cmdQuery}
              onChange={(e) => setCmdQuery(e.target.value)}
              placeholder="Jump to admin module or search registered MySQL users..."
              className="w-full h-10 pl-9 pr-3 rounded-lg bg-[#17171c] border border-[#2a2a35] text-sm outline-none focus:border-[#38bdf8]"
            />
          </div>

          <div className="max-h-72 overflow-y-auto space-y-3">
            <div>
              <div className="text-[10px] uppercase tracking-wider text-[#787885] mb-1.5">Modules</div>
              <div className="space-y-1">
                {allowedNavItems
                  .filter((i) => !cmdQuery.trim() || i.label.toLowerCase().includes(cmdQuery.toLowerCase()))
                  .map((i) => {
                    const Icon = i.icon;
                    return (
                      <button
                        key={i.id}
                        type="button"
                        onClick={() => {
                          navigate(i.id);
                          setCmdOpen(false);
                          setCmdQuery('');
                        }}
                        className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg hover:bg-[#1a1a22] text-left text-white cursor-pointer"
                      >
                        <Icon className="w-4 h-4 text-[#38bdf8]" />
                        <span>{i.label}</span>
                      </button>
                    );
                  })}
              </div>
            </div>

            {cmdUsers.length > 0 && (
              <div>
                <div className="text-[10px] uppercase tracking-wider text-[#787885] mb-1.5">Matching Users in MySQL</div>
                <div className="space-y-1">
                  {cmdUsers.map((u) => (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => {
                        navigate('users');
                        setCmdOpen(false);
                      }}
                      className="w-full flex items-center justify-between px-3 py-2 rounded-lg hover:bg-[#1a1a22] text-left cursor-pointer"
                    >
                      <div>
                        <div className="font-medium text-white">{u.name}</div>
                        <div className="text-[#787885]">{u.email}</div>
                      </div>
                      <span className="text-[#38bdf8] tabular-nums">{u.credits} cr</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </AdminDialog>

      {/* Toast Notifications */}
      <div className="fixed bottom-4 right-4 z-[150] space-y-2 pointer-events-none">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`px-3.5 py-2.5 rounded-lg border text-xs font-medium shadow-xl pointer-events-auto ${
              t.error
                ? 'bg-[#251214] border-[#ef4444]/40 text-[#fca5a5]'
                : 'bg-[#12161c] border-[#38bdf8]/40 text-white'
            }`}
          >
            {t.text}
          </div>
        ))}
      </div>
    </div>
  );
}
