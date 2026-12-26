// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { Provider } from 'react-redux';
import { App } from './App';
import { makeStore, signOut, startSession } from './store';
import { api, type Profile } from './store/api';

const rohan = { id: '1', displayName: 'Rohan Demo', email: 'rohan@example.test', role: 'editor', active: true };
const amit = { id: '2', displayName: 'Amit Demo', email: 'amit@example.test', role: 'editor', active: true };
const summary = (id: string, title: string, role: string) =>
  ({ id, title, role, owner: role === 'owner' ? rohan : amit, sourceName: null, createdAt: 1, updatedAt: 1 });
const content = { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Hello body' }] }] };

beforeEach(() => {
  location.hash = '';
  localStorage.clear();
  const routes: Record<string, unknown> = {
    '/api/auth/login': { token: 'test-token', user: rohan },
    '/api/auth/me': { user: rohan, people: [rohan, amit] },
    '/api/documents': { owned: [summary('10', 'Mine', 'owner')], shared: [summary('20', 'Theirs', 'viewer')] },
    '/api/documents/20': { ...summary('20', 'Theirs', 'viewer'), content },
  };
  vi.stubGlobal('fetch', vi.fn(async (url: string) =>
    new Response(JSON.stringify({ success: true, data: routes[url] }))));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

test('dashboard separates owned and shared documents, and search filters them', async () => {
  render(<Provider store={makeStore()}><App /></Provider>);
  await userEvent.type(screen.getByLabelText('Email'), rohan.email);
  await userEvent.type(screen.getByLabelText('Password'), 'anything');
  await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
  expect(await screen.findByRole('link', { name: 'Mine' })).toBeTruthy();
  expect(screen.queryByText('Theirs')).toBeNull();
  await userEvent.type(screen.getByRole('searchbox'), 'zzz');
  expect(screen.getByText('No results for “zzz”')).toBeTruthy();
  await userEvent.clear(screen.getByRole('searchbox'));
  expect(screen.queryByRole('link', { name: 'People' })).toBeNull(); // admin only
  await userEvent.click(screen.getByRole('link', { name: 'Shared with me' }));
  expect(await screen.findByText('View only · Amit Demo')).toBeTruthy(); // cards are the default
  await userEvent.click(screen.getByRole('button', { name: 'Table' }));
  expect(screen.getByRole('columnheader', { name: 'Owner' })).toBeTruthy();
  expect(localStorage.getItem('ajaia-documents-view')).toBe('table');
  expect(await screen.findByText('View only')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Actions for Theirs' })).toBeNull();

  await userEvent.click(screen.getByRole('link', { name: 'Theirs' }));
  expect(await screen.findByText('Hello body')).toBeTruthy();
  expect(screen.getByRole('textbox', { name: 'Document content' }).getAttribute('contenteditable')).toBe('false');
  expect(screen.queryByRole('toolbar')).toBeNull();
  expect(screen.queryByRole('button', { name: 'Share' })).toBeNull();
});

test('signing out or switching person clears everything cached for the previous one', async () => {
  const store = makeStore();
  const cached = () => api.endpoints.documents.select()(store.getState()).data;
  store.dispatch(startSession('a', rohan as Profile));
  for (const next of [() => store.dispatch(startSession('b', amit as Profile)), () => store.dispatch(signOut())]) {
    await store.dispatch(api.endpoints.me.initiate());
    await store.dispatch(api.endpoints.documents.initiate());
    expect(cached()).toBeTruthy();
    next();
    expect(cached()).toBeUndefined();
  }
  expect(localStorage.getItem('ajaia-session')).toBeNull();
  expect(fetch).toHaveBeenLastCalledWith('/api/auth/logout', expect.objectContaining({ headers: { 'X-Session': 'b' } }));
});

test('shows a skeleton while loading, then an error that can be retried', async () => {
  localStorage.setItem('ajaia-session', 'a');
  const online = globalThis.fetch;
  vi.stubGlobal('fetch', vi.fn(async (url: string) => { if (url.endsWith('/documents')) throw new Error('offline'); return online(url); }));
  render(<Provider store={makeStore()}><App /></Provider>);
  expect(screen.getByRole('status').textContent).toBe('Loading');
  expect(await screen.findByText('Documents could not load')).toBeTruthy();
  vi.stubGlobal('fetch', online);
  await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
  expect(await screen.findByRole('link', { name: 'Mine' })).toBeTruthy();
});
