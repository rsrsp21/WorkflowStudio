import type { Metadata } from 'next';
import { requirePageUser } from '@/src/auth/auth';
import AccountSettings from '@/src/components/account-settings';

export const metadata: Metadata = { title: 'Profile settings' };

export default async function SettingsPage() {
  const user = await requirePageUser();
  return <AccountSettings user={user} section="profile" />;
}
