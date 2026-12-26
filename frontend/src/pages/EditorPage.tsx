import { useEffect, useRef, useState } from 'react';
import { Link, useBlocker, useNavigate, useParams } from 'react-router-dom';
import { EditorContent, useEditor } from '@tiptap/react';
import { ArrowLeft, CircleAlert, CloudCheck, CloudUpload, PanelLeftOpen, UserPlus } from 'lucide-react';
import { Avatar } from '../components/ui';
import { ErrorState } from '../components/ErrorState';
import { Modal } from '../components/Modal';
import { EditorSkeleton } from '../components/Skeleton';
import { ShareDialog } from '../components/ShareDialog';
import { LinkDialog, WordCountDialog } from '../components/editor/Dialogs';
import { EXTENSIONS } from '../components/editor/extensions';
import { MenuBar } from '../components/editor/MenuBar';
import { Outline } from '../components/editor/Outline';
import { Ruler } from '../components/editor/Ruler';
import { Toolbar } from '../components/editor/Toolbar';
import { createAutosave, type SaveStatus } from '../services/autosave';
import { useAppDispatch, useAppSelector, useUser } from '../store';
import {
  errorMessage, useCreateDocumentMutation, useDocumentQuery, useUpdateDocumentMutation, type ApiError, type DocumentDetail,
} from '../store/api';
import { outlineToggled, rulerToggled, zoomChanged } from '../store/editorView';

const STATUS_TEXT: Record<SaveStatus, string> = {
  saved: 'Saved', unsaved: 'Unsaved changes', saving: 'Saving…', error: 'Not saved',
};

export function EditorPage() {
  const { id = '' } = useParams();
  const { data: doc, error, isFetching, refetch } = useDocumentQuery(id, { refetchOnMountOrArgChange: true });

  if (isFetching) return <EditorSkeleton />;
  if (doc) return <DocumentEditor key={doc.id} doc={doc} />;
  const missing = (error as ApiError | undefined)?.status === 404;
  return (
    <ErrorState title={missing ? 'Document unavailable' : 'This document could not load'} message={errorMessage(error)}
      onRetry={missing ? undefined : refetch}>
      <Link to="/" className="btn">Back to documents</Link>
    </ErrorState>
  );
}

