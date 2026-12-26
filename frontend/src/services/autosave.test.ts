import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { createAutosave } from './autosave';

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

test('debounces edits and skips unchanged content', async () => {
  const save = vi.fn().mockResolvedValue(undefined);
  const a = createAutosave<string>(save, () => {}, 'start', 800);
  a.change('a'); a.change('ab');
  await vi.advanceTimersByTimeAsync(799);
  expect(save).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(1);
  expect(save.mock.calls).toEqual([['ab']]);
  a.change('ab');
  await vi.advanceTimersByTimeAsync(800);
  expect(save).toHaveBeenCalledTimes(1);
});

test('never overlaps saves and sends the latest edit afterwards', async () => {
  const finish: (() => void)[] = [];
  const save = vi.fn(() => new Promise<void>((r) => { finish.push(r); }));
  const statuses: string[] = [];
  const a = createAutosave<string>(save, (s) => statuses.push(s), '', 800);
  a.change('1');
  await vi.advanceTimersByTimeAsync(800);
  a.change('2'); a.change('3');
  await vi.advanceTimersByTimeAsync(800);
  expect(save).toHaveBeenCalledTimes(1);
  finish[0]();
  await vi.advanceTimersByTimeAsync(0);
  expect(save.mock.calls).toEqual([['1'], ['3']]);
  finish[1]();
  await vi.advanceTimersByTimeAsync(0);
  expect(statuses.at(-1)).toBe('saved');
});

test('keeps failed content and saves it on retry', async () => {
  const save = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue(undefined);
  const statuses: string[] = [];
  const a = createAutosave<string>(save, (s) => statuses.push(s), '', 800);
  a.change('x');
  expect(await a.flush()).toBe(false);
  expect(statuses.at(-1)).toBe('error');
  expect(await a.flush()).toBe(true);
  expect(save.mock.calls).toEqual([['x'], ['x']]);
});
