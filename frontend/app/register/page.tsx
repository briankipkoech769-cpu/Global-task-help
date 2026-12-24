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
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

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
    const password = String(form.get('password') || '');
    const confirmPassword = String(form.get('confirmPassword') || '');
    if (!/^[17]\d{8}$/.test(phone)) {
      setMessage('Enter a valid Kenyan phone number.');
      return;
    }
    if (password !== confirmPassword) {
      setMessage('Your passwords do not match.');
      return;
    }

    setBusy(true);
    setMessage('Starting secure checkout…');
    try {
      const result = await apiRequest<RegistrationPayment>('/api/register', {
        method: 'POST',
        body: JSON.stringify({
          fullName: String(form.get('fullName') || '').trim(),
          username: String(form.get('username') || '').trim(),
          email: String(form.get('email') || '').trim(),
          country: 'Kenya',
          phone: `+254${phone}`,
          password,
          referralCode: String(form.get('referralCode') || '').trim(),
          termsAccepted: form.get('termsAccepted') === 'on'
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
    <main className="auth-page reference-register">
      <section className="register-card">
        <div className="register-topline">
          <Brand width={190} className="register-brand" />
          <Link href="/" className="register-home-link">Back to home</Link>
        </div>
        <div className="register-heading">
          <span className="register-mark" aria-hidden="true">✦</span>
          <h1>Create account</h1>
          <p>
            {isFrontendDemoMode()
              ? 'Create a preview account and explore the member experience. No payment or backend is involved.'
              : `Join Global Task Hub, then confirm the one-time KES ${registrationFee} registration fee through M-Pesa.`}
          </p>
        </div>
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
          <form className="form-stack register-form" onSubmit={submitRegistration}>
            <label>
              Full name
              <input
                name="fullName"
                type="text"
                maxLength={255}
                autoComplete="name"
                placeholder="Your full name"
                required
              />
            </label>
            <label>
              Username
              <input
                name="username"
                minLength={3}
                maxLength={32}
                autoComplete="username"
                placeholder="Choose a username"
                required
              />
            </label>
            <label>
              Email address
              <input
                name="email"
                type="email"
                maxLength={254}
                autoComplete="email"
                placeholder="name@example.com"
                required
              />
            </label>
            <label>
              Phone number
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
                  aria-label="Kenyan phone number"
                  required
                />
              </span>
            </label>
            <label>
              Password
              <span className="register-password-control">
                <input
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  aria-label="Password"
                  minLength={8}
                  autoComplete="new-password"
                  placeholder="At least 8 characters"
                  required
                />
                <button
                  type="button"
                  className="register-password-toggle"
                  onClick={() => setShowPassword(value => !value)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? 'Hide' : 'Show'}
                </button>
              </span>
            </label>
            <label>
              Confirm password
              <span className="register-password-control">
                <input
                  name="confirmPassword"
                  type={showConfirmPassword ? 'text' : 'password'}
                  aria-label="Confirm password"
                  minLength={8}
                  autoComplete="new-password"
                  placeholder="Re-enter your password"
                  required
                />
                <button
                  type="button"
                  className="register-password-toggle"
                  onClick={() => setShowConfirmPassword(value => !value)}
                  aria-label={showConfirmPassword ? 'Hide confirmation password' : 'Show confirmation password'}
                >
                  {showConfirmPassword ? 'Hide' : 'Show'}
                </button>
              </span>
            </label>
            <label>
              Referral code <span className="register-optional">(optional)</span>
              <input
                name="referralCode"
                maxLength={64}
                autoComplete="off"
                placeholder="Enter referral code"
              />
            </label>
            <label className="register-terms">
              <input name="termsAccepted" type="checkbox" required />
              <span>I agree to the <strong>Terms of Service</strong> and <strong>Privacy Policy</strong>.</span>
            </label>
            <button className="button button-full register-submit" disabled={busy}>
              {busy
                ? 'Please wait…'
                : isFrontendDemoMode() ? 'Create preview account →' : 'Continue to payment →'}
            </button>
          </form>
        )}
        {!payment && <p className="form-message" role="status">{message}</p>}
        <p className="auth-switch register-switch">Already registered? <Link href="/login">Sign in</Link></p>
      </section>
    </main>
  );
}
