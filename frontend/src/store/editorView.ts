import { createSlice, type PayloadAction } from '@reduxjs/toolkit';

/** How the editor is laid out. Shared so the choice carries over from one document to the next. */
const initialState = { outline: true, ruler: false, zoom: 100 };

const editorView = createSlice({
  name: 'editorView',
  initialState,
  reducers: {
    outlineToggled: (view) => { view.outline = !view.outline; },
    rulerToggled: (view) => { view.ruler = !view.ruler; },
    zoomChanged: (view, action: PayloadAction<number>) => { view.zoom = action.payload; },
  },
});

export const { outlineToggled, rulerToggled, zoomChanged } = editorView.actions;
export const editorViewReducer = editorView.reducer;
