'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { type FormEvent, useState } from 'react';
import styles from '@/src/app/auth.module.css';

export default function AuthForm({ mode }: { mode: 'login' | 'signup' }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const isSignup = mode === 'signup';

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError('');
    const values = Object.fromEntries(new FormData(event.currentTarget));
    try {
      const response = await fetch(`/api/auth/${mode}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(values) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.errors?.[0] ?? 'Authentication failed.');
      const requested = searchParams.get('next');
      router.replace(requested?.startsWith('/') && !requested.startsWith('//') ? requested : '/studio');
      router.refresh();
    } catch (caught) { setError(caught instanceof Error ? caught.message : 'Authentication failed.'); }
    finally { setBusy(false); }
  }

  return <main className={styles.page}>
    <Link className={styles.brand} href="/" aria-label="Workflow Studio landing page"><Image src="/workflow-studio-logo.png" alt="" width={64} height={34} priority /><span>Workflow Studio</span></Link>
    <section className={styles.card}>
      <div><h1>{isSignup ? 'Create your account' : 'Welcome back'}</h1><p>{isSignup ? 'Start designing governed agent workflows.' : 'Sign in to open your workflow studio.'}</p></div>
      <form onSubmit={submit}>
        {isSignup && <label>Name<input name="name" autoComplete="name" minLength={2} placeholder="e.g. Alex Morgan" required /></label>}
        <label>Email<input name="email" type="email" autoComplete="email" placeholder="you@company.com" required /></label>
        <label>Password<input name="password" type="password" autoComplete={isSignup ? 'new-password' : 'current-password'} minLength={8} placeholder={isSignup ? 'At least 8 characters' : 'Enter your password'} required /></label>
        {isSignup && <label>Role<select name="role" defaultValue="builder"><option value="builder">Builder</option><option value="reviewer">Reviewer</option><option value="administrator">Administrator</option></select></label>}
        {error && <p className={styles.error} role="alert">{error}</p>}
        <button type="submit" disabled={busy}>{busy ? 'Please wait…' : isSignup ? 'Create account' : 'Sign in'}</button>
      </form>
      <p className={styles.switch}>{isSignup ? 'Already have an account?' : 'New to Workflow Studio?'} <Link href={isSignup ? '/login' : '/signup'}>{isSignup ? 'Sign in' : 'Create account'}</Link></p>
    </section>
  </main>;
}
