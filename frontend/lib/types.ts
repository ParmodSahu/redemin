export interface Variant {
  id: string;
  sku: string;
  colour: string;
  colourHex: string;
  size: string;
  mrp: number;
  price: number;
  stock: number;
  lowStock: boolean;
}
export interface Card {
  id: string;
  name: string;
  slug: string;
  category: { name: string; slug: string };
  isDemo: boolean;
  isCustomizable: boolean;
  isFeatured: boolean;
  images: { url: string; alt: string }[];
  price: number;
  mrp: number;
  ratingAvg: number;
  ratingCount: number;
  hasSales: boolean;
  inStock: boolean;
  variants: Variant[];
}
export interface Product extends Card {
  description: string;
  materials: string;
  dimensions: string;
  care: string;
  metaTitle: string | null;
  metaDescription: string | null;
  updatedAt: string;
  related: Card[];
}
export interface Paged<T> {
  items: T[];
  total: number;
  page: number;
  pages: number;
}
export interface Filters {
  categories: { name: string; slug: string; description: string | null; imageUrl: string | null; count: number }[];
  colours: { name: string; hex: string }[];
  sizes: string[];
  price: { min: number; max: number };
}
export interface CollectionCard {
  name: string;
  slug: string;
  description: string | null;
  imageUrl: string | null;
  count: number;
}
export interface Review {
  id: string;
  rating: number;
  title: string | null;
  body: string;
  author: string;
  createdAt: string;
  product?: { name: string; slug: string };
}
export interface Block {
  title: string;
  text: string;
}
export interface SiteSettings {
  brand: {
    name: string;
    tagline: string;
    logoUrl: string;
    legalName: string;
    gstin: string;
    state: string;
    email: string;
    phone: string;
    address: string;
    hours: string;
    instagram: string;
    facebook: string;
    whatsapp: string;
  };
  home: {
    heroHeadline: string;
    heroDescription: string;
    heroImage: string;
    primaryButton: string;
    secondaryButton: string;
    whyTitle: string;
    why: Block[];
    processTitle: string;
    process: Block[];
    offerTitle: string;
    offerText: string;
    offerImage: string;
    offerLink: string;
    offerVisible: boolean;
    gallery: { image: string; alt: string; link: string }[];
  };
  banner: { visible: boolean; text: string; link: string };
  about: { title: string; intro: string; sections: Block[] };
  story: { title: string; intro: string; sections: Block[] };
  sustainability: {
    title: string;
    intro: string;
    journey: Block[];
    materials: Block[];
    packaging: string;
    care: Block[];
    stats: { value: string; label: string; source: string }[];
  };
  faqs: { items: { question: string; answer: string }[] };
  policies: { privacy: string; terms: string; shipping: string; returns: string };
  shipping: {
    flatFeePaise: number;
    freeAbovePaise: number;
    minDays: number;
    maxDays: number;
    returnWindowDays: number;
  };
  payments: { reservationMinutes: number };
  features: { google: boolean; onlinePayments: boolean; testPayments: boolean };
}
export interface User {
  id: string;
  fullName: string;
  email: string;
  phone: string | null;
  role: 'CUSTOMER' | 'ADMIN';
  hasPassword: boolean;
  twoFactor: boolean;
}
export interface QuoteLine {
  variantId: string;
  productId: string;
  name: string;
  slug: string;
  image: string | null;
  isDemo: boolean;
  sku: string;
  colour: string;
  size: string;
  mrp: number;
  unitPrice: number;
  quantity: number;
  available: number;
  lineTotal: number;
  problem: string | null;
}
export interface Delivery {
  pincode: string;
  serviceable: boolean;
  codAllowed: boolean;
  surcharge: number;
  from: string | null;
  to: string | null;
}
export interface Quote {
  lines: QuoteLine[];
  subtotal: number;
  savings: number;
  discount: number;
  shippingFee: number;
  codFee: number;
  tax: number;
  total: number;
  taxRate: number;
  taxInclusive: boolean;
  amountToFreeShipping: number | null;
  coupon: { code: string; description: string | null } | null;
  couponError: string | null;
  couponCode?: string | null;
  delivery: Delivery | null;
  ready: boolean;
  methods: {
    RAZORPAY: { available: boolean; reason: string | null };
    COD: { available: boolean; reason: string | null; fee: number };
  };
}
export interface Address {
  id: string;
  fullName: string;
  phone: string;
  house: string;
  street: string;
  landmark: string | null;
  city: string;
  state: string;
  pincode: string;
  country: string;
  isDefault: boolean;
}
export interface Order {
  orderNumber: string;
  createdAt: string;
  status: string;
  paymentMethod: 'COD' | 'RAZORPAY';
  paymentStatus: string;
  customer: { fullName: string; email: string; phone: string };
  address: Omit<Address, 'id' | 'fullName' | 'phone' | 'isDefault'>;
  items: {
    id: string;
    productId: string | null;
    name: string;
    sku: string;
    colour: string;
    size: string;
    image: string | null;
    unitPrice: number;
    quantity: number;
    lineTotal: number;
  }[];
  subtotal: number;
  discount: number;
  shippingFee: number;
  codFee: number;
  tax: number;
  taxInclusive: boolean;
  total: number;
  couponCode: string | null;
  estimatedFrom: string | null;
  estimatedTo: string | null;
  deliveredAt: string | null;
  reservedUntil: string | null;
  cancelReason: string | null;
  history: { status: string; note: string | null; at: string }[];
  shipments: { courier: string; trackingNumber: string; trackingUrl: string | null; shippedAt: string }[];
  refunds: { amount: number; status: string; at: string }[];
  returns: {
    id: string;
    status: string;
    reason: string;
    adminNote: string | null;
    createdAt: string;
    items: { orderItemId: string; quantity: number }[];
  }[];
  canCancel: boolean;
  canPay: boolean;
  canReturn: boolean;
  returnUntil: string | null;
  returnable: { orderItemId: string; quantity: number }[];
  hasInvoice: boolean;
}
export interface PaymentStart {
  keyId: string;
  razorpayOrderId: string;
  amount: number;
  currency: string;
  name: string;
  description: string;
  prefill: { name: string; email: string; contact: string };
  timeoutSeconds: number;
}
