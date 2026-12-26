import type { ReactNode } from 'react';
import { Search } from 'lucide-react';
import type { Permission, Person, WorkspaceRole } from '../store/api';

export function Avatar({ person }: { person: Person }) {
  const initials = person.displayName.split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
  return (
    <span role="img" aria-label={person.displayName} title={`${person.displayName} (${person.email})`}
      className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-mist text-xs font-bold text-brand">{initials}</span>
  );
}

export function PageHeader({ title, description, children }: { title: string; description: string; children?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
        <p className="mt-1 text-sm text-ink-soft">{description}</p>
      </div>
      {children && <div className="flex gap-2">{children}</div>}
    </div>
  );
}

export function SearchBox({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return (
    <div className="relative w-full sm:w-72">
      <Search size={16} aria-hidden className="pointer-events-none absolute top-2.5 left-3 text-ink-soft" />
      <input type="search" className="input pl-9" aria-label={label} placeholder={label} value={value} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}

export function EmptyState({ title, message }: { title: string; message: string }) {
  return (
    <div className="px-4 py-16 text-center">
      <h2 className="font-semibold">{title}</h2>
      <p className="mt-1 text-sm text-ink-soft">{message}</p>
    </div>
  );
}

export function ErrorBanner({ message }: { message: string }) {
  return message ? <p role="alert" className="mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-800">{message}</p> : null;
}

export const ROLE_LABEL: Record<WorkspaceRole | Permission, string> = { admin: 'Admin', editor: 'Editor', viewer: 'Viewer' };
export const formatDate = (ms: number) => new Date(ms).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
