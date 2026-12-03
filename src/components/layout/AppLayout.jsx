import { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Briefcase,
  CalendarClock,
  Scale,
  Gavel,
  FileText,
  SearchCheck,
  Users,
  LogOut,
  Menu,
  X,
  AlertTriangle,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { ROLE_META, ROLE_PERMISSIONS } from '../../lib/constants';
import { useToast } from '../../context/ToastContext';

export default function AppLayout() {
  const { profile, user, role, signOut, isSupabaseConfigured } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const roleMeta = ROLE_META[role] || ROLE_META.citizen;

  const navItems = [
    { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard, show: true },
    { to: '/cases', label: 'Case Management', icon: Briefcase, show: true },
    { to: '/hearings', label: 'Hearings', icon: CalendarClock, show: true },
    { to: '/lawyers', label: 'Lawyers', icon: Scale, show: true },
    { to: '/judges', label: 'Judges', icon: Gavel, show: true },
    { to: '/documents', label: 'Documents', icon: FileText, show: true },
    { to: '/track', label: 'Case Tracking', icon: SearchCheck, show: true },
    {
      to: '/users',
      label: 'User Management',
      icon: Users,
      show: ROLE_PERMISSIONS.canManageUsers(role),
    },
  ].filter((item) => item.show);

  const handleSignOut = async () => {
    try {
      await signOut();
      toast.success('Signed out of OCCMS portal.');
      navigate('/login');
    } catch (err) {
      toast.error(err.message || 'Failed to sign out.');
    }
  };

  const displayName = profile?.full_name || user?.email || 'Portal User';

  const SidebarContent = () => (
    <div className="flex h-full flex-col bg-navy-950 text-slate-100">
      {/* Brand Header */}
      <div className="flex items-center justify-between border-b border-navy-800/80 px-5 py-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/15 ring-1 ring-amber-400/40">
            <Scale className="h-5 w-5 text-amber-400" />
          </div>
          <div>
            <p className="text-sm font-extrabold tracking-wide text-white">OCCMS PORTAL</p>
            <p className="text-[11px] font-medium text-navy-300">Judiciary Case System</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setSidebarOpen(false)}
          className="rounded-lg p-1 text-navy-300 hover:bg-navy-800 hover:text-white lg:hidden"
          aria-label="Close navigation"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Role Indicator */}
      <div className="border-b border-navy-800/60 px-4 py-3">
        <div className="rounded-xl bg-navy-900/90 px-3.5 py-2.5 ring-1 ring-navy-800">
          <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-amber-400">
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>{roleMeta.label}</span>
          </div>
          <p className="mt-1 truncate text-xs font-medium text-slate-200">{displayName}</p>
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              onClick={() => setSidebarOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
                  isActive
                    ? 'bg-navy-800 text-white shadow-sm ring-1 ring-amber-400/30'
                    : 'text-navy-200 hover:bg-navy-900 hover:text-white'
                }`
              }
            >
              <Icon className="h-4 w-4 shrink-0 text-amber-400/90" />
              <span>{item.label}</span>
            </NavLink>
          );
        })}
      </nav>

      {/* Sign Out Footer */}
      <div className="border-t border-navy-800/80 p-4">
        <button
          type="button"
          onClick={handleSignOut}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-navy-700 bg-navy-900 px-3.5 py-2.5 text-sm font-semibold text-slate-200 transition hover:bg-rose-950/70 hover:border-rose-700/60 hover:text-white"
        >
          <LogOut className="h-4 w-4" />
          <span>Sign Out</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-slate-100/70">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 lg:block">
        <div className="sticky top-0 h-screen">
          <SidebarContent />
        </div>
      </aside>

      {/* Mobile Drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-navy-950/60 backdrop-blur-xs"
            onClick={() => setSidebarOpen(false)}
          />
          <div className="relative w-72 max-w-[85vw]">
            <SidebarContent />
          </div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-slate-200 bg-white/95 px-4 py-3 backdrop-blur-sm sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
              aria-label="Open navigation"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div>
              <h1 className="text-sm font-bold text-navy-900 sm:text-base">
                Online Court Case Management System
              </h1>
              <p className="hidden text-xs text-slate-500 sm:block">
                Digital Judiciary Registry, Docket Scheduling & Case Tracking Portal
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <span
              className={`hidden rounded-full border px-3 py-1 text-xs font-semibold sm:inline-flex ${roleMeta.badgeClass}`}
            >
              {roleMeta.label}
            </span>
            <div className="text-right">
              <p className="text-xs font-semibold text-slate-800">{displayName}</p>
              <p className="text-[11px] text-slate-500">{user?.email || 'Not signed in'}</p>
            </div>
          </div>
        </header>

        {/* Supabase Setup Notice if .env is not configured */}
        {!isSupabaseConfigured && (
          <div className="border-b border-amber-300 bg-amber-50 px-4 py-2.5 text-xs text-amber-900 sm:px-6">
            <div className="flex items-center gap-2 font-medium">
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
              <span>
                <strong>Supabase Not Configured:</strong> Copy <code>.env.example</code> to{' '}
                <code>.env</code>, add your <code>VITE_SUPABASE_URL</code> and{' '}
                <code>VITE_SUPABASE_ANON_KEY</code>, and execute <code>supabase/schema.sql</code>,{' '}
                <code>rls.sql</code>, and <code>seed.sql</code> in Supabase SQL Editor.
              </span>
            </div>
          </div>
        )}

        <main className="flex-1 p-4 sm:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
