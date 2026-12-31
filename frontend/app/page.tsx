import Image from 'next/image';
import Link from 'next/link';
import { isFrontendDemoMode } from '../lib/api';
import Brand from './components/brand';

const steps = [
  {
    number: '01',
    title: 'Create your account',
    description: 'Set up your member profile and review the registration details.'
  },
  {
    number: '02',
    title: 'Choose a task',
    description: 'Browse available activities and check each task’s requirements and access charge before continuing.'
  },
  {
    number: '03',
    title: 'Submit for review',
    description: 'Follow the instructions and send your work to the task provider for review.'
  }
];

const earningWays = [
  {
    icon: '◫',
    type: 'reviews',
    title: 'Hotel reviews',
    description: 'Share feedback about hotel stays and guest experiences.'
  },
  {
    icon: '◌',
    type: 'chat',
    title: 'Chat with foreigners',
    description: 'Take part in conversations with people from other countries.'
  },
  {
    icon: '⌁',
    type: 'learning',
    title: 'Teach foreigners Swahili',
    description: 'Help learners practice Swahili through lessons and conversation.'
  },
  {
    icon: '↗',
    type: 'content',
    title: 'Walk & earn',
    description: 'Explore walking activities and check the requirements for each offer.'
  },
  {
    icon: '▤',
    type: 'surveys',
    title: 'Site survey',
    description: 'Share feedback about websites and digital services through surveys.'
  },
  {
    icon: '✳',
    type: 'ai',
    title: 'AI training',
    description: 'Try sample labeling, text review, and AI-learning activities.'
  }
];

const faqs = [
  {
    question: 'How do I get started?',
    answer: 'Create an account, review the registration details, then follow the M-Pesa checkout steps. Once your account is active, sign in to browse the tasks currently listed for you.'
  },
  {
    question: 'Where can I see task requirements and charges?',
    answer: 'Open a task in your member dashboard to review its details and any access charge before choosing to continue to checkout.'
  },
  {
    question: 'How do task rewards work?',
    answer: 'Any reward is subject to provider approval and terms. Check the task instructions for details about whether and how a reward is fulfilled.'
  },
  {
    question: 'Which payment method can I use?',
    answer: 'The current registration and task-access checkout is configured for M-Pesa in Kenya. Review the amount shown in the app before approving a payment prompt.'
  },
  {
    question: 'Are tasks always available?',
    answer: 'No. Task availability and eligibility can change. Your member dashboard shows the tasks currently available to your account.'
  }
];

