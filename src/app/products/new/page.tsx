import type { Metadata } from 'next';
import { requirePageUser } from '@/src/auth/auth';
import WorkflowDashboard from '@/src/components/workflow-dashboard';

export const metadata: Metadata = { title: 'Create end-to-end product' };

export default async function CreateProductPage() {
  const user = await requirePageUser();
  return <WorkflowDashboard user={user} creationPage productCreationPage />;
}
