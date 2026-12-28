import { Skeleton } from '@/components/ui';
export default function Loading() {
  return (
    <div className="wrap py-10" role="status" aria-label="Loading bags">
      <Skeleton className="mb-8 h-11 w-56" />
      <div className="grid grid-cols-2 gap-5 md:grid-cols-3">
        {Array.from({ length: 6 }, (_, i) => (
          <Skeleton key={i} className="aspect-[3/4]" />
        ))}
      </div>
    </div>
  );
}
