import { redirect } from 'next/navigation';
import { AppShell } from '@/components/AppShell';
import { getAuthContext } from '@/lib/auth';

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const ctx = await getAuthContext();
  if (!ctx) redirect('/login');

  return (
    <AppShell role={ctx.role} userName={ctx.profile.full_name}>
      {children}
    </AppShell>
  );
}
