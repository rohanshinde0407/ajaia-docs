import { useState, type FormEvent } from 'react';
import { Check, Eye, EyeOff } from 'lucide-react';
import { startSession, useAppDispatch } from '../store';
import { errorMessage, useLoginMutation } from '../store/api';

/** Decorative sample document, built from the app's own styles. */
function DocumentPreview() {
  return (
    <div aria-hidden className="relative mx-auto w-full max-w-md">
      <div className="absolute inset-x-6 -top-4 h-40 rotate-3 rounded-2xl bg-accent" />
      <div className="relative -rotate-2 rounded-2xl bg-white p-7 text-ink shadow-2xl shadow-brand-dark/50">
        <p className="text-xl font-bold text-brand">Launch plan</p>
        <p className="mt-2 text-sm leading-relaxed text-ink-soft">
          Start with one customer team, <mark className="bg-[#fff0c2] text-ink">learn what they need</mark>, then open it to everyone.
        </p>
        <ul className="mt-5 space-y-2.5 text-sm">
          {[['Agree who the first users are', true], ['Test the main workflow', true], ['Write the help guide', false]].map(([text, done]) => (
            <li key={String(text)} className="flex items-center gap-2.5">
              <span className={`flex size-4.5 items-center justify-center rounded ${done ? 'bg-brand text-white' : 'border border-ink-soft/60'}`}>{done && <Check size={12} strokeWidth={3} />}</span>
              <span className={done ? 'text-ink-soft line-through' : ''}>{text}</span>
            </li>
          ))}
        </ul>
        <div className="mt-6 flex items-center justify-between border-t border-line pt-4 text-xs text-ink-soft">
          <span className="flex -space-x-1.5">
            {[['R', 'bg-brand text-white'], ['A', 'bg-accent text-brand-dark'], ['P', 'bg-mist text-brand']].map(([letter, color]) => (
              <span key={letter} className={`flex size-7 items-center justify-center rounded-lg border-2 border-white font-bold ${color}`}>{letter}</span>
            ))}
          </span>
          <span>Saved</span>
        </div>
      </div>
    </div>
  );
}

export function LoginPage({ notice }: { notice?: string }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [visible, setVisible] = useState(false);
  const dispatch = useAppDispatch();
  const [login, { isLoading, error }] = useLoginMutation();

  async function submit(e: FormEvent) {
    e.preventDefault();
    const { data } = await login({ email, password });
    if (data) dispatch(startSession(data.token, data.user));
  }

  return (
    <div className="grid min-h-dvh bg-white lg:grid-cols-[1.1fr_1fr]">
      <section className="on-brand hidden flex-col justify-between gap-12 overflow-hidden bg-brand p-12 text-white lg:flex">
        <p className="flex items-center gap-3 text-xl font-bold tracking-tight"><img src="/favicon.svg" alt="" className="size-9" />Ajaia Docs</p>
        <DocumentPreview />
        <div className="max-w-md">
          <p className="text-4xl leading-tight font-bold tracking-tight text-balance">Write together, without losing track.</p>
          <p className="mt-3 text-white/85">Create documents, share them with the right people, and find them again in one place.</p>
        </div>
      </section>
      <main className="flex items-center justify-center px-6 py-12">
        <div className="w-full max-w-sm">
          <p className="mb-10 flex items-center gap-3 text-lg font-bold lg:hidden">
            <span className="rounded-xl bg-brand p-1.5"><img src="/favicon.svg" alt="" className="size-7" /></span>Ajaia Docs
          </p>
          <h1 className="text-3xl font-bold tracking-tight">Sign in</h1>
          <p className="mt-2 text-ink-soft">Use the email and password your admin gave you.</p>
          <form onSubmit={submit} className="mt-8 space-y-5 text-sm">
            <label className="block"><span className="mb-1.5 block font-semibold">Email</span>
              <input type="email" required autoFocus autoComplete="username" maxLength={255} className="input h-11" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
            <div>
              <label htmlFor="password" className="mb-1.5 block font-semibold">Password</label>
              <div className="relative">
                <input id="password" type={visible ? 'text' : 'password'} required autoComplete="current-password" maxLength={200} className="input h-11 pr-12"
                  value={password} onChange={(e) => setPassword(e.target.value)} />
                <button type="button" className="btn-icon absolute top-1 right-1" aria-label={visible ? 'Hide characters' : 'Show characters'} onClick={() => setVisible(!visible)}>
                  {visible ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>
            {(error || notice) && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-red-800">{error ? errorMessage(error) : notice}</p>}
            <button className="btn btn-primary h-11 w-full" disabled={isLoading}>{isLoading ? 'Signing in…' : 'Sign in'}</button>
          </form>
          <p className="mt-6 text-sm text-ink-soft">Need an account or forgot your password? Ask your admin.</p>
        </div>
      </main>
    </div>
  );
}
