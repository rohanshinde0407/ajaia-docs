import type { ReactNode } from 'react';

interface Props { title: string; message: string; onRetry?: () => void; children?: ReactNode }

export function ErrorState({ title, message, onRetry, children }: Props) {
  return (
    <div role="alert" className="mx-auto max-w-md px-4 py-16 text-center">
      <h2 className="text-lg font-semibold">{title}</h2>
      <p className="mt-1 text-ink-soft">{message}</p>
      <div className="mt-5 flex justify-center gap-2">
        {onRetry && <button type="button" className="btn" onClick={onRetry}>Try again</button>}
        {children}
      </div>
    </div>
  );
}
