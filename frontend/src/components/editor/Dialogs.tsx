import { useState, type FormEvent } from 'react';
import type { Editor } from '@tiptap/react';
import { Modal } from '../Modal';
import { isSafeUrl } from './extensions';

export function LinkDialog({ editor, onClose }: { editor: Editor; onClose: () => void }) {
  const existing: string = editor.getAttributes('link').href ?? '';
  const [url, setUrl] = useState(existing);
  const [error, setError] = useState('');
  const finish = (run: () => void) => { onClose(); setTimeout(run); }; // after the dialog has released focus

  function submit(e: FormEvent) {
    e.preventDefault();
    const text = url.trim();
    const href = /^[a-z][a-z\d+.-]*:/i.test(text) ? text : `https://${text}`;
    if (!text || !isSafeUrl(href) || /\s/.test(href)) return setError('Enter a web address or a mailto: link.');
    finish(() => {
      const chain = editor.chain().focus();
      if (editor.state.selection.empty && !existing) {
        chain.insertContent({ type: 'text', text, marks: [{ type: 'link', attrs: { href } }] }).run();
      } else chain.extendMarkRange('link').setLink({ href }).run();
    });
  }
  return (
    <Modal title={existing ? 'Edit link' : 'Insert link'} onClose={onClose}>
      <form onSubmit={submit}>
        <input autoFocus className="input" aria-label="Link address" placeholder="example.com" value={url} onChange={(e) => setUrl(e.target.value)} />
        {error && <p role="alert" className="mt-2 text-sm text-red-700">{error}</p>}
        <div className="mt-5 flex justify-end gap-2">
          {existing && <button type="button" className="btn mr-auto" onClick={() => finish(() => editor.chain().focus().extendMarkRange('link').unsetLink().run())}>Remove link</button>}
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary">Apply</button>
        </div>
      </form>
    </Modal>
  );
}

export function WordCountDialog({ editor, onClose }: { editor: Editor; onClose: () => void }) {
  const text = editor.getText({ blockSeparator: '\n' });
  const rows = [
    ['Words', text.split(/\s+/).filter(Boolean).length],
    ['Characters', text.replace(/\n/g, '').length],
    ['Characters excluding spaces', text.replace(/\s/g, '').length],
  ] as const;
  return (
    <Modal title="Word count" onClose={onClose}>
      <dl className="divide-y divide-line">
        {rows.map(([label, n]) => <div key={label} className="flex justify-between py-2.5"><dt>{label}</dt><dd className="tabular-nums">{n.toLocaleString()}</dd></div>)}
      </dl>
    </Modal>
  );
}
