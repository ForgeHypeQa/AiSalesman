'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

const LINKS = [
  { href: '/inbox', label: 'Inbox' },
  { href: '/training', label: 'AI training' },
  { href: '/channels', label: 'Channels' },
];

export function NavLinks() {
  const path = usePathname();
  return (
    <>
      {LINKS.map((link) => (
        <Link key={link.href} href={link.href} className="nav" aria-current={path.startsWith(link.href) ? 'page' : undefined}>
          {link.label}
        </Link>
      ))}
    </>
  );
}