const memberExamples = [
  {
    title: 'Task listing',
    image: '/proofs/member-task-example.jpg',
    alt: 'Screenshot of an online chat task listing',
    width: 608,
    height: 980,
    redactPrice: true
  },
  {
    title: 'Member dashboard',
    image: '/proofs/member-dashboard-example.jpg',
    alt: 'Screenshot of a member dashboard showing earnings and withdrawals',
    width: 768,
    height: 828,
    redactPrice: false
  },
  {
    title: 'M-Pesa message',
    image: '/proofs/member-payment-example.png',
    alt: 'M-Pesa message referencing Global Task Hub Pay',
    width: 720,
    height: 1328,
    redactPrice: false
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
            <a className="nav-link" href="#earn">Ways to earn</a>
            <a className="nav-link" href="#how-it-works">How it works</a>
            <a className="nav-link" href="#faq">FAQ</a>
            <a className="nav-link" href="#contact">Contact</a>
            <Link className="header-login" href="/login">Log in</Link>
            <Link className="button button-small" href="/register">Register</Link>
          </nav>
        </div>
      </header>

      <section className="landing-hero">
        <div className="hero-copy">
          <p className="eyebrow"><span aria-hidden="true" /> DIGITAL TASKS · BUILT FOR REAL WORK</p>
          <h1>
            Find your next
            <span> opportunity.</span>
          </h1>
          <p className="hero-lede">
            Discover online activities, choose tasks that fit your interests,
            and submit your work for review. Availability, approvals, and any
            rewards depend on each task provider.
          </p>
          <div className="hero-actions">
            <Link className="button hero-button" href="#earn">
              Explore tasks <span aria-hidden="true">→</span>
            </Link>
          </div>
          <p className="hero-note">
            <span aria-hidden="true">✓</span> Clear task details before you decide
          </p>
        </div>
        <div className="hero-art" role="img" aria-label="Preview of the Global Task Hub member workspace">
          <div className="workspace-preview">
            <div className="workspace-topbar">
              <span className="workspace-brand"><span>G</span> GLOBAL TASK HUB</span>
              <span className="workspace-status"><i /> MEMBER WORKSPACE</span>
            </div>
            <div className="workspace-content">
              <p className="workspace-eyebrow">YOUR NEXT STEP</p>
              <h2>Explore work that fits you.</h2>
              <p className="workspace-description">Browse task categories and choose where to begin.</p>
              <div className="workspace-task-list">
                <div className="workspace-task">
                  <span className="workspace-task-icon">◫</span>
                  <span><strong>Hotel reviews</strong><small>Guest feedback · stays</small></span>
                  <span className="workspace-arrow">↗</span>
                </div>
                <div className="workspace-task">
                  <span className="workspace-task-icon">◌</span>
                  <span><strong>Chat with foreigners</strong><small>Conversations · culture</small></span>
                  <span className="workspace-arrow">↗</span>
                </div>
                <div className="workspace-task">
                  <span className="workspace-task-icon">⌁</span>
                  <span><strong>Teach foreigners Swahili</strong><small>Language · learning</small></span>
                  <span className="workspace-arrow">↗</span>
                </div>
              </div>
              <div className="workspace-footer">
                <span><i /> Provider-reviewed tasks</span>
                <span>Explore at your pace</span>
              </div>
            </div>
            <div className="workspace-float-card">
              <span className="workspace-float-icon">✓</span>
              <span><strong>Stay informed</strong><small>Task details in one place</small></span>
            </div>
          </div>
        </div>
      </section>

      <section className="trust-metrics" aria-label="Our track record before this website">
        <div className="trust-metrics-inner">
          <p className="trust-metrics-label">OUR TRACK RECORD<br />BEFORE THIS WEBSITE</p>
          <div className="trust-metric">
            <strong>10K+</strong>
            <span>Members</span>
          </div>
          <div className="trust-metric">
            <strong>KES 500K+</strong>
            <span>Paid out</span>
          </div>
        </div>
      </section>

      <section className="registration-banner" aria-label="Getting started">
        <div className="banner-mark" aria-hidden="true">↗</div>
        <div className="registration-banner-copy">
          <p>Find tasks that match your interests.</p>
          <span>Browse current activities and see the details before you choose.</span>
        </div>
        <Link className="button banner-button" href="/register">
          Get started <span aria-hidden="true">→</span>
        </Link>
      </section>

      <section className="ways-section" id="earn">
        <div className="section-heading">
          <p className="eyebrow">WAYS TO EARN</p>
          <h2>Explore a range of online tasks</h2>
          <p>Here are examples of task categories available in the member experience. Offers and eligibility vary; check your dashboard for current tasks.</p>
        </div>
        <div className="earning-grid">
          {earningWays.map(way => (
            <article className="earning-card" key={way.type}>
              <div className={`earning-placeholder earning-placeholder-${way.type}`} role="img" aria-label={`${way.title} visual placeholder`}>
                <div className="earning-placeholder-window">
                  <div className="earning-placeholder-topbar"><i /><i /><i /></div>
                  <div className="earning-placeholder-content">
                    <span className="earning-placeholder-icon">{way.icon}</span>
                    <span className="earning-placeholder-lines"><i /><i /><i /></span>
                  </div>
                  <div className="earning-placeholder-footer">
                    <span>TASK PREVIEW</span>
                    <span aria-hidden="true">↗</span>
                  </div>
                </div>
                <span className="earning-placeholder-orb" />
              </div>
              <div className="earning-card-copy">
                <span className="earning-card-kicker">TASK CATEGORY</span>
                <h3>{way.title}</h3>
                <p>{way.description}</p>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="how-section" id="how-it-works">
        <div className="section-heading">
          <p className="eyebrow">SIMPLE BY DESIGN</p>
          <h2>How it works</h2>
          <p>From your first visit to submitting work, know what to expect at each step.</p>
        </div>
        <div className="steps-grid">
          {steps.map(step => (
            <article key={step.number}>
              <span className="step-number">{step.number}</span>
              <h3>{step.title}</h3>
              <p>{step.description}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="local-payments-section" id="local-payments">
        <div className="section-heading">
          <p className="eyebrow">MADE FOR KENYA</p>
          <h2>Simple M-Pesa checkout</h2>
          <p>Registration and task access use the M-Pesa checkout flow. Review the amount shown in the app before approving a payment prompt.</p>
        </div>
        <div className="local-payment-card">
          <div className="local-payment-icon" aria-hidden="true">M</div>
          <div>
            <span className="earning-card-kicker">PAYMENT METHOD</span>
            <h3>M-Pesa</h3>
            <p>Mobile checkout for platform fees, with the amount shown in your account flow.</p>
          </div>
          <span className="local-payment-badge"><i /> Kenya</span>
        </div>
      </section>

      <section className="faq-section" id="faq">
        <div className="faq-layout">
          <div className="faq-intro">
            <p className="eyebrow">HELP CENTER</p>
            <h2 id="faq-heading">Questions, answered.</h2>
            <p>Get clear on accounts, tasks, checkout, and what to expect before you get started.</p>
            <Link className="faq-browse-link" href="#earn">
              Explore task categories <span aria-hidden="true">→</span>
            </Link>
            <div className="faq-count">
              <span aria-hidden="true">05</span>
              <span>quick answers<br />for new members</span>
            </div>
          </div>
          <div className="faq-list" aria-labelledby="faq-heading">
            {faqs.map((faq, index) => (
              <details key={faq.question}>
                <summary>
                  <span className="faq-index">{String(index + 1).padStart(2, '0')}</span>
                  <span className="faq-question">{faq.question}</span>
                  <span className="faq-toggle" aria-hidden="true">+</span>
                </summary>
                <p>{faq.answer}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      <section className="member-examples-section" id="member-examples">
        <div className="section-heading">
          <p className="eyebrow">COMMUNITY SPOTLIGHT</p>
          <h2>Stories from our community</h2>
          <p>A closer look at activity and payment messages shared by members.</p>
        </div>
        <div className="member-examples-grid">
          {memberExamples.map(example => (
            <article className="member-example-card" key={example.title}>
              <h3>{example.title}</h3>
              <div className="member-example-image-wrap">
                <div className="member-example-image-frame">
                  <Image
                    src={example.image}
                    alt={example.alt}
                    width={example.width}
                    height={example.height}
                    sizes="(max-width: 680px) 90vw, (max-width: 900px) 44vw, 30vw"
                    className="member-example-image"
                  />
                  {example.redactPrice && (
                    <span className="member-example-price-redaction" aria-hidden="true" />
                  )}
                </div>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="trust-strip" aria-label="What to expect">
        <p><span aria-hidden="true">✓</span> Task details before you decide</p>
        <p><span aria-hidden="true">✓</span> Provider terms apply</p>
        <p><span aria-hidden="true">✓</span> Availability can change</p>
        <p><span aria-hidden="true">✓</span> Rewards are not guaranteed</p>
      </section>

      <section className="landing-cta" id="contact">
        <p className="eyebrow">READY WHEN YOU ARE</p>
        <h2>Start exploring today.</h2>
        <p>Create an account to see current task listings and their details.</p>
        <div className="landing-cta-actions">
          <Link className="button button-join" href="/register">
            Create your account <span aria-hidden="true">→</span>
          </Link>
          <a className="landing-cta-secondary" href="#faq">Read frequently asked questions</a>
        </div>
        <small>Task availability, review, and any rewards are determined by providers.</small>
      </section>

      <footer className="site-footer">
        <div className="footer-brand">
          <Brand width={180} />
          <p>Explore tasks. Make informed choices.</p>
        </div>
        <nav aria-label="Footer navigation">
          <a href="#earn">Ways to earn</a>
          <a href="#how-it-works">How it works</a>
          <a href="#faq">FAQ</a>
          <a href="#contact">Contact</a>
          <a href="#member-examples">Member examples</a>
          <Link href="/login">Log in</Link>
          <Link href="/register">Register</Link>
        </nav>
        <p className="footer-disclosure">
          {previewMode
            ? 'Preview mode: registration, payments, and task access are simulated.'
            : 'Task availability, approval, and rewards vary by provider; earnings are not guaranteed.'}
        </p>
      </footer>
    </main>
  );
}
