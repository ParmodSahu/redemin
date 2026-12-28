/** Demonstration catalogue. Every record is flagged isDemo, uses a DEMO- SKU, and is labelled as a sample on the website. */
export interface DemoVariant {
  colour: string;
  hex: string;
  size: string;
  mrp: number;
  price: number;
  stock: number;
}
export interface DemoProduct {
  name: string;
  slug: string;
  category: string;
  collections: string[];
  description: string;
  materials: string;
  dimensions: string;
  featured?: boolean;
  customizable?: boolean;
  variants: DemoVariant[];
}

const C = {
  indigo: ['Indigo', '#2B4A6F'],
  mid: ['Mid Blue', '#4F7299'],
  light: ['Light Wash', '#8FAAC4'],
  black: ['Black', '#2A2C31'],
  mix: ['Patchwork Mix', '#5C7FA3'],
} as const;
const v = (c: keyof typeof C, size: string, mrp: number, price: number, stock: number): DemoVariant => ({
  colour: C[c][0],
  hex: C[c][1],
  size,
  mrp: mrp * 100,
  price: price * 100,
  stock,
});

export const care =
  'Spot clean with cold water and mild soap. Reshape while damp and dry in the shade. Dark denim may transfer colour in the first few weeks, so keep it away from pale fabrics.';

export const demoProducts: DemoProduct[] = [
  {
    name: 'Classic Upcycled Denim Tote Bag',
    slug: 'classic-upcycled-denim-tote-bag',
    category: 'denim-tote-bags',
    collections: ['everyday-carry'],
    featured: true,
    description:
      'A roomy everyday tote cut from the strongest part of the leg, with an original back pocket kept on the front for your phone or keys.\n\nWide shoulder straps spread the weight, and a boxed base helps it stand up on its own.',
    materials: 'Reused: denim body, straps and front pocket. New: cotton lining, thread, magnetic snap.',
    dimensions: '38 cm wide, 40 cm high, 10 cm deep. Strap drop 27 cm.',
    variants: [
      v('indigo', 'Medium', 1299, 999, 24),
      v('mid', 'Medium', 1299, 999, 18),
      v('indigo', 'Large', 1499, 1199, 12),
    ],
  },
  {
    name: 'Urban Denim Sling Bag',
    slug: 'urban-denim-sling-bag',
    category: 'sling-bags',
    collections: ['everyday-carry', 'travel-light'],
    featured: true,
    description:
      'A slim sling that sits flat against the body. The front zip pocket is built around an original jeans fly seam, so the double stitching is the real thing.\n\nFits a phone, wallet, power bank and a small water bottle.',
    materials: 'Reused: denim body and strap facing. New: adjustable webbing strap, zips, polyester lining.',
    dimensions: '20 cm wide, 28 cm high, 6 cm deep. Strap adjusts from 70 to 120 cm.',
    variants: [v('indigo', 'One size', 1099, 849, 30), v('black', 'One size', 1099, 849, 4)],
  },
  {
    name: 'Vintage Patchwork Handbag',
    slug: 'vintage-patchwork-handbag',
    category: 'handbags',
    collections: ['patchwork'],
    featured: true,
    description:
      'Squares from many different pairs, arranged by hand so light panels sit against dark ones. Short handles for the hand or the crook of the arm.\n\nThe layout is different every time, so yours will not match the picture exactly.',
    materials: 'Reused: all denim patches, waistband handles. New: cotton lining, zip, thread.',
    dimensions: '34 cm wide, 24 cm high, 12 cm deep. Handle drop 16 cm.',
    variants: [v('mix', 'One size', 2199, 1799, 9)],
  },
  {
    name: 'Eco Denim Laptop Bag',
    slug: 'eco-denim-laptop-bag',
    category: 'laptop-bags',
    collections: ['work-and-study'],
    featured: true,
    description:
      'A padded briefcase with a separate laptop sleeve, a document pocket and a back strap that slides over a suitcase handle.\n\nTwo layers of denim protect the corners, where laptop bags usually wear out first.',
    materials: 'Reused: denim outer and corner patches. New: foam padding, lining, zips, shoulder strap.',
    dimensions: '14-inch: 36 x 26 x 6 cm. 15.6-inch: 40 x 29 x 6 cm.',
    variants: [
      v('indigo', '14 inch', 2499, 1999, 14),
      v('indigo', '15.6 inch', 2699, 2199, 11),
      v('black', '15.6 inch', 2699, 2199, 6),
    ],
  },
  {
    name: 'Everyday Denim Backpack',
    slug: 'everyday-denim-backpack',
    category: 'backpacks',
    collections: ['work-and-study', 'everyday-carry'],
    description:
      'One main compartment, one padded sleeve and two bottle pockets. The front pocket keeps its original rivets and topstitching.\n\nPadded straps are faced with denim so they do not slip on your shoulders.',
    materials: 'Reused: denim body, front pocket, strap facing. New: padding, webbing, zips, lining.',
    dimensions: '30 cm wide, 42 cm high, 14 cm deep. About 18 litres.',
    variants: [v('mid', 'One size', 2799, 2299, 16), v('black', 'One size', 2799, 2299, 8)],
  },
  {
    name: 'Blue Denim Travel Bag',
    slug: 'blue-denim-travel-bag',
    category: 'travel-bags',
    collections: ['travel-light'],
    description:
      'A weekend holdall with a wide zip opening, end handles and a detachable shoulder strap. Seams at the base are bound and stitched twice.\n\nSized for two to three days away.',
    materials: 'Reused: denim body, base panel and handles. New: lining, zip, shoulder strap, metal hooks.',
    dimensions: '50 cm wide, 28 cm high, 24 cm deep. About 33 litres.',
    variants: [v('mid', 'Cabin', 3499, 2899, 7), v('indigo', 'Cabin', 3499, 2899, 0)],
  },
  {
    name: 'Handmade Denim Crossbody Bag',
    slug: 'handmade-denim-crossbody-bag',
    category: 'sling-bags',
    collections: ['everyday-carry'],
    description:
      'A compact crossbody with a curved flap and a hidden slip pocket at the back for tickets or a transit card.',
    materials: 'Reused: denim body and flap. New: cotton lining, magnetic snap, strap.',
    dimensions: '24 cm wide, 17 cm high, 7 cm deep. Strap adjusts from 80 to 130 cm.',
    variants: [v('light', 'One size', 1199, 949, 20), v('indigo', 'One size', 1199, 949, 15)],
  },
  {
    name: 'Recycled Jeans Shopping Bag',
    slug: 'recycled-jeans-shopping-bag',
    category: 'denim-tote-bags',
    collections: ['everyday-carry'],
    description:
      'A simple, unlined market bag that folds flat. Made from lighter denim, with long handles stitched right down to the base so it can carry a full shop.',
    materials: 'Reused: denim body and handles. New: thread.',
    dimensions: '42 cm wide, 44 cm high. Handle drop 30 cm.',
    variants: [v('light', 'One size', 699, 499, 45), v('mid', 'One size', 699, 499, 38)],
  },
  {
    name: 'Denim Cosmetic Pouch',
    slug: 'denim-cosmetic-pouch',
    category: 'pouches',
    collections: ['travel-light', 'small-gifts'],
    description:
      'Made from the pieces left over after larger bags are cut. The wipe-clean lining handles spills, and the flat base keeps it upright.',
    materials: 'Reused: denim offcuts. New: water-resistant lining, zip.',
    dimensions: '22 cm wide, 14 cm high, 8 cm deep.',
    variants: [v('light', 'One size', 499, 349, 50), v('indigo', 'One size', 499, 349, 3)],
  },
  {
    name: 'Premium Patchwork Tote',
    slug: 'premium-patchwork-tote',
    category: 'denim-tote-bags',
    collections: ['patchwork'],
    featured: true,
    description:
      'Long strips of denim in five or more shades, joined with contrast topstitching and quilted onto a firm backing so the bag keeps its shape.',
    materials: 'Reused: all denim strips and handles. New: cotton backing, lining, zip pocket.',
    dimensions: '40 cm wide, 36 cm high, 14 cm deep. Strap drop 26 cm.',
    variants: [v('mix', 'Large', 2499, 2099, 10)],
  },
  {
    name: 'Mini Denim Shoulder Bag',
    slug: 'mini-denim-shoulder-bag',
    category: 'handbags',
    collections: ['small-gifts'],
    description:
      'A small curved shoulder bag that sits just under the arm. The top edge is a real waistband, belt loops included.',
    materials: 'Reused: denim body, waistband and loops. New: zip, cotton lining.',
    dimensions: '26 cm wide, 15 cm high, 6 cm deep. Strap drop 22 cm.',
    variants: [v('mid', 'One size', 1299, 1049, 13), v('black', 'One size', 1299, 1049, 9)],
  },
  {
    name: 'Customized Denim Bag',
    slug: 'customized-denim-bag',
    category: 'customized-denim-bags',
    collections: ['small-gifts'],
    customizable: true,
    description:
      'Made to order from our denim or your own jeans. Choose the size here, then send a custom bag enquiry with your initials, pocket layout or patches in mind.\n\nWe confirm the design with you before cutting anything.',
    materials: 'Reused: denim from our stock or yours. New: lining, thread and hardware to suit the design.',
    dimensions: 'Small: 28 x 30 cm. Large: 38 x 40 cm.',
    variants: [v('indigo', 'Small', 1999, 1699, 10), v('indigo', 'Large', 2399, 1999, 10)],
  },
];

