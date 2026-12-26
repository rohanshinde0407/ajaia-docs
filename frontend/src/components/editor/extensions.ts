import { TaskItem, TaskList } from '@tiptap/extension-list';
import { TableKit } from '@tiptap/extension-table';
import TextAlign from '@tiptap/extension-text-align';
import { TextStyleKit } from '@tiptap/extension-text-style';
import StarterKit from '@tiptap/starter-kit';

/** Same rule as the server, so a pasted link can never make a document unsaveable. */
export const isSafeUrl = (url: string) => /^(https?:\/\/|mailto:)/i.test(url);

export const EXTENSIONS = [
  StarterKit.configure({ link: { openOnClick: false, isAllowedUri: isSafeUrl } }),
  TextStyleKit,
  TextAlign.configure({ types: ['heading', 'paragraph'] }),
  TaskList,
  TaskItem.configure({ nested: true }),
  TableKit.configure({ table: { resizable: true } }),
];
