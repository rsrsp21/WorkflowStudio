'use client';

import Link from 'next/link';
import { type FormEvent, useEffect, useState } from 'react';
import type { AuthUser } from '@/src/auth/auth';
import { accountInitials } from './account-initials';
import AdminUserManagement from './admin-user-management';
import OperationsOverview from './operations-overview';
import OrganizationManagement from './organization-management';
import ReviewQueue from './review-queue';
import RuntimeConnectionPanel from './runtime-connection-panel';
import { settingsForRole, settingsHref, settingsSections, type SettingsSection } from './settings-sections';
import StudioPageShell from './studio-page-shell';
import UiIcon from './ui-icon';

type Feedback = { text: string; error?: boolean };

function FormFeedback({ feedback }: { feedback?: Feedback }) {
  if (!feedback) return null;
  return <p className={feedback.error ? 'settings-message error' : 'settings-message'} role={feedback.error ? 'alert' : 'status'}>{feedback.text}</p>;
}

function ProfileSettings({ user, onSave }: { user: AuthUser; onSave: (user: AuthUser) => void }) {
  const [name, setName] = useState(user.name);
  const [position, setPosition] = useState(user.position);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<Feedback>();
  const dirty = name.trim() !== user.name || position.trim() !== user.position;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!dirty || busy) return;
    setBusy(true);
    setFeedback(undefined);
    try {
      const response = await fetch('/api/auth/me', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'profile', name: name.trim(), position: position.trim() })
      });
      const result = await response.json() as { user?: AuthUser; errors?: string[] };
      if (!response.ok || !result.user) throw new Error(result.errors?.[0] || 'Profile could not be saved.');
      setName(result.user.name);
      setPosition(result.user.position);
      onSave(result.user);
      setFeedback({ text: 'Profile saved.' });
    } catch (error) {
      setFeedback({ text: error instanceof Error ? error.message : 'Profile could not be saved.', error: true });
    } finally { setBusy(false); }
  }

  return <>
    <section className="settings-profile-card">
      <div className="settings-identity">
        <span className="account-avatar" aria-hidden="true">{accountInitials(user.name)}</span>
        <div><strong>{user.name}</strong><span>{user.position}</span></div>
      </div>
      <dl>
        <div><dt>Sign-in email</dt><dd>{user.email}</dd></div>
        <div><dt>Workspace role</dt><dd>{user.role}</dd></div>
      </dl>
    </section>
    <form className="profile-settings-section" onSubmit={submit}>
      <h3>Personal details</h3>
      <div className="profile-two-fields">
        <label htmlFor="profile-name">Full name
          <input id="profile-name" autoComplete="name" value={name} minLength={2} maxLength={100} onChange={(event) => { setName(event.target.value); setFeedback(undefined); }} required disabled={busy} />
        </label>
        <label htmlFor="profile-position">Position
          <input id="profile-position" autoComplete="organization-title" value={position} minLength={2} maxLength={80} onChange={(event) => { setPosition(event.target.value); setFeedback(undefined); }} required disabled={busy} />
        </label>
      </div>
      <div className="settings-form-footer">
        <div>{feedback ? <FormFeedback feedback={feedback} /> : <p>{dirty ? 'You have unsaved changes.' : 'Changes to your name or position can be saved here.'}</p>}</div>
        <button className="dash-button primary" type="submit" disabled={busy || !dirty || name.trim().length < 2 || position.trim().length < 2}>
          {busy ? 'Saving…' : 'Save changes'}
        </button>
      </div>
    </form>
  </>;
}

const themeOptions = [
  { value: 'system', label: 'System', description: 'Follow your device', icon: 'system' },
  { value: 'light', label: 'Light', description: 'Use a light background', icon: 'sun' },
  { value: 'dark', label: 'Dark', description: 'Use a dark background', icon: 'moon' }
] as const;
type Theme = (typeof themeOptions)[number]['value'];
const themeStorageKey = 'workflow-studio-theme';

