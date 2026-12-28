import { Suspense } from 'react';
import { LoginView } from '@/components/auth-views';
export default function Page() {
  return (
    <main>
      <Suspense>
        <LoginView admin />
      </Suspense>
    </main>
  );
}
