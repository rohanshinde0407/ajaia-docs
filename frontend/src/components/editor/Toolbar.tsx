import { useEffect, useState, type ReactNode } from 'react';
import { DropdownMenu, Select } from 'radix-ui';
import { useEditorState, type Editor } from '@tiptap/react';
import {
  AlignCenter, AlignJustify, AlignLeft, AlignRight, Baseline, Bold, Check, ChevronDown, Highlighter, IndentDecrease,
  IndentIncrease, Italic, Link2, List, ListChecks, ListOrdered, Minus, Plus, Printer, Redo2, RemoveFormatting, Underline,
  Undo2, type LucideIcon,
} from 'lucide-react';
import { ColorPicker } from './ColorPicker';
import * as f from './format';

export const ZOOMS = [50, 75, 90, 100, 125, 150, 200];
const ALIGNS = [
  ['left', 'Left align', AlignLeft], ['center', 'Center align', AlignCenter],
  ['right', 'Right align', AlignRight], ['justify', 'Justify', AlignJustify],
] as const;

function ToolSelect({ label, value, text, width, options, onChange, onClosed }: {
  label: string; value: string; text: string; width: string;
  options: { value: string; content: ReactNode }[]; onChange: (value: string) => void; onClosed: () => void;
}) {
  return (
    <Select.Root value={value} onValueChange={onChange}>
      <Select.Trigger className={`tool justify-between px-2 ${width}`} aria-label={label} title={label}>
        <span className="truncate">{text}</span><ChevronDown size={14} aria-hidden />
      </Select.Trigger>
      <Select.Portal>
        <Select.Content position="popper" sideOffset={4} collisionPadding={8} className="menu min-w-36"
          onCloseAutoFocus={(e) => { e.preventDefault(); onClosed(); }}>
          <Select.Viewport>
            {options.map((o) => (
              <Select.Item key={o.value} value={o.value} className="menu-item h-auto min-h-8 py-1 pr-5">
                <span className="w-4"><Select.ItemIndicator><Check size={16} /></Select.ItemIndicator></span>
                <Select.ItemText>{o.content}</Select.ItemText>
              </Select.Item>
            ))}
          </Select.Viewport>
        </Select.Content>
      </Select.Portal>
    </Select.Root>
  );
}

function FontSize({ size, onChange }: { size: number; onChange: (size: number) => void }) {
  const [draft, setDraft] = useState(String(size));
  useEffect(() => setDraft(String(size)), [size]);
  const commit = () => {
    const next = Number(draft);
    if (next > 0 && next !== size) onChange(next);
    else setDraft(String(size));
  };
  const step = (by: number, label: string, icon: ReactNode) => (
    <button type="button" className="tool" aria-label={label} title={label} onMouseDown={(e) => e.preventDefault()}
      onClick={() => onChange(size + by)}>{icon}</button>
  );
  return (
    <div className="flex shrink-0 items-center gap-0.5">
      {step(-1, 'Decrease font size', <Minus size={16} aria-hidden />)}
      <input aria-label="Font size" inputMode="decimal" value={draft} onChange={(e) => setDraft(e.target.value)}
        onFocus={(e) => e.target.select()} onBlur={commit} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); commit(); } }}
        className="h-6 w-9 rounded border border-ink-soft/50 bg-white text-center text-sm" />
      {step(1, 'Increase font size', <Plus size={16} aria-hidden />)}
    </div>
  );
}

const Divider = () => <span className="mx-1 h-5 w-px shrink-0 bg-line" aria-hidden />;

