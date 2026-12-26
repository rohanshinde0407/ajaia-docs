import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { LayoutGrid, Table2 } from 'lucide-react';
import { useAppDispatch, useAppSelector } from '../store';
import type { DocumentSummary } from '../store/api';
import { documentsViewChanged } from '../store/documentsView';
import { formatDate } from './ui';

const GRID = 'grid gap-4 sm:grid-cols-2 lg:grid-cols-3';
const COVERS = ['bg-[#e6eaff]', 'bg-[#ffe6de]', 'bg-[#fff0c2]', 'bg-[#d9f3ea]'];
const cover = (id: string) => COVERS[Number(id.slice(-6)) % COVERS.length]; // the same document always gets the same color

export function CardGrid({ docs, access, actions }: {
  docs: DocumentSummary[]; access: (doc: DocumentSummary) => string; actions: (doc: DocumentSummary) => ReactNode;
}) {
  return (
    <ul aria-label="Documents" className={GRID}>
      {docs.map((d) => (
        <li key={d.id} className="card group relative flex flex-col overflow-hidden transition-shadow hover:border-brand/40 hover:shadow-lg hover:shadow-brand-dark/10">
          <div aria-hidden className={`h-36 overflow-hidden px-8 pt-6 ${cover(d.id)}`}>
            <div className="h-full rounded-t-lg bg-white px-5 pt-4 shadow-md shadow-brand-dark/10 transition-transform motion-safe:group-hover:-translate-y-1">
              <p className="line-clamp-2 text-sm leading-snug font-bold text-brand">{d.title}</p>
              {['w-full', 'w-5/6', 'w-2/3'].map((w) => <span key={w} className={`mt-2.5 block h-1.5 rounded-full bg-line ${w}`} />)}
            </div>
          </div>
          <div className="flex items-start gap-2 border-t border-line py-3 pr-2 pl-4">
            <div className="min-w-0 flex-1">
              {/* The link covers the whole card; the actions menu sits above it. */}
              <Link to={`/documents/${d.id}`} title={d.title} className="block truncate font-semibold after:absolute after:inset-0 after:rounded-xl focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-brand">{d.title}</Link>
              <p className="mt-1 truncate text-sm text-ink-soft">{formatDate(d.updatedAt)}</p>
              <p className="mt-2.5 inline-block rounded-md bg-mist px-2 py-0.5 text-xs font-semibold text-brand">{access(d)}</p>
            </div>
            <div className="relative z-10">{actions(d)}</div>
          </div>
        </li>
      ))}
    </ul>
  );
}

export function CardGridSkeleton() {
  return (
    <>
      <span role="status" className="sr-only">Loading</span>
      <div aria-hidden className={GRID}>
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="card overflow-hidden">
            <div className="skeleton h-36" />
            <div className="border-t border-line p-4">
              <div className="skeleton h-4 w-3/5 rounded-md" />
              <div className="skeleton mt-3 h-3.5 w-2/5 rounded-md" />
              <div className="skeleton mt-3 h-5 w-16 rounded-md" />
            </div>
          </div>
        ))}
      </div>
    </>
  );
}

export function ViewSwitch() {
  const view = useAppSelector((state) => state.documentsView);
  const dispatch = useAppDispatch();
  return (
    <div role="group" aria-label="Show documents as" className="flex h-9 shrink-0 gap-0.5 rounded-lg border border-line bg-white p-0.5">
      {([['cards', 'Cards', LayoutGrid], ['table', 'Table', Table2]] as const).map(([value, label, Icon]) => (
        <button key={value} type="button" aria-pressed={view === value} onClick={() => dispatch(documentsViewChanged(value))}
          className="flex items-center gap-2 rounded-md px-3 text-sm font-semibold text-ink-soft hover:text-brand aria-pressed:bg-mist aria-pressed:text-brand">
          <Icon size={16} aria-hidden />{label}
        </button>
      ))}
    </div>
  );
}
