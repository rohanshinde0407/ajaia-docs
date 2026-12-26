import { useEditorState, type Editor } from '@tiptap/react';
import { PanelLeftClose } from 'lucide-react';

const INDENT = ['', 'pl-3', 'pl-6', 'pl-9', 'pl-12', 'pl-14', 'pl-16'];

export function Outline({ editor, onClose }: { editor: Editor; onClose: () => void }) {
  const headings = useEditorState({
    editor,
    selector: ({ editor: e }) => {
      const found: { level: number; text: string; pos: number }[] = [];
      e.state.doc.descendants((node, pos) => {
        if (node.type.name === 'heading' && node.textContent.trim()) found.push({ level: node.attrs.level, text: node.textContent, pos });
        return !node.isTextblock;
      });
      return found;
    },
  });
  function go(pos: number) {
    const el = editor.view.nodeDOM(pos);
    if (el instanceof HTMLElement) el.scrollIntoView({ block: 'center' });
    if (editor.isEditable) editor.chain().setTextSelection(pos + 1).focus(undefined, { scrollIntoView: false }).run();
  }
  return (
    <nav aria-label="Document outline" className="no-print hidden w-60 shrink-0 overflow-y-auto border-r border-line bg-white p-4 lg:block">
      <div className="flex items-center justify-between pl-3">
        <h2 className="text-sm font-semibold">Outline</h2>
        <button type="button" className="btn-icon" aria-label="Close outline" title="Close outline" onClick={onClose}><PanelLeftClose size={18} /></button>
      </div>
      {headings.length === 0
        ? <p className="mt-2 px-3 text-sm text-ink-soft">Headings you add to the document will appear here.</p>
        : <ul className="mt-1 text-sm">{headings.map((h) => (
            <li key={h.pos}><button type="button" onClick={() => go(h.pos)} className={`w-full truncate rounded-md py-1.5 pr-3 text-left text-ink-soft hover:bg-mist hover:text-brand ${INDENT[h.level]}`}>{h.text}</button></li>
          ))}</ul>}
    </nav>
  );
}
