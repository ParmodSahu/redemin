import { z } from 'zod';

/**
 * Everything an administrator can edit without touching code.
 * Each key has a schema (used to validate admin input) and a default (used until it is edited).
 * Field names ending in "Paise" are money; the admin panel shows them in rupees.
 */
const text = (max = 300) => z.string().trim().max(max);
const long = z.string().trim().max(30000);
const link = z
  .string()
  .trim()
  .max(500)
  .refine(
    (v) => v === '' || /^(https?:\/\/|\/(?!\/)|mailto:|tel:)/i.test(v),
    'Use a full https:// link or a path starting with /',
  );
const block = z.object({ title: text(), text: text(3000) });
const paise = z.number().int().min(0).max(100_000_000);

export const settingsSchemas = {
  brand: z.object({
    name: text(60).min(1),
    tagline: text(160),
    logoUrl: link,
    legalName: text(),
    gstin: text(20),
    state: text(60),
    email: text(),
    phone: text(30),
    address: text(500),
    hours: text(120),
    instagram: link,
    facebook: link,
    whatsapp: link,
  }),
  home: z.object({
    heroHeadline: text(120),
    heroDescription: text(400),
    heroImage: link,
    primaryButton: text(40),
    secondaryButton: text(40),
    whyTitle: text(),
    why: z.array(block).max(8),
    processTitle: text(),
    process: z.array(block).max(8),
    offerTitle: text(),
    offerText: text(500),
    offerImage: link,
    offerLink: link,
    offerVisible: z.boolean(),
    gallery: z.array(z.object({ image: link, alt: text(), link })).max(12),
  }),
  banner: z.object({ visible: z.boolean(), text: text(200), link }),
  about: z.object({ title: text(), intro: text(1000), sections: z.array(block).max(12) }),
  story: z.object({ title: text(), intro: text(1000), sections: z.array(block).max(12) }),
  sustainability: z.object({
    title: text(),
    intro: text(1000),
    journey: z.array(block).max(10),
    materials: z.array(block).max(10),
    packaging: text(2000),
    care: z.array(block).max(10),
    stats: z.array(z.object({ value: text(40), label: text(160), source: text(300), verified: z.boolean() })).max(8),
  }),
  faqs: z.object({ items: z.array(z.object({ question: text(300), answer: text(3000) })).max(60) }),
  policies: z.object({ privacy: long, terms: long, shipping: long, returns: long }),
  shipping: z.object({
    flatFeePaise: paise,
    freeAbovePaise: paise,
    minDays: z.number().int().min(0).max(90),
    maxDays: z.number().int().min(0).max(120),
    deliverEverywhere: z.boolean(),
    returnWindowDays: z.number().int().min(0).max(90),
  }),
  tax: z.object({ ratePercent: z.number().min(0).max(50), pricesIncludeTax: z.boolean(), hsnCode: text(12) }),
  payments: z.object({
    onlineEnabled: z.boolean(),
    codEnabled: z.boolean(),
    codFeePaise: paise,
    codMaxOrderPaise: paise,
    reservationMinutes: z.number().int().min(10).max(1440),
  }),
};

export type SettingsKey = keyof typeof settingsSchemas;
export type Settings = { [K in SettingsKey]: z.infer<(typeof settingsSchemas)[K]> };

const draft = 'DRAFT: have this reviewed by a qualified professional and complete the details before launch.\n\n';

