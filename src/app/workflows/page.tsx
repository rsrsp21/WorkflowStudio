import type { Metadata } from 'next';
import { requirePageUser } from '@/src/auth/auth';
import WorkflowDashboard from '@/src/components/workflow-dashboard';

export const metadata: Metadata = { title: 'Workflows' };

export default async function WorkflowsPage() {
  const user = await requirePageUser();
  return <WorkflowDashboard user={user} libraryPage />;
}
