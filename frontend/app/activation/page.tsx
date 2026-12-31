'use client';

import Link from 'next/link';
import { FormEvent, useEffect, useState } from 'react';
import {
  ApiRequestError,
  apiRequest,
  getSessionToken,
  isLocalDemoSession
} from '../../lib/api';
import Brand from '../components/brand';

const ACTIVATION_FEE_KES = 100;

interface ActivationAccount {
  user: {
    username: string;
    phone: string;
    registrationPaid: boolean;
  };
}

interface ActivationPayment {
  paymentId: string;
  statusToken: string;
  status: string;
  amount: number;
  currency: string;
  demoMode?: boolean;
  message?: string;
}

export default function ActivationPage() {
  const [account, setAccount] = useState<ActivationAccount['user']>();
  const [payment, setPayment] = useState<ActivationPayment>();
  const [message, setMessage] = useState('Checking your account…');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const token = getSessionToken();
    if (!token) {
      window.location.replace('/login');
      return;
    }

    apiRequest<ActivationAccount>('/api/me', {}, token)
      .then(result => {
        setAccount(result.user);
        setMessage('');
      })
      .catch(error => {
        if (error instanceof ApiRequestError && error.status === 401) {
          window.sessionStorage.removeItem('gth_token');
          window.location.replace('/login');
          return;
        }
        setMessage(error instanceof Error ? error.message : 'Could not load your account.');
      });
  }, []);

  useEffect(() => {
    const paymentId = payment?.paymentId;
    const statusToken = payment?.statusToken;
    if (!paymentId || !statusToken || payment?.status === 'paid') return;

    let active = true;
    let timer: number | undefined;

    async function checkStatus() {
      try {
        const status = await apiRequest<{
          status: string;
          message: string;
        }>(`/api/payments/${paymentId}/status`, {}, statusToken);
        if (!active) return;
        setPayment(current => current ? { ...current, status: status.status } : current);
        setMessage(status.message);
        if (status.status === 'paid') {
          setAccount(current => current
            ? { ...current, registrationPaid: true }
            : current);
          return;
        }
        if (['failed', 'refund_requested'].includes(status.status)) return;
      } catch (error) {
        if (!active) return;
        if (error instanceof ApiRequestError && [401, 403].includes(error.status)) {
          setMessage('This payment status link expired. Sign in again to check your activation.');
          return;
        }
        setMessage(error instanceof Error ? error.message : 'Could not check payment status.');
      }
      if (active) timer = window.setTimeout(checkStatus, 4000);
    }

    void checkStatus();
    return () => {
      active = false;
      if (timer !== undefined) window.clearTimeout(timer);
    };
  }, [payment?.paymentId, payment?.statusToken]);

  async function submitActivationPayment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const phone = String(form.get('phone') || '').trim();
    if (!/^[17]\d{8}$/.test(phone)) {
      setMessage('Enter a valid Kenyan M-Pesa phone number.');
      return;
    }

    const token = getSessionToken();
    if (!token) {
      window.location.replace('/login');
      return;
    }

    setBusy(true);
    setMessage('Starting M-Pesa checkout…');
    try {
      const result = await apiRequest<ActivationPayment>('/api/activation/payment', {
        method: 'POST',
        body: JSON.stringify({ phone: `+254${phone}` })
      }, token);
      setPayment(result);
      setMessage(result.message || 'Check your phone and approve the M-Pesa prompt.');
      if (result.status === 'paid') {
        setAccount(current => current
          ? { ...current, registrationPaid: true }
          : current);
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not start activation payment.');
    } finally {
      setBusy(false);
    }
  }

  const paymentPending = payment?.status === 'initiating' || payment?.status === 'pending';

  return (
    <main className="auth-page reference-register">
      <section className="register-card">
        <div className="register-topline">
          <Brand width={190} className="register-brand" />
          <Link href="/" className="register-home-link">Back to home</Link>
        </div>
        <div className="register-heading">
          <span className="register-mark" aria-hidden="true">✦</span>
          <h1>{account?.registrationPaid ? 'Account activated' : 'Activate your account'}</h1>
          <p>
            {account?.registrationPaid
              ? `You’re all set, ${account.username}. Your account is ready to access tasks.`
              : 'Pay a one-time KSh 100 activation fee to unlock access to tasks.'}
          </p>
        </div>

        {!account ? (
          <p className="form-message" role="status">{message}</p>
        ) : account.registrationPaid ? (
          <section className="payment-card" aria-live="polite">
            <p className="eyebrow">ACTIVATION COMPLETE</p>
            <h2>KSh {ACTIVATION_FEE_KES}</h2>
            <p>Your one-time activation payment has been confirmed.</p>
            <Link className="button button-full" href="/dashboard">Continue to tasks</Link>
          </section>
        ) : (
          <>
            <section className="payment-card">
              <p className="eyebrow">ONE-TIME ACTIVATION FEE</p>
              <h2>KSh {ACTIVATION_FEE_KES}</h2>
              <p>Pay once to activate your account and access available tasks.</p>
            </section>
            <form className="form-stack register-form" onSubmit={submitActivationPayment}>
              <label>
                M-Pesa phone number
                <span className="register-phone-row">
                  <span className="register-country-code" aria-label="Kenya country calling code">
                    🇰🇪 <strong>+254</strong>
                  </span>
                  <input
                    name="phone"
                    type="tel"
                    inputMode="numeric"
                    maxLength={9}
                    pattern="[17][0-9]{8}"
                    placeholder="712345678"
                    autoComplete="tel-national"
                    aria-label="Kenyan M-Pesa phone number"
                    required
                  />
                </span>
              </label>
              <button className="button button-full register-submit" disabled={busy || paymentPending}>
                {busy
                  ? 'Starting M-Pesa…'
                  : paymentPending
                    ? 'Waiting for payment…'
                    : payment?.status === 'failed'
                      ? 'Try KSh 100 payment again'
                      : `Pay KSh ${ACTIVATION_FEE_KES}`}
              </button>
            </form>
            {payment && (
              <p className="payment-status" role="status">
                <strong>Status:</strong> {payment.status.replaceAll('_', ' ')}
              </p>
            )}
            <p className="form-message" role="status">{message}</p>
            <p className="fine-print">
              {payment?.demoMode || isLocalDemoSession()
                ? 'Preview only: activation is simulated. No M-Pesa request is sent and no money is charged.'
                : 'An M-Pesa prompt will be sent to this number. Your account activates after payment is confirmed.'}
            </p>
          </>
        )}
      </section>
    </main>
  );
}
