import { requirePageUser } from '@/src/auth/auth';
import WorkflowDashboard from '@/src/components/workflow-dashboard';

export default async function StudioPage() {
  const user = await requirePageUser();
  return <WorkflowDashboard user={user} />;
}
