import { createSlice, type PayloadAction } from '@reduxjs/toolkit';

export type DocumentsView = 'cards' | 'table';

/** Whether document lists show as cards or a table. The store remembers it in this browser. */
const documentsView = createSlice({
  name: 'documentsView',
  initialState: 'cards' as DocumentsView,
  reducers: { documentsViewChanged: (_, action: PayloadAction<DocumentsView>) => action.payload },
});

export const { documentsViewChanged } = documentsView.actions;
export const documentsViewReducer = documentsView.reducer;
