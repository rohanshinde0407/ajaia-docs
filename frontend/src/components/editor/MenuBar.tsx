import { useRef, type ReactNode } from 'react';
import { Menubar } from 'radix-ui';
import { useEditorState, type Editor } from '@tiptap/react';
import { Check, ChevronRight } from 'lucide-react';
import * as f from './format';

const isMac = /Mac|iPhone|iPad/.test(navigator.userAgent);
const keys = (k: string) => (isMac ? k.replace('Mod+', '⌘').replace('Shift+', '⇧') : k.replace('Mod', 'Ctrl'));

function Item({ children, shortcut, checked, disabled, onSelect }: {
  children: ReactNode; shortcut?: string; checked?: boolean; disabled?: boolean; onSelect: () => void;
}) {
  const content = (
    <>
      <span className="w-4">{checked && <Check size={16} aria-hidden />}</span>
      <span className="flex-1">{children}</span>
      {shortcut && <span className="pl-6 text-xs text-ink-soft">{keys(shortcut)}</span>}
    </>
  );
  return checked === undefined
    ? <Menubar.Item className="menu-item" disabled={disabled} onSelect={onSelect}>{content}</Menubar.Item>
    : <Menubar.CheckboxItem className="menu-item" disabled={disabled} checked={checked} onSelect={onSelect}>{content}</Menubar.CheckboxItem>;
}
const Line = () => <Menubar.Separator className="my-1.5 h-px bg-line" />;
function Sub({ label, disabled, children }: { label: string; disabled?: boolean; children: ReactNode }) {
  return (
    <Menubar.Sub>
      <Menubar.SubTrigger className="menu-item" disabled={disabled}><span className="w-4" /><span className="flex-1">{label}</span><ChevronRight size={16} aria-hidden /></Menubar.SubTrigger>
      <Menubar.Portal><Menubar.SubContent className="menu" collisionPadding={8}>{children}</Menubar.SubContent></Menubar.Portal>
    </Menubar.Sub>
  );
}

export interface MenuActions {
  newDocument: () => void;
  rename: () => void;
  share: () => void;
  download: (kind: 'html' | 'txt') => void;
  link: () => void;
  wordCount: () => void;
  toggleOutline: () => void;
  toggleRuler: () => void;
}

export function MenuBar({ editor, canEdit, isOwner, outline, ruler, actions }: {
  editor: Editor; canEdit: boolean; isOwner: boolean; outline: boolean; ruler: boolean; actions: MenuActions;
}) {
  const s = useEditorState({
    editor,
    selector: ({ editor: e }) => ({ canUndo: e.can().undo(), canRedo: e.can().redo(), table: e.isActive('table') }),
  });
  const chain = () => editor.chain().focus();
  // Items that open a dialog or move focus themselves must not have it pulled back to the text.
  const keepFocus = useRef(false);
  const elsewhere = (run: () => void) => () => { keepFocus.current = true; run(); };

  const menu = (label: string, children: ReactNode) => (
    <Menubar.Menu>
      <Menubar.Trigger className="h-8 rounded-md px-2 text-sm font-medium hover:bg-mist data-[state=open]:bg-mist data-[state=open]:text-brand">{label}</Menubar.Trigger>
      <Menubar.Portal>
        <Menubar.Content className="menu min-w-64" align="start" sideOffset={4} collisionPadding={8}
          onCloseAutoFocus={(e) => {
            e.preventDefault();
            if (!keepFocus.current) editor.commands.focus();
            keepFocus.current = false;
          }}>{children}</Menubar.Content>
      </Menubar.Portal>
    </Menubar.Menu>
  );

  return (
    <Menubar.Root className="flex" aria-label="Document menu">
      {menu('File', <>
        <Item onSelect={elsewhere(actions.newDocument)}>New document</Item>
        {isOwner && <><Line /><Item onSelect={elsewhere(actions.rename)}>Rename</Item><Item onSelect={elsewhere(actions.share)}>Share</Item></>}
        <Line />
        <Sub label="Download">
          <Item onSelect={() => actions.download('html')}>Web page (.html)</Item>
          <Item onSelect={() => actions.download('txt')}>Plain text (.txt)</Item>
        </Sub>
        <Item shortcut="Mod+P" onSelect={() => setTimeout(() => window.print())}>Print</Item>
      </>)}
      {canEdit && menu('Edit', <>
        <Item shortcut="Mod+Z" disabled={!s.canUndo} onSelect={() => chain().undo().run()}>Undo</Item>
        <Item shortcut="Mod+Shift+Z" disabled={!s.canRedo} onSelect={() => chain().redo().run()}>Redo</Item>
        <Line />
        <Item shortcut="Mod+A" onSelect={() => chain().selectAll().run()}>Select all</Item>
      </>)}
      {menu('View', <>
        <Item checked={outline} onSelect={actions.toggleOutline}>Show document outline</Item>
        <Item checked={ruler} onSelect={actions.toggleRuler}>Show ruler</Item>
      </>)}
      {canEdit && menu('Insert', <>
        <Item shortcut="Mod+K" onSelect={elsewhere(actions.link)}>Link</Item>
        <Item disabled={s.table} onSelect={() => chain().insertTable({ rows: 3, cols: 3, withHeaderRow: false }).run()}>Table (3 × 3)</Item>
        <Item onSelect={() => chain().setHorizontalRule().run()}>Horizontal line</Item>
      </>)}
      {canEdit && menu('Format', <>
        <Sub label="Text">
          <Item shortcut="Mod+B" onSelect={() => chain().toggleBold().run()}>Bold</Item>
          <Item shortcut="Mod+I" onSelect={() => chain().toggleItalic().run()}>Italic</Item>
          <Item shortcut="Mod+U" onSelect={() => chain().toggleUnderline().run()}>Underline</Item>
          <Item shortcut="Mod+Shift+S" onSelect={() => chain().toggleStrike().run()}>Strikethrough</Item>
        </Sub>
        <Sub label="Paragraph styles">
          {f.STYLES.map((x) => <Item key={x.level} onSelect={() => f.applyStyle(editor, x.level)}><span className={x.preview}>{x.label}</span></Item>)}
          <Line /><Item onSelect={() => chain().toggleBlockquote().run()}>Quote</Item><Item onSelect={() => chain().toggleCodeBlock().run()}>Code block</Item>
        </Sub>
        <Sub label="Align">
          {(['Left', 'Center', 'Right', 'Justify'] as const).map((a) => <Item key={a} onSelect={() => chain().setTextAlign(a.toLowerCase()).run()}>{a}</Item>)}
        </Sub>
        <Sub label="Table" disabled={!s.table}>
          <Item onSelect={() => chain().addRowBefore().run()}>Insert row above</Item>
          <Item onSelect={() => chain().addRowAfter().run()}>Insert row below</Item>
          <Item onSelect={() => chain().addColumnBefore().run()}>Insert column left</Item>
          <Item onSelect={() => chain().addColumnAfter().run()}>Insert column right</Item>
          <Line />
          <Item onSelect={() => chain().deleteRow().run()}>Delete row</Item>
          <Item onSelect={() => chain().deleteColumn().run()}>Delete column</Item>
          <Item onSelect={() => chain().deleteTable().run()}>Delete table</Item>
        </Sub>
        <Line />
        <Item onSelect={() => f.clearFormatting(editor)}>Clear formatting</Item>
      </>)}
      {menu('Tools', <Item onSelect={elsewhere(actions.wordCount)}>Word count</Item>)}
    </Menubar.Root>
  );
}
