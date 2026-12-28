export const inr = (paise: number) =>
  '₹' + (paise / 100).toLocaleString('en-IN', { minimumFractionDigits: paise % 100 ? 2 : 0, maximumFractionDigits: 2 });
export const date = (d: string | null | undefined, time = false) =>
  d
    ? new Date(d).toLocaleString('en-IN', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        ...(time && { hour: 'numeric', minute: '2-digit' }),
        timeZone: 'Asia/Kolkata',
      })
    : '';
export const dateRange = (a: string, b: string) => {
  const short = (d: string) =>
    new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' });
  return short(a) === short(b) ? short(a) : `${short(a)} to ${short(b)}`;
};
export const offPercent = (mrp: number, price: number) => (mrp > price ? Math.round(((mrp - price) / mrp) * 100) : 0);
const LABELS: Record<string, string> = {
  PENDING_PAYMENT: 'Awaiting payment',
  PLACED: 'Placed',
  CONFIRMED: 'Confirmed',
  PACKED: 'Packed',
  SHIPPED: 'Shipped',
  DELIVERED: 'Delivered',
  CANCELLED: 'Cancelled',
  PENDING: 'Pending',
  PAID: 'Paid',
  FAILED: 'Failed',
  PARTIALLY_REFUNDED: 'Partly refunded',
  REFUNDED: 'Refunded',
  REQUESTED: 'Requested',
  PROCESSING: 'Processing',
  PROCESSED: 'Processed',
  IN_PROGRESS: 'In progress',
  COD: 'Cash on delivery',
  RAZORPAY: 'Online (Razorpay)',
  DENIM_DONATION: 'Denim donation',
  CUSTOM_BAG: 'Custom bag',
  CONTACT: 'General',
  COMPLAINT: 'Complaint',
};
export const label = (s: string) => LABELS[s] ?? s.charAt(0) + s.slice(1).toLowerCase().replaceAll('_', ' ');
export const STATES = [
  'Andhra Pradesh',
  'Arunachal Pradesh',
  'Assam',
  'Bihar',
  'Chhattisgarh',
  'Goa',
  'Gujarat',
  'Haryana',
  'Himachal Pradesh',
  'Jharkhand',
  'Karnataka',
  'Kerala',
  'Madhya Pradesh',
  'Maharashtra',
  'Manipur',
  'Meghalaya',
  'Mizoram',
  'Nagaland',
  'Odisha',
  'Punjab',
  'Rajasthan',
  'Sikkim',
  'Tamil Nadu',
  'Telangana',
  'Tripura',
  'Uttar Pradesh',
  'Uttarakhand',
  'West Bengal',
  'Andaman and Nicobar Islands',
  'Chandigarh',
  'Dadra and Nagar Haveli and Daman and Diu',
  'Delhi',
  'Jammu and Kashmir',
  'Ladakh',
  'Lakshadweep',
  'Puducherry',
];
/** Only same-site paths are followed after sign-in. */
export const safePath = (p: string | null | undefined, fallback: string) =>
  p && /^\/(?![/\\])/.test(p) ? p : fallback;
