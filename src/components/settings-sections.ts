import type { UserRole } from '@/src/auth/auth';
import type { UiIconName } from './ui-icon';

type Section = {
  id: string;
  title: string;
  description: string;
  icon: UiIconName;
  group: 'Account' | 'Workspace' | 'Administration';
  roles?: UserRole[];
};

export const settingsSections = [
  { id: 'profile', title: 'Profile', description: 'Update the name and position shown in Studio.', icon: 'user', group: 'Account' },
  { id: 'appearance', title: 'Appearance', description: 'Choose how Studio looks in this browser.', icon: 'sun', group: 'Account' },
  { id: 'security', title: 'Security', description: 'Change the password for your Workflow Studio account.', icon: 'lock', group: 'Account' },
  { id: 'runtime', title: 'Local runtime', description: 'Connect the companion that runs Codex on your computer.', icon: 'system', group: 'Workspace' },
  { id: 'organizations', title: 'Organizations', description: 'Manage teams and share approved workflows.', icon: 'workflow', group: 'Workspace' },
  { id: 'data', title: 'Data and backups', description: 'Back up your account, restore a backup, or get help troubleshooting.', icon: 'file', group: 'Workspace' },
  { id: 'reviews', title: 'Review queue', description: 'Review workflows, project permissions, and decisions assigned to you.', icon: 'eye', group: 'Workspace', roles: ['reviewer', 'administrator'] },
  { id: 'users', title: 'User management', description: 'Manage access and assign reviewer responsibilities.', icon: 'user', group: 'Administration', roles: ['administrator'] },
  { id: 'operations', title: 'Operations', description: 'Check system health and runtime activity.', icon: 'activity', group: 'Administration', roles: ['administrator'] }
] as const satisfies readonly Section[];

export type SettingsSection = (typeof settingsSections)[number]['id'];

export function settingsForRole(role: UserRole) {
  return settingsSections.filter((section) => !('roles' in section) || (section.roles as readonly UserRole[]).includes(role));
}

export function settingsHref(section: SettingsSection) {
  return section === 'profile' ? '/settings' : `/settings/${section}`;
}
