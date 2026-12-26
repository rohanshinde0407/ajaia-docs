import { createSlice, type PayloadAction } from '@reduxjs/toolkit';

export interface SessionState {
  token: string | null;
  /** The server ended the session. The open page stays mounted so unsaved edits are not lost. */
  ended: boolean;
}

const session = createSlice({
  name: 'session',
  initialState: { token: null, ended: false } as SessionState,
  reducers: {
    signedIn: (_, action: PayloadAction<string>) => ({ token: action.payload, ended: false }),
    signedOut: () => ({ token: null, ended: false }),
    sessionEnded: () => ({ token: null, ended: true }),
  },
});

export const { signedIn, signedOut, sessionEnded } = session.actions;
export const sessionReducer = session.reducer;