export function Toolbar({ editor, zoom, onZoom, onLink }: {
  editor: Editor; zoom: number; onZoom: (zoom: number) => void; onLink: () => void;
}) {
  const s = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      canUndo: e.can().undo(), canRedo: e.can().redo(),
      level: f.currentLevel(e), font: f.currentFont(e), size: f.currentFontSize(e),
      bold: e.isActive('bold'), italic: e.isActive('italic'), underline: e.isActive('underline'), link: e.isActive('link'),
      color: e.getAttributes('textStyle').color as string | undefined,
      background: e.getAttributes('textStyle').backgroundColor as string | undefined,
      align: ALIGNS.find(([a]) => e.isActive({ textAlign: a }))?.[0] ?? 'left',
      task: e.isActive('taskList'), bullet: e.isActive('bulletList'), ordered: e.isActive('orderedList'),
      canIndent: f.canIndent(e), canOutdent: f.canOutdent(e),
    }),
  });
  const chain = () => editor.chain().focus();
  const refocus = () => { editor.commands.focus(); };
  const button = (label: string, Icon: LucideIcon, run: () => void, active?: boolean, disabled = false) => (
    <button type="button" className="tool" title={label} aria-label={label} aria-pressed={active} disabled={disabled}
      onMouseDown={(e) => e.preventDefault()} onClick={run}><Icon size={18} aria-hidden /></button>
  );
  const AlignIcon = ALIGNS.find(([a]) => a === s.align)![2];
  const fonts = f.FONTS.includes(s.font) ? f.FONTS : [s.font, ...f.FONTS];
  const style = f.STYLES.find((x) => x.level === s.level);

  return (
    <div role="toolbar" aria-label="Formatting" className="no-print flex max-w-full items-center gap-0.5 overflow-x-auto py-1 [scrollbar-width:thin]">
      {button('Undo', Undo2, () => chain().undo().run(), undefined, !s.canUndo)}
      {button('Redo', Redo2, () => chain().redo().run(), undefined, !s.canRedo)}
      {button('Print', Printer, () => window.print())}
      <ToolSelect label="Zoom" width="w-18" value={String(zoom)} text={`${zoom}%`} onClosed={refocus}
        onChange={(v) => onZoom(Number(v))} options={ZOOMS.map((z) => ({ value: String(z), content: `${z}%` }))} />
      <Divider />
      <ToolSelect label="Styles" width="w-30" value={String(s.level)} text={style?.label ?? `Heading ${s.level}`} onClosed={refocus}
        onChange={(v) => f.applyStyle(editor, Number(v) as f.StyleLevel)}
        options={f.STYLES.map((x) => ({ value: String(x.level), content: <span className={x.preview}>{x.label}</span> }))} />
      <Divider />
      <ToolSelect label="Font" width="w-28" value={s.font} text={s.font} onClosed={refocus}
        onChange={(v) => chain().setFontFamily(v).run()}
        options={fonts.map((x) => ({ value: x, content: <span style={{ fontFamily: x }}>{x}</span> }))} />
      <Divider />
      <FontSize size={s.size} onChange={(size) => f.setFontSize(editor, size)} />
      <Divider />
      {button('Bold', Bold, () => chain().toggleBold().run(), s.bold)}
      {button('Italic', Italic, () => chain().toggleItalic().run(), s.italic)}
      {button('Underline', Underline, () => chain().toggleUnderline().run(), s.underline)}
      <ColorPicker label="Text color" value={s.color ?? '#000000'} resetLabel="Default color" onClosed={refocus}
        onPick={(c) => (c ? chain().setColor(c) : chain().unsetColor()).run()}><Baseline size={16} aria-hidden /></ColorPicker>
      <ColorPicker label="Highlight color" value={s.background} resetLabel="None" onClosed={refocus}
        onPick={(c) => (c ? chain().setBackgroundColor(c) : chain().unsetBackgroundColor()).run()}><Highlighter size={16} aria-hidden /></ColorPicker>
      <Divider />
      {button('Insert link', Link2, onLink, s.link)}
      <Divider />
      <DropdownMenu.Root>
        <DropdownMenu.Trigger className="tool" aria-label="Align" title="Align"><AlignIcon size={18} aria-hidden /><ChevronDown size={14} aria-hidden /></DropdownMenu.Trigger>
        <DropdownMenu.Portal>
          <DropdownMenu.Content className="menu flex min-w-0 gap-1 px-2" sideOffset={4} loop
            onCloseAutoFocus={(e) => { e.preventDefault(); refocus(); }}>
            {ALIGNS.map(([a, label, Icon]) => (
              <DropdownMenu.Item key={a} aria-label={label} title={label} onSelect={() => chain().setTextAlign(a).run()}
                className={`tool cursor-pointer outline-none data-highlighted:bg-mist ${s.align === a ? 'bg-mist text-brand' : ''}`}><Icon size={18} aria-hidden /></DropdownMenu.Item>
            ))}
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </DropdownMenu.Root>
      {button('Checklist', ListChecks, () => chain().toggleTaskList().run(), s.task)}
      {button('Bulleted list', List, () => chain().toggleBulletList().run(), s.bullet)}
      {button('Numbered list', ListOrdered, () => chain().toggleOrderedList().run(), s.ordered)}
      {button('Decrease indent', IndentDecrease, () => f.outdent(editor), undefined, !s.canOutdent)}
      {button('Increase indent', IndentIncrease, () => f.indent(editor), undefined, !s.canIndent)}
      {button('Clear formatting', RemoveFormatting, () => f.clearFormatting(editor))}
    </div>
  );
}