function applyTheme(value: Theme) {
  const resolved = value === 'system' ? (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light') : value;
  window.localStorage.setItem(themeStorageKey, value);
  document.cookie = `${themeStorageKey}=${value}; Path=/; Max-Age=31536000; SameSite=Lax`;
  document.documentElement.dataset.theme = resolved;
}

function AppearanceSettings() {
  const [theme, setTheme] = useState<Theme>('system');
  useEffect(() => {
    const timer = window.setTimeout(() => {
      const saved = window.localStorage.getItem(themeStorageKey);
      if (saved === 'light' || saved === 'dark') setTheme(saved);
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  function chooseTheme(value: Theme) {
    applyTheme(value);
    setTheme(value);
  }

  return <fieldset className="profile-settings-section settings-theme">
    <legend>Color theme</legend>
    <div className="settings-theme-options">
      {themeOptions.map(({ value, label, description, icon }) => <label key={value} className={theme === value ? 'selected' : undefined}>
        <span className="settings-theme-selector"><UiIcon name={icon} /><input type="radio" name="studio-theme" value={value} checked={theme === value} onChange={() => chooseTheme(value)} /></span>
        <span><strong>{label}</strong><small>{description}</small></span>
      </label>)}
    </div>
    <p>Theme changes apply immediately.</p>
  </fieldset>;
}

function PasswordField({ id, label, value, autoComplete, onChange, disabled }: {
  id: string; label: string; value: string; autoComplete: string; onChange: (value: string) => void; disabled: boolean;
}) {
  const [visible, setVisible] = useState(false);
  return <label htmlFor={id}>{label}
    <span className="profile-password-field">
      <input id={id} type={visible ? 'text' : 'password'} value={value} autoComplete={autoComplete} onChange={(event) => onChange(event.target.value)} required disabled={disabled} />
      <button type="button" aria-label={visible ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`} onClick={() => setVisible((current) => !current)}>
        <UiIcon name={visible ? 'eye-off' : 'eye'} />
      </button>
    </span>
  </label>;
}

function SecuritySettings() {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<Feedback>();
  const matches = newPassword === confirmPassword;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !currentPassword || newPassword.length < 8 || !matches) return;
    setBusy(true);
    setFeedback(undefined);
    try {
      const response = await fetch('/api/auth/me', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'password', currentPassword, newPassword })
      });
      const result = await response.json() as { errors?: string[] };
      if (!response.ok) throw new Error(result.errors?.[0] || 'Password could not be changed.');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setFeedback({ text: 'Password changed.' });
    } catch (error) {
      setFeedback({ text: error instanceof Error ? error.message : 'Password could not be changed.', error: true });
    } finally { setBusy(false); }
  }

  return <form className="profile-settings-section" onSubmit={submit}>
    <h3>Change password</h3>
    <p className="settings-help">Enter your current password and choose a new one with at least eight characters.</p>
    <PasswordField id="profile-current-password" label="Current password" value={currentPassword} autoComplete="current-password" onChange={setCurrentPassword} disabled={busy} />
    <div className="profile-two-fields">
      <PasswordField id="profile-new-password" label="New password" value={newPassword} autoComplete="new-password" onChange={setNewPassword} disabled={busy} />
      <PasswordField id="profile-confirm-password" label="Confirm new password" value={confirmPassword} autoComplete="new-password" onChange={setConfirmPassword} disabled={busy} />
    </div>
    <div className="settings-form-footer">
      <div><FormFeedback feedback={confirmPassword && !matches ? { text: 'The new passwords do not match.', error: true } : feedback} /></div>
      <button className="dash-button primary" type="submit" disabled={busy || !currentPassword || newPassword.length < 8 || !matches}>{busy ? 'Updating…' : 'Change password'}</button>
    </div>
  </form>;
}

function DataSettings() {
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<Feedback>();

  async function restore(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file || busy) return;
    const form = event.currentTarget;
    setBusy(true);
    setFeedback(undefined);
    try {
      const response = await fetch('/api/account/backup', { method: 'POST', headers: { 'content-type': 'application/json' }, body: await file.text() });
      const result = await response.json() as { restored?: Record<string, number>; errors?: string[] };
      if (!response.ok || !result.restored) throw new Error(result.errors?.join(' ') || 'Backup could not be restored.');
      setFeedback({ text: `Restored ${result.restored.workflows ?? 0} workflows and ${result.restored.runs ?? 0} runs.` });
      setFile(null);
      form.reset();
    } catch (error) {
      setFeedback({ text: error instanceof Error ? error.message : 'Backup could not be restored.', error: true });
    } finally { setBusy(false); }
  }

  return <>
    <section className="profile-settings-section settings-action-row">
      <div><h3>Account backup</h3><p>Download a JSON copy of your workflows, runs, and related account data.</p></div>
      <a className="dash-button secondary" href="/api/account/backup">Download backup</a>
    </section>
    <form className="profile-settings-section" onSubmit={restore}>
      <h3>Restore a backup</h3>
      <p className="settings-help">Choose a Workflow Studio backup file to import into this account.</p>
      <label htmlFor="settings-backup-file">Backup file
        <input id="settings-backup-file" type="file" accept="application/json,.json" disabled={busy} onChange={(event) => {
          setFile(event.target.files?.[0] ?? null);
          setFeedback(undefined);
        }} />
      </label>
      <div className="settings-form-footer">
        <div><FormFeedback feedback={feedback} /></div>
        <button className="dash-button primary" type="submit" disabled={busy || !file}>{busy ? 'Restoring…' : 'Restore backup'}</button>
      </div>
    </form>
    <section className="profile-settings-section settings-action-row">
      <div><h3>Support bundle</h3><p>Download redacted diagnostics to share with support.</p></div>
      <a className="dash-button secondary" href="/api/account/support-bundle">Download support bundle</a>
    </section>
  </>;
}

const settingsGroups = ['Account', 'Workspace', 'Administration'] as const;

export default function AccountSettings({ user, section }: { user: AuthUser; section: SettingsSection }) {
  const [savedUser, setSavedUser] = useState(user);
  const active = settingsSections.find((item) => item.id === section)!;
  const available = settingsForRole(user.role);
  return <StudioPageShell initialUser={savedUser} currentPath={settingsHref(section)} className="studio-settings">
    <header className="studio-page-heading">
      <h1>Settings</h1>
    </header>
    <div className="settings-layout">
      <nav className="settings-navigation" aria-label="Settings sections">
        {settingsGroups.map((group) => {
          const items = available.filter((item) => item.group === group);
          return items.length ? <div className="settings-nav-group" key={group}>
            <p>{group}</p>
            {items.map((item) => <Link key={item.id} href={settingsHref(item.id)} aria-current={item.id === section ? 'page' : undefined}>
              <UiIcon name={item.icon} />{item.title}
            </Link>)}
          </div> : null;
        })}
      </nav>
      <section key={section} className="settings-content" aria-labelledby="settings-section-title">
        <div className="settings-section-title">
          <h2 id="settings-section-title">{active.title}</h2><p>{active.description}</p>
        </div>
        {section === 'profile' && <ProfileSettings user={savedUser} onSave={setSavedUser} />}
        {section === 'appearance' && <AppearanceSettings />}
        {section === 'security' && <SecuritySettings />}
        {section === 'runtime' && <RuntimeConnectionPanel />}
        {section === 'organizations' && <OrganizationManagement />}
        {section === 'data' && <DataSettings />}
        {section === 'reviews' && <ReviewQueue />}
        {section === 'users' && <AdminUserManagement />}
        {section === 'operations' && <OperationsOverview />}
      </section>
    </div>
  </StudioPageShell>;
}
