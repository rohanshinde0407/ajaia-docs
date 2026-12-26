import { useState, type FormEvent } from 'react';
import { useUser } from '../store';
import {
  errorMessage, useAddShareMutation, useRemoveShareMutation, useSharesQuery, useUpdateShareMutation, type Permission, type Person,
} from '../store/api';
import { Modal } from './Modal';
import { ShareListSkeleton } from './Skeleton';

function PermissionSelect({ label, value, disabled, onChange }: {
  label: string; value: Permission; disabled: boolean; onChange: (p: Permission) => void;
}) {
  return (
    <select aria-label={label} className="input w-28 shrink-0" value={value} disabled={disabled}
      onChange={(e) => onChange(e.target.value as Permission)}>
      <option value="viewer">Viewer</option>
      <option value="editor">Editor</option>
    </select>
  );
}

export function ShareDialog({ documentId, title, owner, onClose }: {
  documentId: string; title: string; owner: Person | null; onClose: () => void;
}) {
  const { user, profiles } = useUser();
  const { data: shares, error: loadError, isFetching, refetch } = useSharesQuery(documentId, { refetchOnMountOrArgChange: true });
  const [addShare, adding] = useAddShareMutation();
  const [updateShare, updating] = useUpdateShareMutation();
  const [removeShare, removing] = useRemoveShareMutation();
  const busy = adding.isLoading || updating.isLoading || removing.isLoading;
  const [email, setEmail] = useState('');
  const [permission, setPermission] = useState<Permission>('viewer');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  async function run(action: () => Promise<unknown>, done: string) {
    setError(''); setNotice('');
    try {
      await action();
      setNotice(done);
      return true;
    } catch (e) {
      setError(errorMessage(e));
      return false;
    }
  }

  async function invite(event: FormEvent) {
    event.preventDefault();
    if (await run(() => addShare({ id: documentId, email, permission }).unwrap(), `Shared with ${email.trim()}.`)) setEmail('');
  }

  return (
    <Modal title={`Share “${title}”`} onClose={onClose}>
      <form onSubmit={invite} className="flex flex-wrap gap-2">
        <input type="email" required autoFocus list="known-users" className="input min-w-40 flex-1"
          aria-label="Recipient email" placeholder="Email of a registered user"
          value={email} onChange={(e) => setEmail(e.target.value)} />
        <datalist id="known-users">
          {profiles.filter((p) => p.active && p.id !== owner?.id).map((p) => <option key={p.id} value={p.email}>{p.displayName}</option>)}
        </datalist>
        <PermissionSelect label="Permission" value={permission} disabled={busy} onChange={setPermission} />
        <button className="btn btn-primary" disabled={busy}>Share</button>
      </form>
      <div className="mt-2 min-h-5 text-sm">
        {error && <p role="alert" className="text-red-700">{error}</p>}
        <p role="status" className="text-brand-dark">{notice}</p>
      </div>

      <h3 className="mt-3 text-sm font-semibold">People with access</h3>
      <ul className="mt-1 divide-y divide-line">
        <li className="flex items-center justify-between gap-3 py-2.5 text-sm">
          <span className="min-w-0 truncate">{owner?.email ?? 'No owner'}{owner?.id === user.id && ' (you)'}</span><span className="text-ink-soft">Owner</span>
        </li>
        {shares?.map((s) => {
          const who = s.user?.email ?? 'Unknown user';
          return (
            <li key={s.id} className="flex items-center gap-2 py-2 text-sm">
              <span className="min-w-0 flex-1 truncate">{who}</span>
              <PermissionSelect label={`Permission for ${who}`} value={s.permission} disabled={busy}
                onChange={(p) => run(() => updateShare({ id: documentId, shareId: s.id, permission: p }).unwrap(), `${who} is now ${p === 'editor' ? 'an editor' : 'a viewer'}.`)} />
              <button type="button" className="btn" disabled={busy} aria-label={`Remove access for ${who}`}
                onClick={() => run(() => removeShare({ id: documentId, shareId: s.id }).unwrap(), `Removed ${who}.`)}>Remove</button>
            </li>
          );
        })}
      </ul>
      {!shares && isFetching && <ShareListSkeleton />}
      {loadError && !isFetching && (
        <div role="alert" className="flex items-center justify-between gap-3 py-2 text-sm text-red-700">
          <span>{errorMessage(loadError)}</span><button type="button" className="btn" onClick={refetch}>Try again</button>
        </div>
      )}
      {shares?.length === 0 && <p className="py-2 text-sm text-ink-soft">Not shared with anyone yet.</p>}
    </Modal>
  );
}
