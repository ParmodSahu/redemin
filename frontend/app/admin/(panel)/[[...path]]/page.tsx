import { AdminApp } from '@/components/admin/app';
export default async function Page({ params }: { params: Promise<{ path?: string[] }> }) {
  return <AdminApp path={(await params).path ?? []} />;
}
