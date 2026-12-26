import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { DropdownMenu } from 'radix-ui';
import { Ellipsis, FileText, Pencil, Plus, Trash2, UserPlus } from 'lucide-react';
import { ErrorState } from '../components/ErrorState';
import { ImportButton } from '../components/ImportButton';
import { Modal } from '../components/Modal';
import { ShareDialog } from '../components/ShareDialog';
import { EmptyState, ErrorBanner, formatDate, PageHeader, SearchBox } from '../components/ui';
import { DataTable, type Column } from '../components/Skeleton';
import { CardGrid, CardGridSkeleton, ViewSwitch } from '../components/DocumentCards';
import { useAppSelector, useUser } from '../store';
import {
  errorMessage, useCreateDocumentMutation, useDeleteDocumentMutation, useDocumentsQuery, useUpdateDocumentMutation,
  type DocumentLists, type DocumentSummary,
} from '../store/api';

type DialogKind = 'rename' | 'delete' | 'share';
const ACCESS = { owner: 'Owner', editor: 'Can edit', viewer: 'View only' };

function RenameDialog({ doc, onClose }: { doc: DocumentSummary; onClose: () => void }) {
  const [title, setTitle] = useState(doc.title);
  const [error, setError] = useState('');
  const [rename, { isLoading }] = useUpdateDocumentMutation();
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!title.trim()) return setError('Please enter a document title.');
    try { await rename({ id: doc.id, title }).unwrap(); onClose(); }
    catch (err) { setError(errorMessage(err)); }
  }
  return (
    <Modal title="Rename document" onClose={onClose}>
      <form onSubmit={submit}>
        <input autoFocus className="input" aria-label="Document title" maxLength={150} value={title}
          onFocus={(e) => e.target.select()} onChange={(e) => setTitle(e.target.value)} />
        {error && <p role="alert" className="mt-2 text-sm text-red-700">{error}</p>}
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" disabled={isLoading}>Rename</button>
        </div>
      </form>
    </Modal>
  );
}

function DeleteDialog({ doc, onClose }: { doc: DocumentSummary; onClose: () => void }) {
  const [remove, { isLoading, error }] = useDeleteDocumentMutation();
  async function confirm() {
    if ('data' in await remove(doc.id)) onClose();
  }
  return (
    <Modal title={`Delete “${doc.title}”?`} onClose={onClose}>
      <p className="text-ink-soft">Everyone it is shared with will lose access. This cannot be undone.</p>
      {error && <p role="alert" className="mt-2 text-sm text-red-700">{errorMessage(error)}</p>}
      <div className="mt-5 flex justify-end gap-2">
        <button type="button" className="btn" autoFocus onClick={onClose}>Cancel</button>
        <button type="button" className="btn btn-danger" disabled={isLoading} onClick={confirm}>Delete</button>
      </div>
    </Modal>
  );
}

