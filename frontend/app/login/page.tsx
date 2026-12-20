'use client';

import Link from 'next/link';
import { FormEvent, useState } from 'react';
import { apiRequest, localDemoCredentials, localDemoToken } from '../../lib/api';
import Brand from '../components/brand';

interface LoginResult {
  token: string;
  user: { role: string };
}

export default function LoginPage() {
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  async function submitLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const phone = String(form.get('phone') || '').trim();
    const password = String(form.get('password') || '');
    const isLocalDemoLogin = process.env.NODE_ENV === 'development' &&
      phone.toUpperCase() === localDemoCredentials.loginId;
    const isLocalDemoId = process.env.NODE_ENV === 'development' &&
      /^DEMO-[A-F0-9]{8}$/i.test(phone);
    if (!isLocalDemoId && !/^[17]\d{8}$/.test(phone)) {
      setMessage('Enter a valid Kenyan phone number.');
      return;
    }

    if (isLocalDemoLogin) {
      if (password !== localDemoCredentials.password) {
        setMessage('The local demo ID or password is incorrect.');
        return;
      }
      window.sessionStorage.setItem('gth_token', localDemoToken);
      window.location.assign('/dashboard');
      return;
    }

    setBusy(true);
    setMessage('Checking your account…');
    try {
      const result = await apiRequest<LoginResult>('/api/login', {
        method: 'POST',
        body: JSON.stringify({
          phone: isLocalDemoId ? phone.toUpperCase() : `+254${phone}`,
          password
        })
      });
      window.sessionStorage.setItem('gth_token', result.token);
      window.location.assign(
        result.user.role === 'owner' || result.user.role === 'sub_admin'
          ? '/admin'
          : '/activation'
      );
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Login failed.');
      setBusy(false);
    }
  }

  return (
    <main className="auth-page">
      <section className="auth-card">
        <Brand width={224} className="auth-brand" />
        <h1>Welcome back</h1>
        <p className="muted">Sign in to continue exploring online opportunities.</p>
        <form className="form-stack" onSubmit={submitLogin}>
          <label>
            {process.env.NODE_ENV === 'development'
              ? 'Phone number or local demo ID'
              : 'Phone number'}
            <span className="phone-input">
              {process.env.NODE_ENV !== 'development' && <span>+254</span>}
              <input
                name="phone"
                type="text"
                inputMode={process.env.NODE_ENV === 'development' ? 'text' : 'numeric'}
                maxLength={process.env.NODE_ENV === 'development' ? 13 : 9}
                pattern={process.env.NODE_ENV === 'development'
                  ? '(?:[17][0-9]{8}|DEMO-[A-Fa-f0-9]{8})'
                  : '[17][0-9]{8}'}
                placeholder={process.env.NODE_ENV === 'development'
                  ? '712345678 or DEMO-AB12CD34'
                  : '712345678'}
                autoComplete="tel-national"
                required
              />
            </span>
          </label>
          {process.env.NODE_ENV === 'development' && (
            <p className="muted">Local demo IDs are for development only; phone numbers use the Kenya format.</p>
          )}
          <label>
            Password
            <input name="password" type="password" autoComplete="current-password" required />
          </label>
          <button className="button button-full" disabled={busy}>
            {busy ? 'Signing in…' : 'Sign in →'}
          </button>
        </form>
        {process.env.NODE_ENV === 'development' && (
          <aside className="fine-print">
            <strong>Local demo access (no backend required)</strong>
            <p>Login ID: <code>{localDemoCredentials.loginId}</code></p>
            <p>Password: <code>{localDemoCredentials.password}</code></p>
            <p>Payments and submissions are simulated and are not saved or sent to a provider.</p>
          </aside>
        )}
        <p className="form-message" role="status">{message}</p>
        <p className="auth-switch">Password recovery is not available yet.</p>
        <p className="auth-switch">New here? <Link href="/register">Create an account</Link></p>
      </section>
    </main>
  );
}
