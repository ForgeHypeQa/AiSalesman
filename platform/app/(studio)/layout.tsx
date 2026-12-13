import { requireShop } from '@/lib/auth';
import { NavLinks } from './NavLinks';

export const dynamic = 'force-dynamic';

export default async function StudioLayout({ children }: { children: React.ReactNode }) {
  const { shop } = await requireShop();
  return (
    <div className="shell">
      <nav className="side" aria-label="Main">
        <div className="brand">Ai<b>Salesman</b></div>
        <div className="shopname mono">{shop.name}</div>
        <NavLinks />
        <div className="spacer" />
        <form action="/auth/signout" method="post">
          <button className="signout">Sign out</button>
        </form>
      </nav>
      <div className="main">{children}</div>
    </div>
  );
}
