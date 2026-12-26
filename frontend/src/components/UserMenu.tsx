import { useState, type FormEvent } from 'react';
import { DropdownMenu } from 'radix-ui';
import { ChevronsUpDown, KeyRound, LogOut } from 'lucide-react';
import { signOut, useAppDispatch, useUser } from '../store';
import { errorMessage, useChangePasswordMutation } from '../store/api';
import { signedIn } from '../store/session';
import { Modal } from './Modal';
import { Avatar, ROLE_LABEL } from './ui';

function ChangePasswordDialog({ onClose }: { onClose: () => void }) {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const dispatch = useAppDispatch();
  const [changePassword, { isLoading, isSuccess, error }] = useChangePasswordMutation();
  async function submit(e: FormEvent) {
    e.preventDefault();
    const { data } = await changePassword({ currentPassword: current, newPassword: next });
    if (data) dispatch(signedIn(data.token));
  }
  return (
    <Modal title="Change password" onClose={onClose}>
      {isSuccess ? (
        <div className="text-sm">
          <p role="status">Your password was changed. Other devices have been signed out.</p>
          <div className="mt-5 flex justify-end"><button type="button" className="btn btn-primary" onClick={onClose}>Done</button></div>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4 text-sm">
          <label className="block"><span className="mb-1.5 block font-medium">Current password</span>
            <input type="password" autoFocus required autoComplete="current-password" className="input" value={current} onChange={(e) => setCurrent(e.target.value)} /></label>
          <label className="block"><span className="mb-1.5 block font-medium">New password (at least 10 characters)</span>
            <input type="password" required minLength={10} maxLength={200} autoComplete="new-password" className="input" value={next} onChange={(e) => setNext(e.target.value)} /></label>
          {error && <p role="alert" className="text-red-700">{errorMessage(error)}</p>}
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" className="btn" onClick={onClose}>Cancel</button>
            <button className="btn btn-primary" disabled={isLoading}>Change password</button>
          </div>
        </form>
      )}
    </Modal>
  );
}

export function UserMenu() {
  const { user } = useUser();
  const dispatch = useAppDispatch();
  const [changing, setChanging] = useState(false);
  return (
    <>
      <DropdownMenu.Root>
        <DropdownMenu.Trigger aria-label={`Account: ${user.displayName}`} className="flex items-center gap-3 rounded-lg p-1.5 text-left hover:bg-white/10 md:w-full">
          <Avatar person={user} />
          <span className="hidden min-w-0 flex-1 md:block">
            <span className="block truncate text-sm font-semibold">{user.displayName}</span>
            <span className="block text-xs text-white/80">{ROLE_LABEL[user.role]}</span>
          </span>
          <ChevronsUpDown size={16} aria-hidden className="hidden md:block" />
        </DropdownMenu.Trigger>
        <DropdownMenu.Portal>
          <DropdownMenu.Content className="menu" align="end" sideOffset={6}>
            <p className="truncate px-2.5 py-1.5 text-ink-soft">{user.email}</p>
            <DropdownMenu.Item className="menu-item" onSelect={() => setChanging(true)}><KeyRound size={16} aria-hidden />Change password</DropdownMenu.Item>
            <DropdownMenu.Item className="menu-item" onSelect={() => dispatch(signOut())}><LogOut size={16} aria-hidden />Sign out</DropdownMenu.Item>
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </DropdownMenu.Root>
      {changing && <ChangePasswordDialog onClose={() => setChanging(false)} />}
    </>
  );
}
