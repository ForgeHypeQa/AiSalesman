import { redirect } from 'next/navigation';
import { getSession } from '@/lib/auth';
import { LoginForm } from './LoginForm';

export const dynamic = 'force-dynamic';

export default async function LoginPage() {
  const session = await getSession();
  if (session.user) redirect(session.shop ? '/inbox' : '/onboarding');
  return (
    <main className="center">
      <div className="card">
        <div className="brand">Ai<b>Salesman</b></div>
        <LoginForm />
      </div>
    </main>
  );
}