function DocumentEditor({ doc }: { doc: DocumentDetail }) {
  const { user } = useUser();
  const dispatch = useAppDispatch();
  const [updateDocument] = useUpdateDocumentMutation();
  const [createDocument] = useCreateDocumentMutation();
  const canEdit = doc.role !== 'viewer';
  const isOwner = doc.role === 'owner';
  const [status, setStatus] = useState<SaveStatus>('saved');
  const [saveError, setSaveError] = useState('');
  const navigate = useNavigate();
  const [dialog, setDialog] = useState<'share' | 'link' | 'words' | null>(null);
  const { outline, ruler, zoom } = useAppSelector((state) => state.editorView);
  const [actionError, setActionError] = useState('');
  const titleInput = useRef<HTMLInputElement>(null);
  const [savedTitle, setSavedTitle] = useState(doc.title);
  const [title, setTitle] = useState(doc.title);
  const [titleError, setTitleError] = useState('');
  const discard = useRef(false);

  const [autosave] = useState(() => createAutosave(
    (content: DocumentDetail['content']) => updateDocument({ id: doc.id, content }).unwrap(),
    (next, e) => { setStatus(next); setSaveError(e ? errorMessage(e) : ''); },
    doc.content,
  ));

  const editor = useEditor({
    extensions: EXTENSIONS,
    content: doc.content,
    editable: canEdit,
    editorProps: { attributes: { class: 'doc-content', role: 'textbox', 'aria-multiline': 'true', 'aria-label': 'Document content', 'aria-readonly': String(!canEdit) },
      handleKeyDown: (_, e) => {
        if (!canEdit || e.key.toLowerCase() !== 'k' || !(e.metaKey || e.ctrlKey)) return false;
        e.preventDefault();
        setDialog('link');
        return true;
      },
    },
    onUpdate: ({ editor: e }) => autosave.change(e.getJSON()),
  });

  useEffect(() => {
    if (status === 'saved') return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [status]);

  // Leaving the page saves first; if that fails the user decides.
  const blocker = useBlocker(() => status !== 'saved' && !discard.current);
  const [leaveFailed, setLeaveFailed] = useState(false);
  useEffect(() => {
    if (blocker.state !== 'blocked') return;
    autosave.flush().then((ok) => (ok ? blocker.proceed() : setLeaveFailed(true)));
  }, [blocker, autosave]);

  async function saveTitle() {
    const next = title.trim();
    if (next === savedTitle) { setTitle(savedTitle); return setTitleError(''); }
    if (!next) { setTitle(savedTitle); return setTitleError('Please enter a document title.'); }
    try {
      const updated = await updateDocument({ id: doc.id, title: next }).unwrap();
      setSavedTitle(updated.title); setTitle(updated.title); setTitleError('');
    } catch (e) {
      setTitleError(errorMessage(e));
    }
  }

  async function newDocument() {
    setActionError('');
    try { navigate(`/documents/${(await createDocument().unwrap()).id}`); }
    catch (e) { setActionError(errorMessage(e)); }
  }

  function download(kind: 'html' | 'txt') {
    if (!editor) return;
    const name = document.createElement('title');
    name.textContent = savedTitle; // escapes the title
    const [body, type] = kind === 'txt'
      ? [editor.getText({ blockSeparator: '\n' }), 'text/plain']
      : [`<!doctype html><html><head><meta charset="utf-8">${name.outerHTML}</head><body>${editor.getHTML()}</body></html>`, 'text/html'];
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([body], { type: `${type};charset=utf-8` }));
    a.download = `${savedTitle.replace(/[\\/:*?"<>|]/g, '_')}.${kind}`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  const StatusIcon = status === 'error' ? CircleAlert : status === 'saved' ? CloudCheck : CloudUpload;
  const alert = titleError || actionError;

  return (
    <div className="print-flow flex h-dvh flex-col">
      <header className="no-print shrink-0">
        <div className="on-brand flex h-14 items-center gap-3 bg-brand px-3 text-white sm:px-4">
          <Link to="/" aria-label="Back to documents" title="Back to documents" className="flex shrink-0 items-center gap-2 rounded-lg p-1.5 hover:bg-white/10">
            <ArrowLeft size={18} aria-hidden /><img src="/favicon.svg" alt="" className="size-7" />
          </Link>
          <div className="flex min-w-0 flex-1 items-center gap-3">
            {isOwner ? (
              <input ref={titleInput} aria-label="Document title" title="Rename" maxLength={150} value={title}
                onChange={(e) => setTitle(e.target.value)} onBlur={saveTitle}
                onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }}
                className="h-8 max-w-full min-w-16 truncate rounded-md border border-transparent px-2 font-semibold [field-sizing:content] hover:border-white/40" />
            ) : <h1 className="truncate px-2 font-semibold">{doc.title}</h1>}
            {canEdit && (
              <span role="status" className={`flex shrink-0 items-center gap-1.5 text-xs ${status === 'error' ? 'font-semibold text-accent' : 'text-white/80'}`}>
                <StatusIcon size={16} aria-hidden />{STATUS_TEXT[status]}
              </span>
            )}
          </div>
          {isOwner && <button type="button" className="btn btn-accent" onClick={() => setDialog('share')}><UserPlus size={16} aria-hidden />Share</button>}
          {!canEdit && <span className="rounded-md bg-white/15 px-2.5 py-1 text-sm whitespace-nowrap">View only</span>}
          <span className="hidden sm:block"><Avatar person={user} /></span>
        </div>
        {editor && (
          <div className="flex flex-wrap items-center gap-x-3 border-b border-line bg-white px-3 sm:px-4">
            <div className="max-w-full overflow-x-auto py-1 [scrollbar-width:none]">
              <MenuBar editor={editor} canEdit={canEdit} isOwner={isOwner} outline={outline} ruler={ruler} actions={{
                  newDocument,
                  download,
                  rename: () => setTimeout(() => titleInput.current?.select()),
                  share: () => setDialog('share'),
                  link: () => setDialog('link'),
                  wordCount: () => setDialog('words'),
                  toggleOutline: () => dispatch(outlineToggled()),
                  toggleRuler: () => dispatch(rulerToggled()),
                }} />
            </div>
            {canEdit && <Toolbar editor={editor} zoom={zoom} onZoom={(next) => dispatch(zoomChanged(next))} onLink={() => setDialog('link')} />}
          </div>
        )}
        {alert && <p role="alert" className="border-y border-red-200 bg-red-50 px-4 py-2 text-sm text-red-800">{alert}</p>}
        {status === 'error' && (
          <div role="alert" className="flex items-center justify-between gap-3 border-y border-red-200 bg-red-50 px-4 py-2 text-sm text-red-800">
            <span>We couldn’t save your changes. {saveError}</span>
            <button type="button" className="btn" onClick={() => autosave.flush()}>Try again</button>
          </div>
        )}
      </header>

      <div className="print-flow flex min-h-0 flex-1">
        {editor && (outline
          ? <Outline editor={editor} onClose={() => dispatch(outlineToggled())} />
          : <button type="button" className="btn-icon no-print m-3 hidden lg:inline-flex" aria-label="Show outline" title="Show outline" onClick={() => dispatch(outlineToggled())}><PanelLeftOpen size={18} /></button>)}
        <main className="print-flow min-w-0 flex-1 overflow-auto px-2 pb-10 sm:px-4">
          <div className="print-flow" style={{ zoom: zoom / 100 }}>
            {ruler && <Ruler />}
            <div className="page mt-3 sm:mt-6"><EditorContent editor={editor} /></div>
          </div>
        </main>
      </div>

      {dialog === 'share' && <ShareDialog documentId={doc.id} title={savedTitle} owner={doc.owner} onClose={() => setDialog(null)} />}
      {dialog === 'link' && editor && <LinkDialog editor={editor} onClose={() => setDialog(null)} />}
      {dialog === 'words' && editor && <WordCountDialog editor={editor} onClose={() => setDialog(null)} />}
      {leaveFailed && (
        <Modal title="Your latest changes are not saved" onClose={() => { setLeaveFailed(false); blocker.reset?.(); }}>
          <p className="text-ink-soft">{saveError || 'Saving failed.'} If you leave now, those changes will be lost.</p>
          <div className="mt-5 flex justify-end gap-2">
            <button type="button" className="btn btn-danger" onClick={() => { discard.current = true; autosave.cancel(); blocker.proceed?.(); }}>Leave without saving</button>
            <button type="button" className="btn" autoFocus onClick={() => { setLeaveFailed(false); blocker.reset?.(); }}>Stay</button>
          </div>
        </Modal>
      )}
    </div>
  );
}
