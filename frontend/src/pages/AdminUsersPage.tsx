import { useState, type FormEvent } from 'react';
import { Navigate } from 'react-router-dom';
import { Switch } from 'radix-ui';
import { KeyRound, UserPlus } from 'lucide-react';
import { Modal } from '../components/Modal';
import { Avatar, EmptyState, ErrorBanner, PageHeader, ROLE_LABEL, SearchBox } from '../components/ui';
import { useUser } from '../store';
import {
  errorMessage, useCreateUserMutation, useMeQuery, useResetPasswordMutation, useUpdateUserMutation, type Profile, type WorkspaceRole,
} from '../store/api';

const ROLES: [WorkspaceRole, string][] = [
  ['admin', 'manages people and document access'],
  ['editor', 'creates, edits and shares documents'],
  ['viewer', 'only reads documents shared with them'],
];

function RoleSelect({ label, value, disabled, onChange }: {
  label: string; value: WorkspaceRole; disabled?: boolean; onChange: (role: WorkspaceRole) => void;
}) {
  return (
    <select aria-label={label} className="input disabled:opacity-60" value={value} disabled={disabled} onChange={(e) => onChange(e.target.value as WorkspaceRole)}>
      {ROLES.map(([role]) => <option key={role} value={role}>{ROLE_LABEL[role]}</option>)}
    </select>
  );
}

