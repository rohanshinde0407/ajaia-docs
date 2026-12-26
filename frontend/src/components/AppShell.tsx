import { NavLink, Outlet } from 'react-router-dom';
import { FileText, FolderLock, UsersRound, UserRoundCheck, type LucideIcon } from 'lucide-react';
import { useUser } from '../store';
import { UserMenu } from './UserMenu';

function NavItem({ to, icon: Icon, children }: { to: string; icon: LucideIcon; children: string }) {
  return (
    <NavLink to={to} end className={({ isActive }) =>
      `flex h-10 shrink-0 items-center gap-3 rounded-lg px-3 text-sm font-medium whitespace-nowrap ${isActive ? 'bg-white/15 text-white' : 'text-white/90 hover:bg-white/8 hover:text-white'}`}>
      <Icon size={18} aria-hidden />{children}
    </NavLink>
  );
}

export function AppShell() {
  const { user } = useUser();
  return (
    <div className="min-h-dvh md:grid md:grid-cols-[15rem_minmax(0,1fr)]">
      <aside className="on-brand relative flex flex-col bg-brand text-white md:sticky md:top-0 md:h-dvh">
        <div className="flex h-16 items-center gap-2.5 px-5 text-lg font-bold tracking-tight">
          <img src="/favicon.svg" alt="" className="size-8" />Ajaia Docs
        </div>
        <nav aria-label="Main" className="flex gap-1 overflow-x-auto px-3 pb-3 [scrollbar-width:none] md:flex-1 md:flex-col md:pt-2">
          <NavItem to="/" icon={FileText}>My documents</NavItem>
          <NavItem to="/shared" icon={UserRoundCheck}>Shared with me</NavItem>
          {user.role === 'admin' && (
            <>
              <p className="mt-5 mb-1 hidden px-3 text-xs font-semibold text-white/80 md:block">Admin</p>
              <NavItem to="/admin/users" icon={UsersRound}>People</NavItem>
              <NavItem to="/admin/documents" icon={FolderLock}>Document access</NavItem>
            </>
          )}
        </nav>
        <div className="absolute top-2.5 right-3 md:static md:border-t md:border-white/15 md:p-3"><UserMenu /></div>
      </aside>
      <main className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-8 sm:py-10">
        <Outlet />
      </main>
    </div>
  );
}
