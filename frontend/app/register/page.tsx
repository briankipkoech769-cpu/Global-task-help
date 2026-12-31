'use client';

import Link from 'next/link';
import { FormEvent, useState } from 'react';
import { apiRequest, isFrontendDemoMode } from '../../lib/api';
import Brand from '../components/brand';

interface RegistrationResult {
  token: string;
}

export default function RegisterPage() {
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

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
    setMessage('Creating your account…');
    try {
      const result = await apiRequest<RegistrationResult>('/api/register', {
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
      window.sessionStorage.setItem('gth_token', result.token);
      window.location.assign('/activation');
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
              ? 'Create a preview account, then review the simulated activation step. No real payment is made.'
              : 'Join Global Task Hub, then activate your account with a one-time KSh 100 payment to access tasks.'}
          </p>
        </div>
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
                : 'Create account →'}
            </button>
          </form>
        <p className="form-message" role="status">{message}</p>
        <p className="auth-switch register-switch">Already registered? <Link href="/login">Sign in</Link></p>
      </section>
    </main>
  );
}
