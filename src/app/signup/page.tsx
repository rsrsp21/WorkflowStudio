import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/src/auth/auth';
import AuthForm from '@/src/components/auth-form';

export default async function SignupPage() {
  if (await getCurrentUser()) redirect('/studio');
  return <AuthForm mode="signup" />;
}
