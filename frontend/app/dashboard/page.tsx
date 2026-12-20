'use client';

import { FormEvent, useEffect, useState } from 'react';
import {
  ApiRequestError,
  apiRequest,
  getSessionToken,
  isLocalDemoSession,
  isMockApiSession
} from '../../lib/api';
import Brand from '../components/brand';

interface Account {
  username: string;
  phone: string;
  country: string;
  activated: boolean;
}

interface Task {
  id: number;
  title: string;
  description?: string;
  category?: string;
  location?: string | null;
  rewardAmount?: number;
  currency: string;
  status: string;
  unlocked: boolean;
  accessFee: number;
}

interface TaskDetails extends Task {
  description: string;
  instructions: string;
}

interface TaskPayment {
  taskId: number;
  paymentId: string;
  statusToken: string;
  status: string;
  amount: number;
  currency: string;
}

interface TaskAccessResponse {
  accessGranted?: boolean;
  message: string;
  paymentId?: string;
  statusToken?: string;
  status?: string;
  amount?: number;
  currency?: string;
}

const activities = [
  { name: 'AI Training', category: 'Learning' },
  { name: 'Walk and Earn', category: 'Other' },
  { name: 'App Rating', category: 'Reviews' },
  { name: 'Paid Surveys', category: 'Surveys' },
  { name: 'YouTube Tasks', category: 'Content' },
  { name: 'TikTok Tasks', category: 'Content' },
  { name: 'Teach Swahili', category: 'Learning' },
  { name: 'Product Reviews', category: 'Reviews' },
  { name: 'App Testing', category: 'Reviews' },
  { name: 'Online Learning and Quizzes', category: 'Learning' },
  { name: 'Daily Rewards', category: 'Other' },
  { name: 'Spin and Rewards', category: 'Other' },
  { name: 'Chat With Foreigners', category: 'Other' },
  { name: 'Forex Learning', category: 'Learning' },
  { name: 'Forex Signals', category: 'Learning' },
  { name: 'Freelancing', category: 'Content' },
  { name: 'Online Writing', category: 'Content' }
];
const activityCategories = ['All', 'Reviews', 'Surveys', 'Learning', 'Content', 'Other'];
const categoryIcons: Record<string, string> = {
  Reviews: '✎',
  Surveys: '▤',
  Learning: '⌁',
  Content: '↗',
  Other: '•'
};

