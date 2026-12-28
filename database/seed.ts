import { prisma } from '../backend/src/lib/prisma.js';
import { slugify } from '../backend/src/utils/format.js';
import { care, categories, collections, demoProducts } from './demo-products.js';

/** Safe to run more than once: existing records are left as they are. */
export async function seed() {
  for (const name of ['CUSTOMER', 'ADMIN'] as const)
    await prisma.role.upsert({ where: { name }, create: { name }, update: {} });
  for (const [i, [name, description, image]] of categories.entries())
    await prisma.category.upsert({
      where: { slug: slugify(name) },
      create: { name, slug: slugify(name), description, imageUrl: `/demo/${image}.webp`, sortOrder: i },
      update: {},
    });
  for (const [i, [name, description, image]] of collections.entries())
    await prisma.collection.upsert({
      where: { slug: slugify(name) },
      create: { name, slug: slugify(name), description, imageUrl: `/demo/${image}.webp`, sortOrder: i },
      update: {},
    });

  let added = 0;
  for (const [i, p] of demoProducts.entries()) {
    if (await prisma.product.findUnique({ where: { slug: p.slug } })) continue;
    await prisma.product.create({
      data: {
        name: p.name,
        slug: p.slug,
        description: p.description,
        materials: p.materials,
        dimensions: p.dimensions,
        care,
        status: 'PUBLISHED',
        isDemo: true,
        isFeatured: p.featured ?? false,
        isCustomizable: p.customizable ?? false,
        minPrice: Math.min(...p.variants.map((x) => x.price)),
        publishedAt: new Date(Date.now() - (demoProducts.length - i) * 3600_000),
        category: { connect: { slug: p.category } },
        collections: { create: p.collections.map((slug) => ({ collection: { connect: { slug } } })) },
        images: {
          create: [
            { url: `/demo/${p.slug}.webp`, alt: `${p.name}, demo illustration`, sortOrder: 0 },
            {
              url: `/demo/${p.slug}-detail.webp`,
              alt: `${p.name}, close view of the denim and stitching, demo illustration`,
              sortOrder: 1,
            },
          ],
        },
        variants: {
          create: p.variants.map((x, n) => ({
            sku: `DEMO-${String(i + 1).padStart(2, '0')}-${n + 1}`,
            colour: x.colour,
            colourHex: x.hex,
            size: x.size,
            mrp: x.mrp,
            price: x.price,
            inventory: { create: { quantity: x.stock, lowStockThreshold: 5 } },
          })),
        },
      },
    });
    added++;
  }
  await prisma.coupon.upsert({
    where: { code: 'WELCOME10' },
    create: {
      code: 'WELCOME10',
      description: '10% off your first order, up to ₹300',
      type: 'PERCENT',
      value: 10,
      maxDiscount: 30000,
      minOrderValue: 99900,
      perUserLimit: 1,
    },
    update: {},
  });
  return added;
}

if (process.argv[1]?.replaceAll('\\', '/').endsWith('database/seed.ts')) {
  const added = await seed();
  console.log(`Seed complete: ${added} demo products added.`);
  await prisma.$disconnect();
}
