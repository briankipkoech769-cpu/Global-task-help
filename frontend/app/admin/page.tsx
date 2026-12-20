'use client';

import Link from 'next/link';
import { FormEvent, useEffect, useState } from 'react';
import { ApiRequestError, apiRequest, getSessionToken } from '../../lib/api';
import Brand from '../components/brand';

interface Admin {
  id: number;
  username: string;
  country: string;
  role: string;
  status: string;
  created_at: string;
  permissions: string | null;
}

const sections = [
  'Dashboard Overview', 'Analytics & Reports', 'Recent Activity',
  'All Users', 'Access Control', 'Admin Accounts', 'Admin Referrals',
  'Manage Tasks', 'Task Submissions', 'Transactions', 'Withdrawals',
  'Earnings & Commissions', 'Support Centre', 'Platform Settings',
  'Security & Audit Logs'
];
const permissionOptions = ['users', 'tasks', 'referrals', 'reviews', 'reports'];

export default function AdminPage() {
  const [section, setSection] = useState('Dashboard Overview');
  const [admins, setAdmins] = useState<Admin[]>([]);
  const [message, setMessage] = useState('Verifying administrator access…');
  const [authorized, setAuthorized] = useState(false);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);

  async function loadAdmins(token: string) {
    const result = await apiRequest<{ admins: Admin[] }>(
      '/api/admin/sub-admins',
      {},
      token
    );
    setAdmins(result.admins);
  }

  useEffect(() => {
    const token = getSessionToken();
    if (!token) {
      window.location.replace('/login');
      return;
    }
    apiRequest<{ admin: { role: string } }>('/api/admin/me', {}, token)
      .then(async result => {
        if (result.admin.role !== 'owner') {
          window.location.replace('/dashboard');
          return;
        }
        await loadAdmins(token);
        setAuthorized(true);
        setMessage('');
      })
      .catch(error => {
        if (error instanceof ApiRequestError && error.status === 401) {
          window.sessionStorage.removeItem('gth_token');
          window.location.replace('/login');
          return;
        }
        setMessage(error instanceof Error ? error.message : 'Could not verify access.');
      });
  }, []);

  async function changeStatus(admin: Admin) {
    const token = getSessionToken();
    if (!token) {
      window.location.replace('/login');
      return;
    }
    const nextStatus = admin.status === 'active' ? 'suspended' : 'active';
    try {
      await apiRequest(
        `/api/admin/sub-admins/${admin.id}/status`,
        {
          method: 'PATCH',
          body: JSON.stringify({ status: nextStatus })
        },
        token
      );
      await loadAdmins(token);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not update administrator.');
    }
  }

  async function createAdmin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const htmlForm = event.currentTarget;
    const form = new FormData(htmlForm);
    const permissions = form.getAll('permissions').map(String);
    const token = getSessionToken();
    if (!token) {
      window.location.replace('/login');
      return;
    }
    setSaving(true);
    setMessage('Creating administrator…');
    try {
      await apiRequest('/api/admin/sub-admins', {
        method: 'POST',
        body: JSON.stringify({
          username: String(form.get('username') || '').trim(),
          country: form.get('country'),
          phone: String(form.get('phone') || '').trim(),
          password: form.get('password'),
          permissions
        })
      }, token);
      htmlForm.reset();
      setShowForm(false);
      await loadAdmins(token);
      setMessage('Sub-admin account created successfully.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not create administrator.');
    } finally {
      setSaving(false);
    }
  }

  const shownAdmins = admins.filter(admin =>
    `${admin.username} ${admin.country}`.toLowerCase().includes(search.toLowerCase()) &&
    (!statusFilter || admin.status === statusFilter)
  );

  return (
    <main className="admin-page">
      <aside className="admin-sidebar">
        <Brand width={210} className="admin-brand" />
        <p className="eyebrow">ADMINISTRATION</p>
        {sections.map(item => (
          <button
            className={section === item ? 'admin-nav active' : 'admin-nav'}
            key={item}
            onClick={() => setSection(item)}
          >
            {item}
          </button>
        ))}
        <button
          className="admin-nav admin-logout"
          onClick={() => {
            window.sessionStorage.removeItem('gth_token');
            window.location.assign('/login');
          }}
        >
          Sign out
        </button>
      </aside>
      <section className="admin-main">
        <header className="admin-topbar">
          <div><strong>{section}</strong><small>Global Task Hub · Main Owner</small></div>
          <Link href="/dashboard">Member dashboard</Link>
        </header>
        <div className="admin-content">
          {!authorized ? (
            <p className="form-message" role="status">{message}</p>
          ) : section === 'Admin Accounts' ? (
            <>
              <div className="section-heading">
                <div><p className="eyebrow">USER & ADMINISTRATION</p><h1>Sub-admin accounts</h1></div>
                <button className="button" onClick={() => setShowForm(value => !value)}>
                  {showForm ? 'Cancel' : 'Add sub-admin'}
                </button>
              </div>
              {showForm && (
                <form className="panel form-stack admin-form" onSubmit={createAdmin}>
                  <label>Username<input name="username" minLength={3} required /></label>
                  <label>Country<input name="country" required /></label>
                  <label>Phone (international format)<input name="phone" placeholder="+254712345678" required /></label>
                  <label>Password<input name="password" type="password" minLength={8} required /></label>
                  <fieldset>
                    <legend>Permissions</legend>
                    <div className="permission-list">
                      {permissionOptions.map(permission => (
                        <label key={permission}>
                          <input type="checkbox" name="permissions" value={permission} />
                          {permission}
                        </label>
                      ))}
                    </div>
                  </fieldset>
                  <button className="button" disabled={saving}>
                    {saving ? 'Creating…' : 'Create sub-admin'}
                  </button>
                </form>
              )}
              <div className="toolbar">
                <input value={search} onChange={event => setSearch(event.target.value)} placeholder="Search administrators" />
                <select value={statusFilter} onChange={event => setStatusFilter(event.target.value)}>
                  <option value="">All statuses</option>
                  <option value="active">Active</option>
                  <option value="suspended">Suspended</option>
                </select>
              </div>
              <div className="table-scroll">
                <table>
                  <thead><tr><th>Username</th><th>Country</th><th>Status</th><th>Permissions</th><th>Action</th></tr></thead>
                  <tbody>
                    {shownAdmins.map(admin => (
                      <tr key={admin.id}>
                        <td>{admin.username}</td>
                        <td>{admin.country}</td>
                        <td><span className={`status-pill ${admin.status}`}>{admin.status}</span></td>
                        <td>{admin.permissions || 'None'}</td>
                        <td>
                          <button className="text-button" onClick={() => void changeStatus(admin)}>
                            {admin.status === 'active' ? 'Suspend' : 'Reactivate'}
                          </button>
                        </td>
                      </tr>
                    ))}
                    {!shownAdmins.length && <tr><td colSpan={5}>No administrators found.</td></tr>}
                  </tbody>
                </table>
              </div>
              <p className="form-message" role="status">{message}</p>
            </>
          ) : section === 'Dashboard Overview' ? (
            <>
              <p className="eyebrow">PLATFORM OVERVIEW</p>
              <h1>Welcome to the admin dashboard</h1>
              <p className="muted">Manage administrator access and review configured platform sections.</p>
              <div className="stats-grid">
                <article className="stat-card"><span>Sub-admin accounts</span><strong>{admins.length}</strong></article>
                <article className="stat-card"><span>Active sub-admins</span><strong>{admins.filter(admin => admin.status === 'active').length}</strong></article>
                <article className="stat-card"><span>Task categories</span><strong>18</strong></article>
              </div>
              <section className="panel">
                <h2>Available management</h2>
                <p>Sub-admin account creation and status controls are connected to the API. Other sections are placeholders and do not modify user or payment data.</p>
                <button className="button" onClick={() => setSection('Admin Accounts')}>Manage sub-admins</button>
              </section>
            </>
          ) : (
            <section className="panel">
              <p className="eyebrow">NOT CONNECTED</p>
              <h1>{section}</h1>
              <p>This section is currently a display placeholder. No user, task, financial, or security records are modified here.</p>
            </section>
          )}
        </div>
      </section>
    </main>
  );
}
