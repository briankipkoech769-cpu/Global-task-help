import Link from 'next/link';
import { isFrontendDemoMode } from '../lib/api';
import Brand from './components/brand';

const opportunityTypes = [
  {
    icon: '✎',
    title: 'Reviews',
    description: 'Share clear, first-hand feedback when a task asks for it.'
  },
  {
    icon: '▤',
    title: 'Surveys',
    description: 'Offer your perspective through surveys and short research tasks.'
  },
  {
    icon: '⌁',
    title: 'Learning',
    description: 'Try guided activities, practice tasks, and online learning.'
  },
  {
    icon: '↗',
    title: 'Digital opportunities',
    description: 'Explore online activities that fit your interests and schedule.'
  }
];

const frequentlyAskedQuestions = [
  {
    question: 'What does it cost to join?',
    answer: 'Registration is KES 100 once. Unlocking the full details for a task costs KES 80 per task. You see the fee before you choose to pay.'
  },
  {
    question: 'Can I read the full task instructions before paying?',
    answer: 'You can see the task title and access fee first. Full descriptions and instructions are shown after the KES 80 task-access payment is confirmed.'
  },
  {
    question: 'Does Global Task Hub guarantee earnings?',
    answer: 'No. Task availability, approval, rewards, and payout timing depend on each third-party provider. Review the provider’s terms and only take part when the fee and task make sense for you.'
  },
  {
    question: 'What if a paid task is unavailable?',
    answer: 'If access cannot be granted or a task becomes unavailable, we record it for manual refund review. M-Pesa reversals are not automatic and may require follow-up.'
  },
  {
    question: 'How do affiliate links work?',
    answer: 'Some partner links may earn Global Task Hub a referral fee. That does not change the provider’s terms or guarantee a task, approval, or income.'
  }
];

