import Image from 'next/image';
import Link from 'next/link';
import { isFrontendDemoMode } from '../lib/api';
import Brand from './components/brand';

const steps = [
  {
    icon: '♙',
    title: 'Create account',
    description: 'Sign up with a one-time KES 100 registration fee.'
  },
  {
    icon: '▣',
    title: 'Explore tasks',
    description: 'Browse activities. Unlock full task details for KES 80 each.'
  },
  {
    icon: '✓',
    title: 'Complete tasks',
    description: 'Follow the instructions and submit your work for review.'
  },
  {
    icon: '↗',
    title: 'Provider review',
    description: 'Approval and any reward depend on the task provider.'
  }
];

const examples = [
  {
    id: 'welcome',
    title: 'Welcome page',
    caption: 'Start by creating an account and reviewing the registration fee.'
  },
  {
    id: 'activities',
    image: '/proofs/member-task-example.jpg',
    alt: 'Member-submitted preview of an online chat opportunity',
    title: 'Online activities',
    caption: 'A member-shared activity example; availability may change.'
  },
  {
    id: 'earnings',
    image: '/proofs/member-dashboard-example.jpg',
    alt: 'Member-submitted dashboard showing individual reported earnings and withdrawals',
    title: 'Member example',
    caption: 'Individual results vary. This is not a typical-earnings estimate or a promise.'
  },
  {
    id: 'mpesa',
    image: '/proofs/member-payment-example.png',
    alt: 'Member-submitted M-Pesa message with transaction and account details redacted',
    title: 'M-Pesa message',
    caption: 'Member-submitted example. Transaction references and account details are redacted.'
  }
];

export default function HomePage() {
  const previewMode = isFrontendDemoMode();

  return (
    <main className="landing-page reference-landing">
      {previewMode && (
        <div className="preview-notice" role="status">
          Frontend preview · payments are simulated · no money is charged
        </div>
      )}
      <header className="site-header">
        <div className="site-header-inner">
          <Brand width={190} />
          <nav className="site-nav" aria-label="Main navigation">
            <a href="#">Home</a>
            <a href="#activities">Activities</a>
            <a href="#earnings">Earnings</a>
            <a href="#support">Support</a>
            <Link className="button button-small" href="/register">Join now</Link>
          </nav>
        </div>
      </header>

      <section className="landing-hero">
        <div className="hero-copy">
          <p className="eyebrow">YOUR ONLINE TASKS. YOUR SKILLS. YOUR OPPORTUNITIES.</p>
          <h1>
            Welcome to
            <span>Global Task Hub!</span>
          </h1>
          <p className="hero-lede">
            Discover online activities, complete available tasks, and submit
            your work for review. See the fees before choosing to continue.
          </p>
          <Link className="button hero-button" href="/register">
            <span className="hero-button-icon" aria-hidden="true">→</span>
            Get started now
          </Link>
        </div>
        <div className="hero-art" aria-label="Laptop displaying the Global Task Hub workspace">
          <div className="desk-scene">
            <span className="desk-plant desk-plant-one" aria-hidden="true" />
            <span className="desk-plant desk-plant-two" aria-hidden="true" />
            <div className="laptop">
              <div className="laptop-screen">
                <span className="laptop-mark" aria-hidden="true">G</span>
                <strong>GLOBAL<br />TASK HUB</strong>
                <small>Explore your next opportunity</small>
              </div>
              <div className="laptop-base" aria-hidden="true" />
            </div>
            <div className="work-mug" aria-hidden="true">
              <span>Work<br />Smart</span>
              <i />
            </div>
          </div>
        </div>
      </section>

      <section className="registration-banner" aria-label="Registration offer">
        <span className="gift-mark" aria-hidden="true">✦</span>
        <div className="registration-banner-copy">
          <p>Register with only <strong>KES 100</strong></p>
          <span>Then choose the tasks you want to unlock.</span>
        </div>
        <Link className="button banner-button" href="/register">
          Create an account <span aria-hidden="true">→</span>
        </Link>
      </section>

      <section className="how-section" id="how-it-works">
        <div className="reference-section-heading">
          <span />
          <h2>How it works</h2>
          <span />
        </div>
        <div className="steps-grid">
          {steps.map((step, index) => (
            <article key={step.title}>
              <span className="step-number">{index + 1}</span>
              <span className="step-icon" aria-hidden="true">{step.icon}</span>
              <h3>{step.title}</h3>
              <p>{step.description}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="member-examples-section" id="activities">
        <div className="proof-grid">
          {examples.map((example, index) => (
            <article className="proof-card" id={example.id} key={example.id}>
              <h3><span>{index + 1}</span>{example.title}</h3>
              <div className={`proof-visual proof-visual-${example.id}`}>
                {example.image ? (
                  <Image
                    src={example.image}
                    alt={example.alt || ''}
                    width={example.id === 'earnings' ? 768 : example.id === 'mpesa' ? 720 : 608}
                    height={example.id === 'earnings' ? 828 : example.id === 'mpesa' ? 1328 : 980}
                    sizes="(max-width: 700px) 90vw, (max-width: 1000px) 44vw, 24vw"
                    className="proof-image"
                  />
                ) : (
                  <div className="welcome-preview">
                    <span className="welcome-preview-mark">G</span>
                    <strong>GLOBAL TASK HUB</strong>
                    <span>Welcome to your task hub</span>
                    <span className="welcome-preview-button">Create account</span>
                    <small>Registration · KES 100</small>
                  </div>
                )}
              </div>
              <p>{example.caption}</p>
            </article>
          ))}
        </div>
        <p className="proof-disclaimer">
          Member-submitted examples are individual experiences, not typical results or
          guaranteed earnings. Global Task Hub does not currently track or issue member
          reward payouts. Task approval and rewards depend on each provider.
        </p>
      </section>

      <section className="trust-strip" aria-label="What to expect">
        <p><span aria-hidden="true">✓</span> Fees shown before checkout</p>
        <p><span aria-hidden="true">✓</span> Task details before you decide</p>
        <p><span aria-hidden="true">✓</span> Provider terms apply</p>
        <p><span aria-hidden="true">✓</span> No promised earnings</p>
      </section>

      <section className="landing-cta" id="support">
        <p>Start today and explore tasks at your own pace.</p>
        <Link className="button button-join" href="/register">
          Join Global Task Hub now <span aria-hidden="true">→</span>
        </Link>
        <small>Review the fees and provider terms before taking part.</small>
      </section>

      <footer className="site-footer">
        <div className="footer-brand">
          <Brand width={180} />
          <p>Explore tasks. Find opportunities. Make informed choices.</p>
        </div>
        <nav aria-label="Footer navigation">
          <a href="#how-it-works">How it works</a>
          <a href="#activities">Activities</a>
          <a href="#earnings">Member examples</a>
          <Link href="/login">Sign in</Link>
        </nav>
        <p className="footer-disclosure">
          {previewMode
            ? 'Preview mode: registration, payments, and task access are simulated.'
            : 'Task availability, approval, rewards, and payment terms vary; earnings are not guaranteed.'}
        </p>
      </footer>
    </main>
  );
}
