import { requirePageUser } from '@/src/auth/auth';
import SkillsPage from '@/src/components/skills-page';

export default async function SkillsRoute() {
  await requirePageUser();
  return <SkillsPage />;
}
