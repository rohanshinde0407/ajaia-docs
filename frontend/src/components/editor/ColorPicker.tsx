import { useState, type ReactNode } from 'react';
import { Popover } from 'radix-ui';

// Rows: greys, pure colours, then three tints/shades of each colour.
const COLORS = [
  '#000000', '#434343', '#666666', '#999999', '#b7b7b7', '#cccccc', '#d9d9d9', '#efefef', '#f3f3f3', '#ffffff',
  '#980000', '#ff0000', '#ff9900', '#ffff00', '#00ff00', '#00ffff', '#4a86e8', '#0000ff', '#9900ff', '#ff00ff',
  '#e6b8af', '#f4cccc', '#fce5cd', '#fff2cc', '#d9ead3', '#d0e0e3', '#c9daf8', '#cfe2f3', '#d9d2e9', '#ead1dc',
  '#cc4125', '#e06666', '#f6b26b', '#ffd966', '#93c47d', '#76a5af', '#6d9eeb', '#6fa8dc', '#8e7cc3', '#c27ba0',
  '#85200c', '#990000', '#b45f06', '#bf9000', '#38761d', '#134f5c', '#1155cc', '#0b5394', '#351c75', '#741b47',
];

export function ColorPicker({ label, value, resetLabel, onPick, onClosed, children }: {
  label: string; value?: string; resetLabel: string; onPick: (color: string | null) => void; onClosed: () => void; children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const pick = (color: string | null) => { onPick(color); setOpen(false); };
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger className="tool flex-col gap-0" aria-label={label} title={label}>
        {children}
        <span aria-hidden className="h-1 w-4 border border-stone-400/50" style={{ background: value ?? 'transparent' }} />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content className="menu min-w-0 p-3" sideOffset={4} collisionPadding={8} aria-label={label}
          onCloseAutoFocus={(e) => { e.preventDefault(); onClosed(); }}>
          <button type="button" className="mb-2 h-8 w-full rounded px-2 text-left hover:bg-mist" onClick={() => pick(null)}>{resetLabel}</button>
          <div className="grid grid-cols-10 gap-1">
            {COLORS.map((c) => (
              <button key={c} type="button" aria-label={c} title={c} aria-pressed={value === c} onClick={() => pick(c)}
                className="size-5 rounded-full border border-stone-300 hover:scale-115 aria-pressed:ring-2 aria-pressed:ring-brand" style={{ background: c }} />
            ))}
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
