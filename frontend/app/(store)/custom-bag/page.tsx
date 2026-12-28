import type { Metadata } from 'next';
import { MessageForm } from '@/components/message-form';
export const metadata: Metadata = { title: 'Custom denim bags', alternates: { canonical: '/custom-bag' } };
export default function Custom() {
  return (
    <div className="wrap grid gap-10 py-10 lg:grid-cols-[1fr_1.5fr]">
      <div>
        <h1 className="text-4xl sm:text-5xl">Have a bag made for you</h1>
        <p className="mt-4 text-lg">
          Describe the bag you want and whose jeans it should be made from. We will reply with what is possible, the
          price and how long it would take. Nothing is cut until you agree.
        </p>
      </div>
      <div className="card p-5 sm:p-8">
        <MessageForm
          type="CUSTOM_BAG"
          button="Send custom bag enquiry"
          messageLabel="Describe your bag"
          extras={[
            {
              name: 'bag',
              label: 'Type of bag',
              options: ['Tote', 'Sling', 'Handbag', 'Backpack', 'Laptop bag', 'Travel bag', 'Pouch', 'Something else'],
            },
            { name: 'denim', label: 'Denim', options: ['Use my own jeans', 'Use your denim', 'Not sure yet'] },
            { name: 'quantity', label: 'How many' },
            { name: 'needed', label: 'Needed by' },
          ]}
        />
      </div>
    </div>
  );
}
