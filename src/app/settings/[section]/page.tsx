import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { requirePageUser } from '@/src/auth/auth';
import AccountSettings from '@/src/components/account-settings';
import { settingsForRole, settingsSections } from '@/src/components/settings-sections';

type SettingsPageProps = { params: Promise<{ section: string }> };

export async function generateMetadata({ params }: SettingsPageProps): Promise<Metadata> {
  const { section } = await params;
  const entry = settingsSections.find((item) => item.id === section);
  return { title: entry ? `${entry.title} settings` : 'Settings' };
}

export default async function SettingsSectionPage({ params }: SettingsPageProps) {
  const [user, { section }] = await Promise.all([requirePageUser(), params]);
  if (section === 'profile') redirect('/settings');
  const entry = settingsForRole(user.role).find((item) => item.id === section);
  if (!entry) notFound();
  return <AccountSettings user={user} section={entry.id} />;
}