function RowMenu({ doc, onOpen }: { doc: DocumentSummary; onOpen: (kind: DialogKind) => void }) {
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger className="btn-icon" aria-label={`Actions for ${doc.title}`}><Ellipsis size={18} /></DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content className="menu min-w-40" align="end" sideOffset={4}>
          <DropdownMenu.Item className="menu-item" onSelect={() => onOpen('share')}><UserPlus size={16} aria-hidden />Share</DropdownMenu.Item>
          <DropdownMenu.Item className="menu-item" onSelect={() => onOpen('rename')}><Pencil size={16} aria-hidden />Rename</DropdownMenu.Item>
          <DropdownMenu.Item className="menu-item text-red-700" onSelect={() => onOpen('delete')}><Trash2 size={16} aria-hidden />Delete</DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

export function DashboardPage({ list }: { list: keyof DocumentLists }) {
  const { user } = useUser();
  const navigate = useNavigate();
  const { data: lists, error, isFetching, refetch } = useDocumentsQuery(undefined, { refetchOnMountOrArgChange: true });
  const [createDocument, { isLoading: creating }] = useCreateDocumentMutation();
  const [actionError, setActionError] = useState('');
  const [search, setSearch] = useState('');
  const [dialog, setDialog] = useState<{ kind: DialogKind; doc: DocumentSummary } | null>(null);
  const open = (doc: DocumentSummary) => navigate(`/documents/${doc.id}`);
  async function create() {
    setActionError('');
    try { open(await createDocument().unwrap()); }
    catch (e) { setActionError(errorMessage(e)); }
  }
  const close = () => setDialog(null);

  const owned = list === 'owned';
  const columns: Column[] = [
    { label: 'Title' },
    ...(owned ? [] : [{ label: 'Owner', className: 'hidden w-44 sm:table-cell' }]),
    { label: 'Your access', className: 'hidden w-32 sm:table-cell' },
    { label: 'Last updated', className: 'hidden w-52 lg:table-cell' },
    ...(owned ? [{ label: 'Actions', className: 'w-16', hideLabel: true }] : []),
  ];
  const cards = useAppSelector((state) => state.documentsView) === 'cards';
  const menu = (d: DocumentSummary) => d.role === 'owner' && <RowMenu doc={d} onOpen={(kind) => setDialog({ kind, doc: d })} />;
  const canCreate = user.role !== 'viewer';
  const term = search.trim().toLowerCase();
  const docs = lists?.[list].filter((d) => d.title.toLowerCase().includes(term));

  return (
    <>
      <PageHeader title={owned ? 'My documents' : 'Shared with me'} description={owned ? 'Documents you own.' : 'Documents other people have given you access to.'}>
        {canCreate && (
          <>
            <ImportButton onImported={open} onError={setActionError} />
            <button type="button" className="btn btn-primary" disabled={creating} onClick={create}>
              <Plus size={16} aria-hidden />{creating ? 'Creating…' : 'New document'}
            </button>
          </>
        )}
      </PageHeader>
      <ErrorBanner message={actionError || (lists && error ? errorMessage(error) : '')} />
      <div className="mt-6 mb-4 flex flex-wrap items-center justify-between gap-3">
        <SearchBox label="Search by title" value={search} onChange={setSearch} /><ViewSwitch />
      </div>
      {cards && docs?.length ? (
        <CardGrid docs={docs} actions={menu}
          access={(d) => (owned ? ACCESS[d.role] : `${ACCESS[d.role]} · ${d.owner?.displayName ?? 'No owner'}`)} />
      ) : cards && !docs && (isFetching || !error) ? <CardGridSkeleton /> : (
      <div className="card overflow-hidden">
        {!docs ? (error && !isFetching
          ? <ErrorState title="Documents could not load" message={errorMessage(error)} onRetry={refetch} />
          : <DataTable columns={columns} loading />)
          : docs.length === 0 ? (
            term ? <EmptyState title={`No results for “${search.trim()}”`} message="Try a different title." />
              : !owned ? <EmptyState title="Nothing shared with you yet" message="Documents that others share with you will appear here." />
              : <EmptyState title="No documents yet" message={canCreate ? 'Create a new document, or import a TXT or Markdown file.' : 'Your access is view only. Ask an admin for Editor access to create documents.'} />
          ) : (
            <DataTable columns={columns} loading={false}>
              {docs.map((d) => (
                <tr key={d.id}>
                  <td><Link to={`/documents/${d.id}`} className="flex items-center gap-3 font-medium hover:text-brand hover:underline">
                    <FileText size={18} aria-hidden className="shrink-0 text-brand" /><span className="truncate">{d.title}</span></Link></td>
                  {!owned && <td className="hidden truncate text-ink-soft sm:table-cell">{d.owner?.displayName ?? 'No owner'}</td>}
                  <td className="hidden text-ink-soft sm:table-cell">{ACCESS[d.role]}</td>
                  <td className="hidden text-ink-soft lg:table-cell">{formatDate(d.updatedAt)}</td>
                  {owned && <td className="px-2 text-right">{menu(d)}</td>}
                </tr>
              ))}
            </DataTable>
          )}
      </div>
      )}
      {dialog?.kind === 'rename' && <RenameDialog doc={dialog.doc} onClose={close} />}
      {dialog?.kind === 'delete' && <DeleteDialog doc={dialog.doc} onClose={close} />}
      {dialog?.kind === 'share' && <ShareDialog documentId={dialog.doc.id} title={dialog.doc.title} owner={dialog.doc.owner} onClose={close} />}
    </>
  );
}
