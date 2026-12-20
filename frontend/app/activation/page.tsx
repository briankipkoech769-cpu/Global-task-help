'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import {
  ApiRequestError,
  apiRequest,
  getSessionToken,
  isLocalDemoSession
} from '../../lib/api';
import Brand from '../components/brand';

interface AccountResult {
  user: {
    username: string;
    phone: string;
    activated: boolean;
  };
}

export default function ActivationPage() {
  const [account, setAccount] = useState<AccountResult['user']>();
  const [message, setMessage] = useState('Checking your account…');

  useEffect(() => {
    const token = getSessionToken();
    if (!token) {
      window.location.replace('/login');
      return;
    }
    apiRequest<AccountResult>('/api/me', {}, token)
      .then(result => setAccount(result.user))
      .catch(error => {
        if (error instanceof ApiRequestError && error.status === 401) {
          window.sessionStorage.removeItem('gth_token');
          window.location.replace('/login');
          return;
        }
        if (error instanceof ApiRequestError && error.status === 402) {
          window.sessionStorage.removeItem('gth_token');
          window.location.replace('/register');
          return;
        }
        setMessage(error instanceof Error ? error.message : 'Could not load your account.');
      });
  }, []);

  return (
    <main className="auth-page">
      <section className="auth-card status-card">
        <Brand width={224} className="auth-brand" />
        <h1>Account status</h1>
        {account ? (
          <div className="account-status">
            <p className="eyebrow">YOUR ACCOUNT</p>
            <h2>{account.activated ? 'Activated' : 'Not activated'}</h2>
            <p>Welcome, {account.username}. Registered phone: {account.phone}</p>
            <Link className="button button-full" href="/dashboard">Continue to dashboard</Link>
          </div>
        ) : (
          <p className="form-message" role="status">{message}</p>
        )}
        <p className="fine-print">
          {isLocalDemoSession()
            ? 'This is a frontend preview account. Payments and account activation are simulated; no money was charged.'
            : 'Registration and task access are enabled only after payment is confirmed. This page displays the separate account-activation status.'}
        </p>
        <Link className="auth-switch" href="/login">Back to sign in</Link>
      </section>
    </main>
  );
}
