export type SaveStatus = 'saved' | 'unsaved' | 'saving' | 'error';

/**
 * Debounced saver that never runs two saves at once.
 * Edits made during a save are sent right after it; failed edits are kept for retry.
 */
export function createAutosave<T>(
  save: (value: T) => Promise<unknown>,
  onStatus: (status: SaveStatus, error?: unknown) => void,
  initial: T,
  delay = 800,
) {
  let lastSaved = JSON.stringify(initial);
  let pending: { value: T } | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let running: Promise<boolean> | null = null;

  async function run(): Promise<boolean> {
    while (pending) {
      const current = pending;
      pending = null;
      const json = JSON.stringify(current.value);
      if (json === lastSaved) continue;
      onStatus('saving');
      try {
        await save(current.value);
        lastSaved = json;
      } catch (error) {
        pending ??= current;
        onStatus('error', error);
        return false;
      }
    }
    onStatus('saved');
    return true;
  }

  /** Saves anything outstanding now. Resolves to false if it could not be saved. */
  function flush(): Promise<boolean> {
    clearTimeout(timer);
    running ??= run().finally(() => { running = null; });
    return running;
  }

  return {
    change(value: T) {
      pending = { value };
      if (!running) onStatus('unsaved');
      clearTimeout(timer);
      timer = setTimeout(flush, delay);
    },
    flush,
    cancel() { clearTimeout(timer); pending = null; },
  };
}
