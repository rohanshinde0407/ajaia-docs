import type { ReactNode } from 'react';
import { useAppSelector } from '../store';
import { CardGridSkeleton } from './DocumentCards';

/** One placeholder block. Size it like the content it stands in for. */
export function Skeleton({ className = '' }: { className?: string }) {
  return <span aria-hidden className={`skeleton block rounded-md ${className}`} />;
}

const Announce = ({ children }: { children: string }) => <span role="status" className="sr-only">{children}</span>;

export interface Column { label: string; className?: string; hideLabel?: boolean }

/** Table whose loading rows use the real columns, so nothing moves when the data arrives. */
export function DataTable({ columns, loading, children }: { columns: Column[]; loading: boolean; children?: ReactNode }) {
  return (
    <>
      {loading && <Announce>Loading</Announce>}
      <table className="data-table" aria-busy={loading}>
        <thead><tr>{columns.map((c) => <th key={c.label} className={c.className}>{c.hideLabel ? <span className="sr-only">{c.label}</span> : c.label}</th>)}</tr></thead>
        <tbody>
          {loading ? ['w-3/5', 'w-2/5', 'w-1/2', 'w-1/3', 'w-2/5'].map((width, row) => (
            <tr key={row}>{columns.map((c, i) => <td key={c.label} className={c.className}><Skeleton className={`h-4 ${i ? 'w-3/4' : width}`} /></td>)}</tr>
          )) : children}
        </tbody>
      </table>
    </>
  );
}

export function ShareListSkeleton() {
  return (
    <>
      <Announce>Loading people with access</Announce>
      {[0, 1].map((i) => (
        <div key={i} className="flex items-center gap-2 border-t border-line py-2">
          <Skeleton className="h-4 w-40" /><Skeleton className="ml-auto h-9 w-28 rounded-lg" /><Skeleton className="h-9 w-20 rounded-lg" />
        </div>
      ))}
    </>
  );
}

export function AppSkeleton() {
  const cards = useAppSelector((state) => state.documentsView) === 'cards' && !location.hash.startsWith('#/admin');
  return (
    <div className="min-h-dvh md:grid md:grid-cols-[15rem_minmax(0,1fr)]">
      <div className="on-brand bg-brand pb-3 text-white md:h-dvh">
        <div className="flex h-16 items-center gap-2.5 px-5 text-lg font-bold tracking-tight"><img src="/favicon.svg" alt="" className="size-8" />Ajaia Docs</div>
        <div className="flex gap-1 px-3 md:flex-col md:pt-2"><Skeleton className="h-10 w-36 rounded-lg md:w-full" /><Skeleton className="h-10 w-36 rounded-lg md:w-full" /></div>
      </div>
      <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-8 sm:py-10">
        <div className="space-y-3"><Skeleton className="h-7 w-52" /><Skeleton className="h-4 w-72 max-w-full" /></div>
        <Skeleton className="mt-6 mb-4 h-9 w-full rounded-lg sm:w-72" />
        {cards ? <CardGridSkeleton /> : <div className="card overflow-hidden">
          <DataTable loading columns={[{ label: 'Title' }, { label: 'Your access', className: 'hidden w-32 sm:table-cell' }, { label: 'Last updated', className: 'hidden w-52 lg:table-cell' }, { label: 'Actions', className: 'w-16', hideLabel: true }]} />
        </div>}
      </div>
    </div>
  );
}

export function EditorSkeleton() {
  return (
    <div className="flex h-dvh flex-col overflow-hidden">
      <Announce>Opening document</Announce>
      <div className="on-brand flex h-14 shrink-0 items-center gap-3 bg-brand px-4">
        <img src="/favicon.svg" alt="" className="ml-7 size-7" /><Skeleton className="h-5 w-48" /><Skeleton className="ml-auto h-9 w-20 rounded-lg" />
      </div>
      <div className="flex h-20 shrink-0 flex-col justify-center gap-3 border-b border-line bg-white px-4">
        <Skeleton className="h-4 w-72 max-w-full" /><Skeleton className="h-6 w-full max-w-4xl" />
      </div>
      <div className="flex min-h-0 flex-1">
        <div className="hidden w-60 shrink-0 space-y-4 border-r border-line bg-white p-7 lg:block">
          <Skeleton className="h-4 w-20" /><Skeleton className="h-3.5 w-36" /><Skeleton className="ml-3 h-3.5 w-24" /><Skeleton className="ml-3 h-3.5 w-28" />
        </div>
        <div className="min-w-0 flex-1 px-2 sm:px-4">
          <div className="page mt-3 sm:mt-6">
            <Skeleton className="h-8 w-3/5" />
            {['w-full', 'w-11/12', 'w-4/5'].map((w) => <Skeleton key={w} className={`mt-4 h-4 ${w}`} />)}
            <Skeleton className="mt-10 h-6 w-2/5" />
            {['w-full', 'w-5/6', 'w-2/3'].map((w) => <Skeleton key={w} className={`mt-4 h-4 ${w}`} />)}
          </div>
        </div>
      </div>
    </div>
  );
}
