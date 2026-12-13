import { requireShop } from '@/lib/auth';
import { Training } from './Training';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'AI training · AiSalesman' };

export default async function TrainingPage() {
  await requireShop();
  return <Training />;
}
