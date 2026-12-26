import { useRef } from 'react';
import { Upload } from 'lucide-react';
import { errorMessage, useImportDocumentMutation, type DocumentSummary } from '../store/api';

const MAX_BYTES = 2 * 1024 * 1024;

export function ImportButton({ onImported, onError }: {
  onImported: (doc: DocumentSummary) => void; onError: (message: string) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [importDocument, { isLoading }] = useImportDocumentMutation();

  async function importFile(file: File) {
    onError('');
    if (!/\.(txt|md)$/i.test(file.name)) return onError('This file type is not supported. Upload a TXT or Markdown file.');
    if (file.size > MAX_BYTES) return onError('This file is too large. The limit is 2 MB.');
    try {
      onImported(await importDocument({ fileName: file.name, text: await file.text() }).unwrap());
    } catch (e) {
      onError(errorMessage(e));
    }
  }

  return (
    <>
      <input ref={input} type="file" accept=".txt,.md" hidden data-testid="import-input"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = ''; // lets the same file be chosen again
          if (file) importFile(file);
        }} />
      <button type="button" className="btn" disabled={isLoading} title="TXT or Markdown, up to 2 MB" onClick={() => input.current?.click()}>
        <Upload size={16} aria-hidden /> {isLoading ? 'Importing…' : 'Import file'}
      </button>
    </>
  );
}