export const categories = [
  ['Denim Tote Bags', 'Open, roomy and ready for anything', 'classic-upcycled-denim-tote-bag'],
  ['Sling Bags', 'Hands free, close to the body', 'urban-denim-sling-bag'],
  ['Handbags', 'Short handles and structured shapes', 'vintage-patchwork-handbag'],
  ['Backpacks', 'Padded straps for daily loads', 'everyday-denim-backpack'],
  ['Laptop Bags', 'Padded sleeves for work and study', 'eco-denim-laptop-bag'],
  ['Travel Bags', 'Holdalls for a few days away', 'blue-denim-travel-bag'],
  ['Pouches', 'Small pieces, nothing wasted', 'denim-cosmetic-pouch'],
  ['Customized Denim Bags', 'Made to order, from your jeans or ours', 'customized-denim-bag'],
] as const;
export const collections = [
  ['Everyday Carry', 'Bags for the walk to work, the market and back.', 'classic-upcycled-denim-tote-bag'],
  ['Patchwork', 'Many jeans, one bag. No two layouts are the same.', 'premium-patchwork-tote'],
  ['Work and Study', 'Padded, organised and laptop ready.', 'eco-denim-laptop-bag'],
  ['Travel Light', 'Holdalls, slings and pouches for short trips.', 'blue-denim-travel-bag'],
  ['Small Gifts', 'Little things made from the last of the cloth.', 'denim-cosmetic-pouch'],
] as const;
