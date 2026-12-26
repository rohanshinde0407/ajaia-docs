import { createApi, type BaseQueryFn } from '@reduxjs/toolkit/query/react';
import type { JSONContent } from '@tiptap/react';
import { sessionEnded, type SessionState } from './session';

export type Permission = 'viewer' | 'editor';
export type Role = 'owner' | Permission;
export type WorkspaceRole = 'admin' | Permission;
export interface Person { id: string; displayName: string; email: string }
export interface Profile extends Person { role: WorkspaceRole; active: boolean }
export interface DocumentSummary {
  id: string;
  title: string;
  owner: Person | null;
  role: Role;
  sourceName: string | null;
  createdAt: number;
  updatedAt: number;
}
export interface DocumentLists { owned: DocumentSummary[]; shared: DocumentSummary[] }
export interface DocumentDetail extends DocumentSummary { content: JSONContent }
export interface Share { id: string; permission: Permission; user: Person | null }

export interface ApiError { status: number; message: string }
export interface Me { user: Profile; people: Profile[] }
interface Request { path: string; method?: string; body?: unknown; token?: string }

const BASE = import.meta.env.VITE_CATALYST_FUNCTION_BASE_URL || '/api';

const baseQuery: BaseQueryFn<Request, unknown, ApiError> = async ({ path, method = 'GET', body, token: override }, { dispatch, getState }) => {
  const currentToken = () => (getState() as { session: SessionState }).session.token;
  const token = override ?? currentToken();
  let res: Response;
  try {
    res = await fetch(BASE + path, {
      method,
      headers: {
        ...(body !== undefined && { 'Content-Type': 'application/json' }),
        ...(token && { 'X-Session': token }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    return { error: { status: 0, message: 'Could not reach the server. Check your connection and try again.' } };
  }
  const json = await res.json().catch(() => null);
  if (res.ok && json?.success) return { data: json.data };
  // A late answer for an older session must not end the current one.
  if (json?.error?.code === 'NO_SESSION' && token && token === currentToken()) dispatch(sessionEnded());
  return { error: { status: res.status, message: json?.error?.message ?? 'Something went wrong. Please try again.' } };
};

const doc = (id: string) => `/documents/${encodeURIComponent(id)}`;

export const api = createApi({
  baseQuery,
  tagTypes: ['People', 'Documents', 'Shares'],
  endpoints: (build) => ({
    login: build.mutation<{ token: string; user: Profile }, { email: string; password: string }>({
      query: (body) => ({ method: 'POST', path: '/auth/login', body }),
    }),
    logout: build.mutation<null, string>({ query: (token) => ({ method: 'POST', path: '/auth/logout', token }) }),
    changePassword: build.mutation<{ token: string }, { currentPassword: string; newPassword: string }>({
      query: (body) => ({ method: 'POST', path: '/auth/password', body }),
    }),
    me: build.query<Me, void>({
      query: () => ({ path: '/auth/me' }),
      providesTags: ['People'],
    }),

    documents: build.query<DocumentLists, void>({
      query: () => ({ path: '/documents' }),
      providesTags: ['Documents'],
    }),
    // Never cached: the editor must always start from the latest saved content.
    document: build.query<DocumentDetail, string>({ query: (id) => ({ path: doc(id) }), keepUnusedDataFor: 0 }),
    createDocument: build.mutation<DocumentSummary, void>({
      query: () => ({ method: 'POST', path: '/documents', body: {} }),
      invalidatesTags: ['Documents'],
    }),
    importDocument: build.mutation<DocumentSummary, { fileName: string; text: string }>({
      query: (body) => ({ method: 'POST', path: '/import', body }),
      invalidatesTags: ['Documents'],
    }),
    updateDocument: build.mutation<DocumentSummary, { id: string; title?: string; content?: JSONContent }>({
      query: ({ id, ...body }) => ({ method: 'PATCH', path: doc(id), body }),
      invalidatesTags: ['Documents'],
    }),
    deleteDocument: build.mutation<{ id: string }, string>({
      query: (id) => ({ method: 'DELETE', path: doc(id) }),
      invalidatesTags: ['Documents'],
    }),

    shares: build.query<Share[], string>({
      query: (id) => ({ path: `${doc(id)}/shares` }),
      providesTags: (_, __, id) => [{ type: 'Shares', id }],
    }),
    addShare: build.mutation<Share, { id: string; email: string; permission: Permission }>({
      query: ({ id, ...body }) => ({ method: 'POST', path: `${doc(id)}/shares`, body }),
      invalidatesTags: (_, __, { id }) => [{ type: 'Shares', id }],
    }),
    updateShare: build.mutation<Share, { id: string; shareId: string; permission: Permission }>({
      query: ({ id, shareId, permission }) => ({ method: 'PATCH', path: `${doc(id)}/shares/${shareId}`, body: { permission } }),
      invalidatesTags: (_, __, { id }) => [{ type: 'Shares', id }],
    }),
    removeShare: build.mutation<{ id: string }, { id: string; shareId: string }>({
      query: ({ id, shareId }) => ({ method: 'DELETE', path: `${doc(id)}/shares/${shareId}` }),
      invalidatesTags: (_, __, { id }) => [{ type: 'Shares', id }],
    }),

    allDocuments: build.query<DocumentSummary[], void>({
      query: () => ({ path: '/admin/documents' }),
      providesTags: ['Documents'],
    }),
    createUser: build.mutation<{ user: Profile; temporaryPassword: string }, { displayName: string; email: string; role: WorkspaceRole }>({
      query: (body) => ({ method: 'POST', path: '/admin/users', body }),
      invalidatesTags: ['People'],
    }),
    updateUser: build.mutation<Profile, { id: string; role?: WorkspaceRole; active?: boolean }>({
      query: ({ id, ...body }) => ({ method: 'PATCH', path: `/admin/users/${id}`, body }),
      invalidatesTags: ['People'],
    }),
    resetPassword: build.mutation<{ temporaryPassword: string }, string>({
      query: (id) => ({ method: 'POST', path: `/admin/users/${id}/password` }),
    }),
  }),
});

export const {
  useLoginMutation, useChangePasswordMutation, useMeQuery,
  useDocumentsQuery, useDocumentQuery, useCreateDocumentMutation, useImportDocumentMutation,
  useUpdateDocumentMutation, useDeleteDocumentMutation,
  useSharesQuery, useAddShareMutation, useUpdateShareMutation, useRemoveShareMutation,
  useAllDocumentsQuery, useCreateUserMutation, useUpdateUserMutation, useResetPasswordMutation,
} = api;

export const errorMessage = (e: unknown) =>
  (e as { message?: string } | undefined)?.message || 'Something went wrong. Please try again.';