export const defaultSettings: Settings = {
  brand: {
    name: 'ReDenim',
    tagline: 'Old Jeans. New Stories. Better Planet.',
    logoUrl: '',
    legalName: '',
    gstin: '',
    state: '',
    email: 'hello@example.com',
    phone: '',
    address: '',
    hours: '',
    instagram: '',
    facebook: '',
    whatsapp: '',
  },
  home: {
    heroHeadline: 'Give Old Denim a New Life.',
    heroDescription:
      'Discover beautifully crafted bags made from reused jeans. Sustainable fashion that looks good and makes a difference.',
    heroImage: '/demo/hero.webp',
    primaryButton: 'Shop Collection',
    secondaryButton: 'Discover Our Story',
    whyTitle: 'Why carry a pair of jeans',
    why: [
      {
        title: 'Already worn in',
        text: 'Denim that has lived a life is soft where you hold it and still tough where it counts.',
      },
      {
        title: 'No two alike',
        text: 'Fades, pockets and seams come from the original jeans, so your bag is the only one of its kind.',
      },
      {
        title: 'Made to be mended',
        text: 'Simple seams and sturdy panels mean a worn strap or corner can be repaired, not replaced.',
      },
      {
        title: 'Straight about materials',
        text: 'Each product page lists what is reused and what is new, down to the lining and zips.',
      },
    ],
    processTitle: 'From old jeans to a bag',
    process: [
      { title: 'Collect', text: 'Discarded and donated jeans are gathered and checked for strength.' },
      { title: 'Wash and sort', text: 'Every pair is washed, then sorted by weight, shade and wear.' },
      { title: 'Unpick and cut', text: 'Seams are opened and panels are cut around holes and stains.' },
      { title: 'Stitch', text: 'Panels are matched, reinforced and sewn with heavy topstitching.' },
      { title: 'Check and finish', text: 'Straps, zips and seams are tested by hand before the bag is packed.' },
    ],
    offerTitle: 'Have jeans with a story?',
    offerText:
      'Tell us about the pair you cannot throw away. We can turn it into a bag made to your size and pocket layout.',
    offerImage: '/demo/customized-denim-bag.webp',
    offerLink: '/custom-bag',
    offerVisible: true,
    gallery: [
      { image: '/demo/vintage-patchwork-handbag.webp', alt: 'Demo illustration of a patchwork handbag', link: '/shop' },
      { image: '/demo/everyday-denim-backpack.webp', alt: 'Demo illustration of a denim backpack', link: '/shop' },
      { image: '/demo/urban-denim-sling-bag.webp', alt: 'Demo illustration of a denim sling bag', link: '/shop' },
      { image: '/demo/premium-patchwork-tote.webp', alt: 'Demo illustration of a patchwork tote', link: '/shop' },
    ],
  },
  banner: { visible: false, text: '', link: '' },
  about: {
    title: 'About us',
    intro: 'We make bags from jeans that would otherwise be thrown away.',
    sections: [
      {
        title: 'What we make',
        text: 'Totes, slings, handbags, backpacks, laptop bags, travel bags and pouches, all cut from reclaimed denim.',
      },
      {
        title: 'How we work',
        text: 'We sort by hand, cut around damage and keep the original pockets, seams and fades wherever they are sound.',
      },
      {
        title: 'What we will not do',
        text: 'We do not publish impact figures we cannot back up, and we label new materials as new.',
      },
    ],
  },
  story: {
    title: 'Our story',
    intro: 'It started with a simple question: what happens to a pair of jeans when nobody wants to wear it any more?',
    sections: [
      {
        title: 'The pair at the back of the cupboard',
        text: 'Most of us own jeans we no longer wear but cannot quite throw away. The fabric is often fine. It is the fit, the knee or the zip that gave up.',
      },
      {
        title: 'A second pattern',
        text: 'Unpicked and laid flat, a pair of jeans is a map of strong panels, deep pockets and good seams. We draw our bag patterns around those shapes.',
      },
      {
        title: 'What stays',
        text: 'We keep the marks that tell you where the denim came from. A faded thigh becomes a front panel. A coin pocket becomes a place for keys.',
      },
    ],
  },
  sustainability: {
    title: 'Sustainability',
    intro: 'Reusing fabric is the whole idea, so here is exactly how it works and what we can and cannot claim.',
    journey: [
      {
        title: 'Discarded jeans',
        text: 'Pairs arrive from donations and textile sorters. Anything too thin to carry weight is set aside for linings and patches.',
      },
      {
        title: 'Clean panels',
        text: 'Washed jeans are unpicked. Usable denim is cut around holes, stains and weak spots.',
      },
      { title: 'New construction', text: 'Panels are paired by weight and shade, then joined with reinforced seams.' },
      {
        title: 'A finished bag',
        text: 'Offcuts go into pouches, patches and strap padding before anything is discarded.',
      },
    ],
    materials: [
      { title: 'Reused', text: 'Outer denim panels, belt loops, pockets, waistbands and many of the buttons.' },
      { title: 'New', text: 'Thread, zips, some strap webbing and most linings. Each product page says which.' },
    ],
    packaging:
      'Describe your packaging here once it is confirmed, including what it is made of and how customers can reuse or recycle it.',
    care: [
      {
        title: 'Wash less',
        text: 'Spot clean with cold water and mild soap. Denim lasts longer when it is not machine washed.',
      },
      {
        title: 'Dry in shade',
        text: 'Reshape the bag while damp and dry it away from direct sun to protect the colour.',
      },
      {
        title: 'First weeks',
        text: 'Dark denim can transfer colour. Keep it away from pale fabrics until it settles.',
      },
      { title: 'Mend early', text: 'Close a loose seam with a few stitches of strong thread before it spreads.' },
    ],
    stats: [],
  },
  faqs: {
    items: [
      {
        question: 'Will my bag look exactly like the picture?',
        answer:
          'It will have the same shape, size and features. The shade, texture, fading and stitching will differ because every panel comes from a different pair of jeans.',
      },
      {
        question: 'Is the denim clean?',
        answer: 'Yes. Jeans are washed before they are cut, and finished bags are checked again before packing.',
      },
      {
        question: 'How do I track my order?',
        answer:
          'Open Track Order and enter your order number and email. Courier details appear once the parcel has been handed over.',
      },
      {
        question: 'Can I send you my old jeans?',
        answer: 'Yes. Fill in the denim donation form and we will reply with what we can accept and how to send it.',
      },
      {
        question: 'Can you make a bag from my own jeans?',
        answer: 'Yes. Send a custom bag enquiry with the kind of bag you want and a few details about the jeans.',
      },
    ],
  },
  policies: {
    privacy:
      draft +
      '## What we collect\nYour name, contact details, delivery address and order history, so that we can process and deliver your order.\n\n## Payments\nOnline payments are handled by Razorpay. We never receive or store card numbers, CVVs or UPI PINs.\n\n## Sharing\nWe share delivery details with our courier partners and payment details with our payment provider, only as needed to complete your order.\n\n## Your choices\nYou can view and edit your details in My Account. Write to us to request a copy or deletion of your data.\n\n## Cookies\nWe use essential cookies to keep you signed in and to protect forms. We do not use advertising cookies.',
    terms:
      draft +
      '## Products\nEach bag is made from reused denim. Shade, texture and stitching vary from the product photos.\n\n## Orders\nAn order is accepted when we confirm it. If an item becomes unavailable we will cancel it and refund any payment.\n\n## Prices\nPrices are in Indian rupees. The checkout page shows all charges before you pay.',
    shipping:
      draft +
      '## Delivery area\nEnter your PIN code on a product page or at checkout to see whether we deliver to you.\n\n## Delivery time\nDates shown are estimates, not guarantees.\n\n## Charges\nShipping charges are calculated at checkout.',
    returns:
      draft +
      '## Returns\nYou can request a return from your order page within the return window shown at checkout. The bag must be unused.\n\n## Customised bags\nBags made to your order cannot be returned unless they arrive damaged or faulty.\n\n## Refunds\nApproved refunds for online payments go back to the original payment method.',
  },
  shipping: {
    flatFeePaise: 7900,
    freeAbovePaise: 149900,
    minDays: 4,
    maxDays: 8,
    deliverEverywhere: true,
    returnWindowDays: 7,
  },
  tax: { ratePercent: 5, pricesIncludeTax: true, hsnCode: '4202' },
  payments: { onlineEnabled: true, codEnabled: true, codFeePaise: 0, codMaxOrderPaise: 500000, reservationMinutes: 30 },
};
