import { redirect } from 'next/navigation';
import { getSession } from '@/lib/auth';
import { ShopForm } from './ShopForm';

export const dynamic = 'force-dynamic';

export default async function OnboardingPage() {
  const session = await getSession();
  if (!session.user) redirect('/login');
  if (session.shop) redirect('/inbox');
  return (
    <main className="center">
      <div className="card">
        <div className="brand">Ai<b>Salesman</b></div>
        <h1>Name your shop</h1>
        <p className="muted">Next you will connect Facebook, Instagram and your website chat. It takes a few minutes.</p>
        <ShopForm />
      </div>
    </main>
  );
}
