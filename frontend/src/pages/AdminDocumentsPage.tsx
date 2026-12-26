import { useState } from 'react';
import { Navigate } from 'react-router-dom';
import { ErrorState } from '../components/ErrorState';
import { ShareDialog } from '../components/ShareDialog';
import { EmptyState, formatDate, PageHeader, SearchBox } from '../components/ui';
import { DataTable, type Column } from '../components/Skeleton';
import { useUser } from '../store';
import { errorMessage, useAllDocumentsQuery, type DocumentSummary } from '../store/api';

const COLUMNS: Column[] = [
  { label: 'Title' },
  { label: 'Owner', className: 'hidden w-44 sm:table-cell' },
  { label: 'Last updated', className: 'hidden w-52 lg:table-cell' },
  { label: 'Actions', className: 'w-40', hideLabel: true },
];

export function AdminDocumentsPage() {
  const { user } = useUser();
  const isAdmin = user.role === 'admin';
  const { data: docs, error, isFetching, refetch } = useAllDocumentsQuery(undefined, { skip: !isAdmin, refetchOnMountOrArgChange: true });
  const [search, setSearch] = useState('');
  const [managing, setManaging] = useState<DocumentSummary | null>(null);
  if (!isAdmin) return <Navigate to="/" replace />;

  const term = search.trim().toLowerCase();
  const shown = docs?.filter((d) => `${d.title} ${d.owner?.displayName ?? ''}`.toLowerCase().includes(term));
  return (
    <>
      <PageHeader title="Document access" description="Give or remove access to any document. You can open one only if it is shared with you." />
      <div className="mt-6 mb-3"><SearchBox label="Search title or owner" value={search} onChange={setSearch} /></div>
      <div className="card overflow-hidden">
        {!shown ? (error && !isFetching
          ? <ErrorState title="Documents could not load" message={errorMessage(error)} onRetry={refetch} />
          : <DataTable columns={COLUMNS} loading />)
          : shown.length === 0 ? <EmptyState title={term ? 'No results' : 'No documents yet'} message={term ? 'Try a different title or owner.' : 'Documents people create will appear here.'} />
          : (
            <DataTable columns={COLUMNS} loading={false}>
              {shown.map((d) => (
                <tr key={d.id}>
                  <td className="truncate font-medium">{d.title}</td>
                  <td className="hidden truncate text-ink-soft sm:table-cell">{d.owner?.displayName ?? 'No owner'}</td>
                  <td className="hidden text-ink-soft lg:table-cell">{formatDate(d.updatedAt)}</td>
                  <td className="text-right"><button type="button" className="btn" aria-label={`Manage access to ${d.title}`} onClick={() => setManaging(d)}>Manage access</button></td>
                </tr>
              ))}
            </DataTable>
          )}
      </div>
      {managing && <ShareDialog documentId={managing.id} title={managing.title} owner={managing.owner} onClose={() => setManaging(null)} />}
    </>
  );
}
