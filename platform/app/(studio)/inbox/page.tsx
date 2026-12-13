import { requireShop } from '@/lib/auth';
import { Inbox } from './Inbox';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Inbox · AiSalesman' };

export default async function InboxPage() {
  const { shop, user } = await requireShop();
  return <Inbox shopId={shop.id} userId={user.id} />;
}
