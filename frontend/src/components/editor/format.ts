import type { Editor } from '@tiptap/react';

export const FONTS = ['Arial', 'Courier New', 'Georgia', 'Tahoma', 'Times New Roman', 'Trebuchet MS', 'Verdana'];
export const STYLES = [
  { label: 'Normal text', level: 0, preview: 'text-[11pt]' },
  { label: 'Heading 1', level: 1, preview: 'text-[18pt]' },
  { label: 'Heading 2', level: 2, preview: 'text-[15pt]' },
  { label: 'Heading 3', level: 3, preview: 'text-[13pt] text-[#434343]' },
  { label: 'Heading 4', level: 4, preview: 'text-[12pt] text-[#666]' },
] as const;
export type StyleLevel = (typeof STYLES)[number]['level'];
const DEFAULT_SIZES: Record<number, number> = { 0: 11, 1: 20, 2: 16, 3: 14 };

export function applyStyle(editor: Editor, level: StyleLevel) {
  const chain = editor.chain().focus();
  if (level === 0) chain.setParagraph().run();
  else chain.setHeading({ level }).run();
}

export const currentLevel = (editor: Editor): number =>
  editor.isActive('heading') ? editor.getAttributes('heading').level : 0;

/** Font size at the cursor in points, falling back to the paragraph style's own size. */
export function currentFontSize(editor: Editor): number {
  const match = /^([\d.]+)(pt|px)$/.exec(editor.getAttributes('textStyle').fontSize ?? '');
  if (match) return Math.round(Number(match[1]) * (match[2] === 'px' ? 0.75 : 1) * 10) / 10;
  return DEFAULT_SIZES[currentLevel(editor)] ?? 12;
}

export const setFontSize = (editor: Editor, size: number) =>
  editor.chain().focus().setFontSize(`${Math.min(400, Math.max(1, size))}pt`).run();

export const currentFont = (editor: Editor): string =>
  (editor.getAttributes('textStyle').fontFamily ?? 'Arial').split(',')[0].replace(/["']/g, '').trim();

export const clearFormatting = (editor: Editor) =>
  editor.chain().focus().unsetAllMarks().unsetTextAlign().run();

const listItem = (editor: Editor) => (editor.isActive('taskItem') ? 'taskItem' : 'listItem');
export const canIndent = (editor: Editor) => editor.can().sinkListItem(listItem(editor));
export const canOutdent = (editor: Editor) => editor.can().liftListItem(listItem(editor));
export const indent = (editor: Editor) => editor.chain().focus().sinkListItem(listItem(editor)).run();
export const outdent = (editor: Editor) => editor.chain().focus().liftListItem(listItem(editor)).run();