function AddPersonDialog({ onAdded, onClose }: { onAdded: (user: Profile, password: string) => void; onClose: () => void }) {
  const [displayName, setName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<WorkspaceRole>('editor');
  const [createUser, { isLoading, error }] = useCreateUserMutation();
  async function submit(e: FormEvent) {
    e.preventDefault();
    const { data } = await createUser({ displayName, email, role });
    if (data) onAdded(data.user, data.temporaryPassword);
  }
  return (
    <Modal title="Add person" onClose={onClose}>
      <form onSubmit={submit} className="space-y-4 text-sm">
        <label className="block"><span className="mb-1.5 block font-medium">Name</span>
          <input autoFocus required maxLength={100} className="input" value={displayName} onChange={(e) => setName(e.target.value)} /></label>
        <label className="block"><span className="mb-1.5 block font-medium">Email</span>
          <input type="email" required maxLength={255} className="input" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
        <div><span className="mb-1.5 block font-medium">Role</span>
          <RoleSelect label="Role" value={role} onChange={setRole} />
          <p className="mt-1.5 text-ink-soft">{ROLE_LABEL[role]} {ROLES.find(([r]) => r === role)![1]}.</p></div>
        {error && <p role="alert" className="text-red-700">{errorMessage(error)}</p>}
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" disabled={isLoading}>Add person</button>
        </div>
      </form>
    </Modal>
  );
}

function PasswordDialog({ name, password, onClose }: { name: string; password: string; onClose: () => void }) {
  return (
    <Modal title={`Temporary password for ${name}`} onClose={onClose}>
      <div className="space-y-4 text-sm">
        <p>Give this to {name} privately. It is shown only once. They can change it from their account menu.</p>
        <input readOnly aria-label="Temporary password" className="input font-mono" value={password} onFocus={(e) => e.currentTarget.select()} />
        <div className="flex justify-end"><button type="button" className="btn btn-primary" onClick={onClose}>Done</button></div>
      </div>
    </Modal>
  );
}

export function AdminUsersPage() {
  const { user, profiles } = useUser();
  const { isFetching } = useMeQuery();
  const [updateUser, updating] = useUpdateUserMutation();
  const [reset, { isLoading: isResetting }] = useResetPasswordMutation();
  const isBusy = (id: string) => updating.originalArgs?.id === id && (updating.isLoading || isFetching);
  const [search, setSearch] = useState('');
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [resetting, setResetting] = useState<Profile | null>(null);
  const [issued, setIssued] = useState<{ name: string; password: string } | null>(null);
  if (user.role !== 'admin') return <Navigate to="/" replace />;

  async function update(person: Profile, changes: { role?: WorkspaceRole; active?: boolean }, done: string) {
    setError(''); setNotice('');
    try { await updateUser({ id: person.id, ...changes }).unwrap(); setNotice(done); }
    catch (e) { setError(errorMessage(e)); }
  }
  async function resetPassword(person: Profile) {
    setError(''); setNotice('');
    try { setIssued({ name: person.displayName, password: (await reset(person.id).unwrap()).temporaryPassword }); }
    catch (e) { setError(errorMessage(e)); }
    finally { setResetting(null); }
  }
  const term = search.trim().toLowerCase();
  const people = profiles.filter((p) => `${p.displayName} ${p.email}`.toLowerCase().includes(term));

  return (
    <>
      <PageHeader title="People" description="Choose who can use Ajaia Docs and what they can do.">
        <button type="button" className="btn btn-primary" onClick={() => setAdding(true)}><UserPlus size={16} aria-hidden />Add person</button>
      </PageHeader>
      <dl className="mt-6 grid gap-3 sm:grid-cols-3">
        {ROLES.map(([role, text]) => (
          <div key={role} className="card px-4 py-3"><dt className="text-sm font-semibold">{ROLE_LABEL[role]}</dt><dd className="text-sm text-ink-soft first-letter:uppercase">{text}</dd></div>
        ))}
      </dl>
      <ErrorBanner message={error} />
      <div className="mt-6 mb-3 flex flex-wrap items-center justify-between gap-3">
        <SearchBox label="Search people" value={search} onChange={setSearch} />
        <p role="status" className="text-sm text-brand">{notice}</p>
      </div>
      <div className="card overflow-hidden">
        {people.length === 0 ? <EmptyState title="No one found" message="Try a different name or email." /> : (
          <table className="data-table">
            <thead><tr><th>Person</th><th className="w-28 sm:w-44">Role</th><th className="w-20 sm:w-36">Access</th><th className="w-14"><span className="sr-only">Password</span></th></tr></thead>
            <tbody>
              {people.map((p) => {
                const self = p.id === user.id;
                return (
                  <tr key={p.id}>
                    <td><div className="flex items-center gap-3">
                      <span className="hidden sm:block"><Avatar person={p} /></span>
                      <div className="min-w-0"><p className="truncate font-medium">{p.displayName}{self && ' (you)'}</p><p className="truncate text-ink-soft">{p.email}</p></div>
                    </div></td>
                    <td><RoleSelect label={`Role for ${p.displayName}`} value={p.role} disabled={self || isBusy(p.id)}
                      onChange={(role) => update(p, { role }, `${p.displayName}’s role is now ${ROLE_LABEL[role]}.`)} /></td>
                    <td><div className="flex items-center gap-2.5">
                      <Switch.Root aria-label={`Access for ${p.displayName}`} checked={p.active} disabled={self || isBusy(p.id)}
                        onCheckedChange={(active) => update(p, { active }, `${p.displayName}’s access is ${active ? 'on' : 'off'}.`)}
                        className="h-5.5 w-10 shrink-0 rounded-full bg-ink-soft/60 p-0.5 disabled:opacity-60 data-[state=checked]:bg-brand">
                        <Switch.Thumb className="block size-4.5 rounded-full bg-white transition-transform data-[state=checked]:translate-x-4.5" />
                      </Switch.Root>
                      <span className="hidden sm:inline">{p.active ? 'On' : 'Blocked'}</span>
                    </div></td>
                    <td className="px-2 text-right">{!self && <button type="button" className="btn-icon" aria-label={`Reset password for ${p.displayName}`} title="Reset password" disabled={isBusy(p.id)} onClick={() => setResetting(p)}><KeyRound size={18} /></button>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
      {resetting && (
        <Modal title={`Reset password for ${resetting.displayName}?`} onClose={() => setResetting(null)}>
          <p className="text-sm">Their current password will stop working and they will be signed out everywhere.</p>
          <div className="mt-5 flex justify-end gap-2">
            <button type="button" className="btn" onClick={() => setResetting(null)}>Cancel</button>
            <button type="button" className="btn btn-primary" disabled={isResetting} onClick={() => resetPassword(resetting)}>Reset password</button>
          </div>
        </Modal>
      )}
      {issued && <PasswordDialog {...issued} onClose={() => setIssued(null)} />}
      {adding && <AddPersonDialog onClose={() => setAdding(false)} onAdded={(added, password) => { setAdding(false); setIssued({ name: added.displayName, password }); setNotice(`Added ${added.displayName}.`); }} />}
    </>
  );
}