export default function HomePage() {
  return (
    <main className="landing-page">
      <header className="site-header">
        <div className="site-header-inner">
          <Brand width={224} />
          <nav className="site-nav" aria-label="Main navigation">
            <a href="#opportunities">Opportunities</a>
            <a href="#how-it-works">How it works</a>
            <a href="#fees">Fees</a>
            <a href="#faq">FAQs</a>
            <Link href="/login">Sign in</Link>
            <Link className="button button-small" href="/register">Join · KES 100</Link>
          </nav>
        </div>
      </header>

      <section className="landing-hero">
        <div className="hero-copy">
          <p className="eyebrow">A CLEARER WAY TO EXPLORE ONLINE TASKS</p>
          <h1>
            Find tasks that fit your day.
            <span> Know the cost before you begin.</span>
          </h1>
          <p className="hero-lede">
            Explore reviews, surveys, and learning opportunities. Browse the
            task title first, then decide whether the full details are worth
            unlocking for you.
          </p>
          <div className="button-row">
            <Link className="button" href="/register">Create an account · KES 100</Link>
            <a className="quiet-link" href="#how-it-works">See how it works <span aria-hidden="true">↓</span></a>
          </div>
          <p className="hero-small-print">
            {isFrontendDemoMode()
              ? 'Interactive preview only. No real payments or task submissions are made.'
              : 'KES 80 to unlock each task. Provider terms apply; earnings are not guaranteed.'}
          </p>
        </div>

        <div className="hero-art" aria-label="How Global Task Hub fees work">
          <span className="hero-shape hero-shape-sun" aria-hidden="true" />
          <span className="hero-shape hero-shape-leaf" aria-hidden="true" />
          <div className="fee-preview">
            <div className="fee-preview-top">
              <span className="fee-preview-mark" aria-hidden="true">G</span>
              <span className="preview-label">THE COST, UP FRONT</span>
            </div>
            <h2>Choose with clarity.</h2>
            <p className="fee-preview-intro">Two simple fees. No surprise task unlocks.</p>
            <div className="fee-preview-row">
              <span className="fee-step">01</span>
              <span className="fee-preview-copy">
                <strong>Create your account</strong>
                <small>One-time registration</small>
              </span>
              <strong className="fee-amount">KES 100</strong>
            </div>
            <div className="fee-preview-row">
              <span className="fee-step fee-step-warm">02</span>
              <span className="fee-preview-copy">
                <strong>Unlock a task</strong>
                <small>Only for the task you choose</small>
              </span>
              <strong className="fee-amount">KES 80</strong>
            </div>
            <div className="fee-preview-footer">
              <span aria-hidden="true">✓</span>
              <span>M-Pesa checkout</span>
            </div>
          </div>
          <div className="hero-note">
            <span className="hero-note-dot" aria-hidden="true" />
            <span>Take your time. The choice is yours.</span>
          </div>
        </div>
      </section>

      <section className="trust-strip" aria-label="Platform principles">
        <p><span aria-hidden="true">✓</span> Fees shown before checkout</p>
        <p><span aria-hidden="true">✓</span> {isFrontendDemoMode()
          ? 'Preview checkout · no charge'
          : 'M-Pesa payment confirmation'}</p>
        <p><span aria-hidden="true">✓</span> No promised earnings</p>
      </section>

      <section className="opportunities-section" id="opportunities">
        <div className="section-intro">
          <p className="eyebrow">WAYS TO TAKE PART</p>
          <h2>Different tasks. Your call.</h2>
          <p>
            Explore a range of online opportunity types, from reviews to
            learning activities. Availability changes, and open tasks are shown
            in your member workspace.
          </p>
        </div>
        <div className="opportunity-grid">
          {opportunityTypes.map((item, index) => (
            <article className="opportunity-card" key={item.title}>
              <div className="opportunity-card-top">
                <span className="opportunity-icon" aria-hidden="true">{item.icon}</span>
                <span className="opportunity-index">0{index + 1}</span>
              </div>
              <h3>{item.title}</h3>
              <p>{item.description}</p>
              <Link href="/register">Explore the platform <span aria-hidden="true">→</span></Link>
            </article>
          ))}
        </div>
        <p className="section-footnote">
          These are categories, not a promise that a specific task is currently open.
        </p>
      </section>

      <section className="fees-section" id="fees">
        <div className="section-intro">
          <p className="eyebrow">NO GUESSWORK</p>
          <h2>Understand the fees before you sign up.</h2>
          <p>
            We put the costs here so you can make an informed choice before
            creating an account or opening any task.
          </p>
        </div>
        <div className="fees-grid">
          <article className="fee-card">
            <span className="fee-card-label">ONE TIME</span>
            <h3>Registration</h3>
            <p className="fee-card-price">KES 100</p>
            <p>Paid once when you create your member account.</p>
          </article>
          <article className="fee-card fee-card-featured">
            <span className="fee-card-label">PER TASK</span>
            <h3>Task access</h3>
            <p className="fee-card-price">KES 80</p>
            <p>Paid only when you choose to unlock a task’s full details.</p>
          </article>
        </div>
        <p className="fees-disclaimer">
          Task rewards and payouts are set by third-party providers. A task fee
          does not guarantee approval, reimbursement, or income. If access
          cannot be granted, a manual refund review is recorded.
        </p>
      </section>

      <section className="how-section" id="how-it-works">
        <div className="section-intro">
          <p className="eyebrow">A SIMPLE PROCESS</p>
          <h2>Three steps, with the costs made clear.</h2>
        </div>
        <div className="steps-grid">
          <article>
            <span className="step-number">01</span>
            <h3>Create your account</h3>
            <p>Register with a one-time KES 100 M-Pesa payment.</p>
          </article>
          <article>
            <span className="step-number">02</span>
            <h3>Choose a task to unlock</h3>
            <p>See the title and KES 80 access fee before paying to read full instructions.</p>
          </article>
          <article>
            <span className="step-number">03</span>
            <h3>Complete and submit</h3>
            <p>Follow the provider’s terms. Approval and any payout depend on that provider.</p>
          </article>
        </div>
      </section>

      <section className="faq-section" id="faq">
        <div className="section-intro">
          <p className="eyebrow">GOOD TO KNOW</p>
          <h2>Questions, answered plainly.</h2>
        </div>
        <div className="faq-list">
          {frequentlyAskedQuestions.map(item => (
            <details key={item.question}>
              <summary>{item.question}<span aria-hidden="true">+</span></summary>
              <p>{item.answer}</p>
            </details>
          ))}
        </div>
      </section>

      <section className="affiliate-section" id="about">
        <div>
          <p className="eyebrow">PARTNER LINKS & DISCLOSURE</p>
          <h2>Clear about how referrals work.</h2>
        </div>
        <p>
          Some partner offers may use affiliate links. If you choose to use
          one, Global Task Hub may receive a referral fee. This does not change
          the provider&apos;s terms or guarantee a task, approval, or income.
        </p>
      </section>

      <section className="landing-cta">
        <div>
          <p className="eyebrow">READY WHEN YOU ARE</p>
          <h2>Start with the information you need.</h2>
          <p>Review the fees, create your account, and explore opportunities at your own pace.</p>
        </div>
        <Link className="button button-light" href="/register">Join for KES 100 <span aria-hidden="true">→</span></Link>
      </section>

      <footer className="site-footer">
        <div className="footer-brand">
          <Brand width={180} />
          <p>Explore tasks. Find opportunities. Grow globally.</p>
        </div>
        <nav aria-label="Footer navigation">
          <a href="#opportunities">Opportunities</a>
          <a href="#fees">Fees</a>
          <a href="#faq">FAQs</a>
          <Link href="/login">Sign in</Link>
        </nav>
        <p className="footer-disclosure">
          Global Task Hub may link to third-party affiliate opportunities. Task
          availability, approval, rewards, and payout terms vary. Earnings are
          not guaranteed.
        </p>
      </footer>
    </main>
  );
}
