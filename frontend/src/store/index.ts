import { configureStore } from '@reduxjs/toolkit';
import { createContext, useContext } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { api, type Me, type Profile } from './api';
import { documentsViewReducer, type DocumentsView } from './documentsView';
import { editorViewReducer } from './editorView';
import { sessionReducer, signedIn, signedOut } from './session';

// Only the session token and one display choice are kept in the browser, never documents.
const TOKEN_KEY = 'ajaia-session';
const VIEW_KEY = 'ajaia-documents-view';

export function makeStore() {
  const store = configureStore({
    reducer: { [api.reducerPath]: api.reducer, session: sessionReducer, editorView: editorViewReducer, documentsView: documentsViewReducer },
    middleware: (defaults) => defaults().concat(api.middleware),
    preloadedState: {
      session: { token: localStorage.getItem(TOKEN_KEY), ended: false },
      documentsView: (localStorage.getItem(VIEW_KEY) === 'table' ? 'table' : 'cards') as DocumentsView,
    },
    devTools: import.meta.env.DEV,
  });
  let saved = store.getState();
  store.subscribe(() => {
    const previous = saved;
    saved = store.getState();
    const { session: { token }, documentsView } = saved;
    if (documentsView !== previous.documentsView) localStorage.setItem(VIEW_KEY, documentsView);
    if (token === previous.session.token) return;
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  });
  return store;
}

export type AppStore = ReturnType<typeof makeStore>;
export type RootState = ReturnType<AppStore['getState']>;
export type AppDispatch = AppStore['dispatch'];
export const useAppDispatch = useDispatch.withTypes<AppDispatch>();
export const useAppSelector = useSelector.withTypes<RootState>();

/**
 * App passes the loaded `me` result down to the pages. Reading it from the store in each page would fail at
 * sign-out, when the store is cleared just before the pages are removed.
 */
export const MeContext = createContext<Me | null>(null);

/** The signed-in user and everyone in the workspace. */
export function useUser() {
  const me = useContext(MeContext);
  if (!me) throw new Error('useUser must be used after sign-in');
  return { user: me.user, profiles: me.people };
}

export const startSession = (token: string, user: Profile) => (dispatch: AppDispatch, getState: () => RootState) => {
  const previous = api.endpoints.me.select()(getState()).data?.user;
  dispatch(signedIn(token));
  // Nothing cached for one person may be shown to another.
  if (previous?.id !== user.id) dispatch(api.util.resetApiState());
  else dispatch(api.util.invalidateTags(['People', 'Documents', 'Shares']));
};

export const signOut = () => (dispatch: AppDispatch, getState: () => RootState) => {
  const { token } = getState().session;
  dispatch(signedOut());
  dispatch(api.util.resetApiState());
  if (token) dispatch(api.endpoints.logout.initiate(token)); // Signed out here even if this cannot reach the server.
  location.hash = '';
};
