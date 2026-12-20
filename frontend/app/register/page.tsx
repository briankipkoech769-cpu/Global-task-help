'use client';

import Link from 'next/link';
import { FormEvent, useEffect, useState } from 'react';
import { ApiRequestError, apiRequest, isFrontendDemoMode } from '../../lib/api';
import Brand from '../components/brand';

interface RegistrationPayment {
  paymentId: string;
  statusToken: string;
  status: string;
  amount: number;
  currency: string;
  demoMode?: boolean;
  message?: string;
}

export default function RegisterPage() {
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [registrationFee, setRegistrationFee] = useState(100);
  const [payment, setPayment] = useState<RegistrationPayment>();
  const [paymentMessage, setPaymentMessage] = useState('');

  useEffect(() => {
    apiRequest<{ registrationFee: number }>('/api/payments/pricing')
      .then(result => setRegistrationFee(result.registrationFee))
      .catch(error => {
        setMessage(error instanceof Error ? error.message : 'Could not load registration pricing.');
      });
  }, []);

  useEffect(() => {
    const paymentId = payment?.paymentId;
    const statusToken = payment?.statusToken;
    if (!paymentId || !statusToken) return;
    let active = true;
    let timer: number | undefined;

    async function checkStatus() {
      try {
        const status = await apiRequest<{
          status: string;
          message: string;
        }>(
          `/api/payments/${paymentId}/status`,
          {},
          statusToken
        );
        if (!active) return;
        setPaymentMessage(status.message);
        setPayment(current => current ? { ...current, status: status.status } : current);
        if (['paid', 'failed', 'refund_requested'].includes(status.status)) return;
      } catch (error) {
        if (!active) return;
        if (error instanceof ApiRequestError && [401, 403].includes(error.status)) {
          setPaymentMessage('This payment status link expired. Submit your details again to retrieve the latest checkout.');
          return;
        }
        setPaymentMessage(
          error instanceof Error ? error.message : 'Could not check payment status.'
        );
      }
      if (active) timer = window.setTimeout(checkStatus, 4000);
    }

    void checkStatus();
    return () => {
      active = false;
      if (timer !== undefined) window.clearTimeout(timer);
    };
  }, [payment?.paymentId, payment?.statusToken]);

  async function submitRegistration(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const phone = String(form.get('phone') || '').trim();
    if (!/^[17]\d{8}$/.test(phone)) {
      setMessage('Enter a valid Kenyan phone number.');
      return;
    }

    setBusy(true);
    setMessage('Starting secure checkout…');
    try {
      const result = await apiRequest<RegistrationPayment>('/api/register', {
        method: 'POST',
        body: JSON.stringify({
          username: String(form.get('username') || '').trim(),
          country: form.get('country'),
          phone: `+254${phone}`,
          password: form.get('password')
        })
      });
      setPayment(result);
      setPaymentMessage(result.demoMode
        ? result.message || 'Mock registration confirmed. No payment was made.'
        : result.status === 'pending'
          ? 'Check your phone and approve the M-Pesa prompt.'
          : 'M-Pesa is preparing the prompt. Check your phone before trying again.');
      setMessage('');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Registration failed.');
      setBusy(false);
    }
  }

  return (
    <main className="auth-page">
      <section className="auth-card">
        <Brand width={224} className="auth-brand" />
        <h1>Create account</h1>
        <p className="muted">
          {isFrontendDemoMode()
            ? 'Create a preview account and explore the member experience. No payment or backend is involved.'
            : `Join Global Task Hub, then confirm the one-time KES ${registrationFee} registration fee through M-Pesa.`}
        </p>
        {payment ? (
          <section className="payment-card" aria-live="polite">
            <p className="eyebrow">{isFrontendDemoMode()
              ? 'FRONTEND PREVIEW'
              : payment.demoMode ? 'MOCK REGISTRATION' : 'REGISTRATION PAYMENT'}</p>
            <h2>KES {payment.amount}</h2>
            <p>{isFrontendDemoMode()
              ? 'This simulated fee is for preview only. No M-Pesa request was sent and no money was charged.'
              : payment.demoMode
              ? 'This is test data. No M-Pesa request was sent and no money was charged.'
              : 'Approve the M-Pesa prompt sent to the phone number you entered. Account access is enabled only after payment confirmation.'}</p>
            <p className="payment-status"><strong>Status:</strong> {isFrontendDemoMode()
              ? 'Complete (simulated)'
              : payment.status.replace('_', ' ')}</p>
            <p className="form-message" role="status">{paymentMessage}</p>
            {payment.status === 'paid' && (
              <Link className="button button-full" href={isFrontendDemoMode() ? '/activation' : '/login'}>
                {isFrontendDemoMode() ? 'Continue to preview account' : 'Continue to sign in'}
              </Link>
            )}
            {payment.status === 'failed' && (
              <button
                className="button button-secondary button-full"
                onClick={() => {
                  setPayment(undefined);
                  setPaymentMessage('');
                }}
              >
                Try checkout again
              </button>
            )}
            {payment.status === 'refund_requested' && (
              <p className="muted">Contact support to follow up on the recorded refund review.</p>
            )}
          </section>
        ) : (
          <form className="form-stack" onSubmit={submitRegistration}>
          <label>
            Username
            <input name="username" minLength={3} autoComplete="username" required />
          </label>
          <label>
            Country
            <select name="country" defaultValue="Kenya" required>
              <option value="Kenya">Kenya</option>
              <option value="Uganda">Uganda</option>
              <option value="Tanzania">Tanzania</option>
            </select>
          </label>
          <label>
            Phone number
            <span className="phone-input">
              <span>+254</span>
              <input
                name="phone"
                type="tel"
                inputMode="numeric"
                maxLength={9}
                pattern="[17][0-9]{8}"
                placeholder="712345678"
                autoComplete="tel-national"
                required
              />
            </span>
          </label>
          <label>
            Password
            <input name="password" type="password" minLength={8} autoComplete="new-password" required />
          </label>
          <button className="button button-full" disabled={busy}>
            {busy
              ? 'Please wait…'
              : isFrontendDemoMode() ? 'Create preview account →' : 'Continue to payment →'}
          </button>
        </form>
        )}
        {!payment && <p className="form-message" role="status">{message}</p>}
        <p className="auth-switch">Already registered? <Link href="/login">Sign in</Link></p>
      </section>
    </main>
  );
}
