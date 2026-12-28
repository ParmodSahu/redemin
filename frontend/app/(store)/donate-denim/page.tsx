import type { Metadata } from 'next';
import { MessageForm } from '@/components/message-form';
export const metadata: Metadata = { title: 'Donate old jeans', alternates: { canonical: '/donate-denim' } };
export default function Donate() {
  return (
    <div className="wrap grid gap-10 py-10 lg:grid-cols-[1fr_1.5fr]">
      <div>
        <h1 className="text-4xl sm:text-5xl">Donate old jeans</h1>
        <p className="mt-4 text-lg">
          Tell us what you have. We will reply with what we can accept and how to send it. Please do not post anything
          before you hear from us.
        </p>
        <h2 className="mt-8 text-xl">What works best</h2>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          <li>Cotton denim, in any size or colour</li>
          <li>Clean and dry</li>
          <li>Worn knees, broken zips and frayed hems are fine</li>
        </ul>
      </div>
      <div className="card p-5 sm:p-8">
        <MessageForm
          type="DENIM_DONATION"
          button="Send donation enquiry"
          messageLabel="Tell us about the jeans"
          extras={[
            { name: 'pairs', label: 'Number of pairs', options: ['1 to 2', '3 to 5', '6 to 10', 'More than 10'] },
            { name: 'city', label: 'City and PIN code' },
          ]}
        />
      </div>
    </div>
  );
}