export default function DashboardPage() {
  const [account, setAccount] = useState<Account>();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [selectedTask, setSelectedTask] = useState<Task>();
  const [taskDetails, setTaskDetails] = useState<TaskDetails>();
  const [taskPayment, setTaskPayment] = useState<TaskPayment>();
  const [submission, setSubmission] = useState('');
  const [stayAttested, setStayAttested] = useState(false);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [loadingDetails, setLoadingDetails] = useState(false);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('All');
  const [demoSession, setDemoSession] = useState(false);
  const [mockApiSession, setMockApiSession] = useState(false);

  useEffect(() => {
    setDemoSession(isLocalDemoSession());
    setMockApiSession(isMockApiSession());
    const token = getSessionToken();
    if (!token) {
      window.location.replace('/login');
      return;
    }
    Promise.all([
      apiRequest<{ user: Account }>('/api/me', {}, token),
      apiRequest<{ tasks: Task[] }>('/api/tasks', {}, token)
    ]).then(([accountResult, taskResult]) => {
      setAccount(accountResult.user);
      setTasks(taskResult.tasks);
    }).catch(error => {
      if (error instanceof ApiRequestError && [401, 402].includes(error.status)) {
        window.sessionStorage.removeItem('gth_token');
        window.location.replace(error.status === 402 ? '/register' : '/login');
        return;
      }
      setMessage(error instanceof Error ? error.message : 'Could not load dashboard.');
    });
  }, []);

  useEffect(() => {
    const paymentId = taskPayment?.paymentId;
    const statusToken = taskPayment?.statusToken;
    const taskId = taskPayment?.taskId;
    if (!paymentId || !statusToken || !taskId) return;
    let active = true;
    let timer: number | undefined;

    async function checkStatus() {
      try {
        const status = await apiRequest<{ status: string; message: string }>(
          `/api/payments/${paymentId}/status`,
          {},
          statusToken
        );
        if (!active) return;
        setTaskPayment(current => current
          ? { ...current, status: status.status }
          : current);
        setMessage(status.message);
        if (status.status === 'paid') {
          const token = getSessionToken();
          if (token) {
            const refreshed = await apiRequest<{ tasks: Task[] }>('/api/tasks', {}, token);
            if (!active) return;
            setTasks(refreshed.tasks);
            const unlockedTask = refreshed.tasks.find(task => task.id === taskId);
            if (unlockedTask?.unlocked) {
              const details = await apiRequest<{ task: TaskDetails }>(
                `/api/tasks/${taskId}`,
                {},
                token
              );
              if (!active) return;
              setTaskDetails(details.task);
              setMessage('Payment confirmed. Task details are now available.');
            }
          }
          return;
        }
        if (['failed', 'refund_requested'].includes(status.status)) return;
      } catch (error) {
        if (!active) return;
        if (error instanceof ApiRequestError && [401, 403].includes(error.status)) {
          setMessage('This payment status link expired. Start checkout again to retrieve the latest status.');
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
  }, [taskPayment?.paymentId, taskPayment?.statusToken]);

  async function chooseActivity(name: string) {
    const task = tasks.find(item => item.title === name);
    setSelectedTask(task);
    setTaskDetails(undefined);
    setTaskPayment(undefined);
    setSubmission('');
    setStayAttested(false);
    setMessage(task ? '' : `${name} is not open right now. Check back for future tasks.`);
    if (!task?.unlocked) return;

    const token = getSessionToken();
    if (!token) {
      window.location.replace('/login');
      return;
    }
    setLoadingDetails(true);
    try {
      const result = await apiRequest<{ task: TaskDetails }>(
        `/api/tasks/${task.id}`,
        {},
        token
      );
      setTaskDetails(result.task);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not load task details.');
    } finally {
      setLoadingDetails(false);
    }
  }

  async function startTaskAccess() {
    if (!selectedTask) return;
    const token = getSessionToken();
    if (!token) {
      window.location.replace('/login');
      return;
    }
    setBusy(true);
    setMessage(
      isLocalDemoSession() || isMockApiSession()
        ? 'Unlocking sample task…'
        : 'Starting M-Pesa checkout…'
    );
    try {
      const result = await apiRequest<TaskAccessResponse>(
        `/api/tasks/${selectedTask.id}/access`,
        {
          method: 'POST',
          body: JSON.stringify({
            stayAttested: selectedTask.category === 'hotel_review' && stayAttested
          })
        },
        token
      );
      if (result.accessGranted) {
        const details = await apiRequest<{ task: TaskDetails }>(
          `/api/tasks/${selectedTask.id}`,
          {},
          token
        );
        setTaskDetails(details.task);
        setTasks(current => current.map(task => task.id === selectedTask.id
          ? { ...task, unlocked: true }
          : task));
        setMessage(result.message);
      } else if (result.paymentId && result.statusToken) {
        setTaskPayment({
          taskId: selectedTask.id,
          paymentId: result.paymentId,
          statusToken: result.statusToken,
          status: result.status || 'initiating',
          amount: result.amount || selectedTask.accessFee,
          currency: result.currency || 'KES'
        });
        setMessage(result.message);
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not start task checkout.');
    } finally {
      setBusy(false);
    }
  }

  async function submitTask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedTask || !taskDetails) return;
    const token = getSessionToken();
    if (!token) {
      window.location.replace('/login');
      return;
    }
    setBusy(true);
    setMessage(mockApiSession ? 'Submitting to the in-memory mock…' : 'Submitting your work…');
    try {
      const result = await apiRequest<{ message: string }>(
        `/api/tasks/${selectedTask.id}/submissions`,
        {
          method: 'POST',
          body: JSON.stringify({
            submission,
            stayAttested: taskDetails.category === 'hotel_review' && stayAttested
          })
        },
        token
      );
      setMessage(result.message);
      setSubmission('');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Submission failed.');
    } finally {
      setBusy(false);
    }
  }

  const visibleActivities = activities.filter(activity =>
    activity.name.toLowerCase().includes(search.toLowerCase()) &&
    (category === 'All' || activity.category === category)
  );
  const visibleHotelTasks = tasks.filter(task =>
    task.category === 'hotel_review' &&
    (category === 'All' || category === 'Reviews') &&
    `${task.title} ${task.location || ''}`.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <main className="dashboard-page">
      <header className="dashboard-header">
        <Brand width={208} />
        <div className="header-actions">
          <span>{account?.username || 'My account'}</span>
          <button
            className="button button-secondary button-small"
            onClick={() => {
              window.sessionStorage.removeItem('gth_token');
              window.location.assign('/login');
            }}
          >
            Sign out
          </button>
        </div>
      </header>
      <div className="dashboard-layout">
        <aside className="dashboard-sidebar">
          <p className="eyebrow">YOUR WORKSPACE</p>
          <a href="#overview">Dashboard</a>
          <a href="#activities">All activities</a>
          <a href="#account">My profile</a>
          <span className="sidebar-muted">
            {mockApiSession
              ? 'Mock API · no real payments'
              : demoSession
                ? 'Demo mode · no real payments'
                : 'Payments handled through M-Pesa'}
          </span>
        </aside>
        <section className="dashboard-main" id="overview">
          <div className="dashboard-welcome">
            <p className="eyebrow">YOUR OPPORTUNITY LIST</p>
            <h1>Welcome{account ? `, ${account.username}` : ''}!</h1>
            <p>
              {demoSession
                ? 'Explore sample tasks and preview the access and submission flow.'
                : mockApiSession
                  ? 'Explore test tasks through the in-memory mock API. No real payments are made.'
                  : 'Browse available tasks, then unlock the full details with M-Pesa.'}
            </p>
            {(demoSession || mockApiSession) && (
              <p className="fine-print">
                {mockApiSession
                  ? 'Mock API: task access and payment confirmation are simulated. No real charge or provider request occurs.'
                  : 'Local demo: task access and submissions are simulated. Nothing is charged, stored, or sent to a provider.'}
              </p>
            )}
            {account && (
              <p className="account-meta" id="account">
                {account.phone} · {account.country} · Account {account.activated ? 'activated' : 'not activated'}
              </p>
            )}
          </div>
          <div className="stats-grid">
            <article className="stat-card"><span>Tasks open now</span><strong>{tasks.length}</strong></article>
            <article className="stat-card"><span>Submissions</span><strong>—</strong><small>Submission history is not available yet</small></article>
            <article className="stat-card"><span>Earnings</span><strong>Not tracked</strong><small>Rewards depend on each task provider</small></article>
          </div>
          <section className="panel" id="activities">
            <div className="section-heading">
              <div>
                <p className="eyebrow">EXPLORE</p>
                <h2>Explore tasks</h2>
              </div>
              <input
                className="search-input"
                value={search}
                onChange={event => setSearch(event.target.value)}
                placeholder="Search activities"
                aria-label="Search activities"
              />
            </div>
            <p className="muted">
              {demoSession || mockApiSession
                ? 'Explore sample tasks, preview simulated unlocks, and try a submission. Nothing is charged or sent to a provider.'
                : 'Task titles and access fees are visible before checkout. Full instructions stay locked until payment is confirmed.'}
            </p>
            <div className="category-filters" aria-label="Filter task categories">
              {activityCategories.map(item => (
                <button
                  type="button"
                  className={category === item ? 'category-filter active' : 'category-filter'}
                  aria-pressed={category === item}
                  key={item}
                  onClick={() => setCategory(item)}
                >
                  {item}
                </button>
              ))}
            </div>
            {visibleHotelTasks.length > 0 && (
              <section className="hotel-jobs" aria-labelledby="hotel-jobs-heading">
                <div className="hotel-jobs-heading">
                  <div>
                    <p className="eyebrow">HOTEL STAY FEEDBACK</p>
                    <h3 id="hotel-jobs-heading">Share an honest account of a stay</h3>
                  </div>
                  <p>Private feedback only. A completed stay is required.</p>
                </div>
                <div className="hotel-job-grid">
                  {visibleHotelTasks.map(task => (
                    <article className="hotel-job-card" key={task.id}>
                      <div className="hotel-job-cover">
                        <span className="hotel-job-cover-tag">HOTEL STAY</span>
                        <span className="hotel-job-cover-mark" aria-hidden="true">⌂</span>
                        <span className="hotel-job-location">{task.location}</span>
                      </div>
                      <div className="hotel-job-content">
                        <div className="hotel-job-title-row">
                          <h4>{task.title}</h4>
                          <span className={task.unlocked ? 'availability-pill open' : 'availability-pill'}>
                            {task.unlocked ? 'Access granted' : 'Previous guests'}
                          </span>
                        </div>
                        <p>Private, first-hand feedback for guests with a completed stay.</p>
                        <div className="hotel-job-values">
                          <div>
                            <span>Provider reward</span>
                            <strong>+ KES {task.rewardAmount}</strong>
                          </div>
                          <div>
                            <span>Task unlock</span>
                            <strong>KES {task.accessFee}</strong>
                          </div>
                        </div>
                        <p className="hotel-job-terms">
                          Stay is self-attested, not independently verified. Reward is subject to provider review and approval.
                        </p>
                        <button
                          className="button button-secondary hotel-job-action"
                          type="button"
                          onClick={() => void chooseActivity(task.title)}
                        >
                          {task.unlocked ? 'Open feedback task' : 'View task & unlock'}
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              </section>
            )}
            <div className="activity-cards">
              {visibleActivities.map(activity => {
                const task = tasks.find(item => item.title === activity.name);
                return (
                  <button
                    className="activity-card"
                    key={activity.name}
                    onClick={() => void chooseActivity(activity.name)}
                  >
                    <span className="activity-card-top">
                      <span className="activity-icon" aria-hidden="true">
                        {categoryIcons[activity.category]}
                      </span>
                      <span className="activity-category">{activity.category}</span>
                    </span>
                    <strong>{activity.name}</strong>
                    <span className={task ? 'availability-pill open' : 'availability-pill'}>
                      {!task ? 'Not open' : task.unlocked ? 'Access granted' : `KES ${task.accessFee} access`}
                    </span>
                  </button>
                );
              })}
              {!visibleActivities.length && !visibleHotelTasks.length && (
                <p className="empty-state">No activities match this search.</p>
              )}
            </div>
          </section>
          {selectedTask && (
            <section className="panel task-panel">
              <button
                className="text-button"
                onClick={() => {
                  setSelectedTask(undefined);
                  setTaskDetails(undefined);
                  setTaskPayment(undefined);
                }}
              >
                ← Close task
              </button>
              <p className="eyebrow">
                {taskDetails ? `AVAILABLE TASK · ${taskDetails.currency}` : 'TASK ACCESS'}
              </p>
              <h2>{selectedTask.title}</h2>
              {loadingDetails ? (
                <p className="muted">Loading task details…</p>
              ) : taskDetails ? (
                <>
                  {taskDetails.category === 'hotel_review' && (
                    <div className="hotel-review-reward">
                      <strong>Provider reward: KES {taskDetails.rewardAmount}</strong>
                      <span>Subject to provider review and approval; not guaranteed.</span>
                    </div>
                  )}
                  <p>{taskDetails.description}</p>
                  <p className="task-instructions">{taskDetails.instructions}</p>
                  <form className="form-stack" onSubmit={submitTask}>
                    <label>
                      Your submission
                      <textarea
                        minLength={20}
                        maxLength={5000}
                        value={submission}
                        onChange={event => setSubmission(event.target.value)}
                        required
                        placeholder="Write at least 20 characters…"
                      />
                    </label>
                    {taskDetails.category === 'hotel_review' && (
                      <label className="stay-attestation">
                        <input
                          type="checkbox"
                          checked={stayAttested}
                          onChange={event => setStayAttested(event.target.checked)}
                          required
                        />
                        <span>
                          I personally stayed at this property and this is my honest, first-hand feedback.
                          <small>This is self-attested and is not independently verified.</small>
                        </span>
                      </label>
                    )}
                    <button className="button" disabled={busy}>
                      {busy
                        ? 'Submitting…'
                        : demoSession || mockApiSession
                          ? 'Preview submission'
                          : 'Submit for review'}
                    </button>
                  </form>
                </>
              ) : (
                <div className="task-paywall">
                  <p>{demoSession
                    ? 'Preview task access here; the demo will not make a payment.'
                    : 'Task instructions and full details are available after a one-time access payment.'}</p>
                  {selectedTask.category === 'hotel_review' && (
                    <label className="stay-attestation">
                      <input
                        type="checkbox"
                        checked={stayAttested}
                        onChange={event => setStayAttested(event.target.checked)}
                        required
                      />
                      <span>
                        I have completed a stay at this property and want to share private, first-hand feedback.
                        <small>Only continue if this is true. This stay is self-attested, not independently verified.</small>
                      </span>
                    </label>
                  )}
                  <strong>
                    KES {selectedTask.accessFee} · {mockApiSession
                      ? 'simulated mock unlock'
                      : demoSession
                        ? 'simulated demo unlock'
                        : 'M-Pesa'}
                  </strong>
                  {taskPayment && (
                    <p className="payment-status">
                      Payment status: {taskPayment.status.replace('_', ' ')}
                    </p>
                  )}
                  {(!taskPayment || taskPayment.status === 'failed') && (
                    <button
                      className="button"
                      onClick={startTaskAccess}
                      disabled={busy || (selectedTask.category === 'hotel_review' && !stayAttested)}
                    >
                      {busy
                        ? 'Please wait…'
                        : taskPayment?.status === 'failed'
                          ? 'Try payment again'
                            : (demoSession || mockApiSession)
                              ? `Preview KES ${selectedTask.accessFee} unlock`
                              : `Pay KES ${selectedTask.accessFee} to unlock`}
                    </button>
                  )}
                </div>
              )}
              <p className="form-message" role="status">{message}</p>
            </section>
          )}
          {!selectedTask && message && <p className="form-message" role="status">{message}</p>}
          <aside className="affiliate-disclosure">
            <strong>Partner and earnings note</strong>
            <p>
              Some opportunities may include affiliate links. A referral fee
              does not guarantee task approval or income. Check provider terms
              before participating.
            </p>
          </aside>
        </section>
      </div>
    </main>
  );
}
