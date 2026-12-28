import { prisma, Prisma } from '../lib/prisma.js';
import { notFound } from '../utils/errors.js';
import type { ProductQuery } from '../validation/catalogue.schemas.js';

const MAX_VISIBLE_STOCK = 10;

export const cardInclude = {
  category: { select: { name: true, slug: true } },
  images: { orderBy: { sortOrder: 'asc' as const } },
  variants: { where: { isActive: true }, orderBy: { price: 'asc' as const }, include: { inventory: true } },
} satisfies Prisma.ProductInclude;
type CardRow = Prisma.ProductGetPayload<{ include: typeof cardInclude }>;

export function toCard(p: CardRow) {
  const variants = p.variants.map((v) => ({
    id: v.id,
    sku: v.sku,
    colour: v.colour,
    colourHex: v.colourHex,
    size: v.size,
    mrp: v.mrp,
    price: v.price,
    // Enough to drive the quantity picker without publishing exact stock levels.
    stock: Math.min(v.inventory?.quantity ?? 0, MAX_VISIBLE_STOCK),
    lowStock: (v.inventory?.quantity ?? 0) > 0 && (v.inventory?.quantity ?? 0) <= (v.inventory?.lowStockThreshold ?? 0),
  }));
  const shown = variants.find((v) => v.stock > 0) ?? variants[0];
  return {
    id: p.id,
    name: p.name,
    slug: p.slug,
    category: p.category,
    isDemo: p.isDemo,
    isCustomizable: p.isCustomizable,
    isFeatured: p.isFeatured,
    images: p.images.map((i) => ({ url: i.url, alt: i.alt })),
    price: shown?.price ?? p.minPrice,
    mrp: shown?.mrp ?? p.minPrice,
    ratingAvg: p.ratingAvg,
    ratingCount: p.ratingCount,
    hasSales: p.soldCount > 0,
    inStock: variants.some((v) => v.stock > 0),
    variants,
  };
}
export type ProductCard = ReturnType<typeof toCard>;

export async function listProducts(q: ProductQuery) {
  const variant: Prisma.ProductVariantWhereInput = {
    isActive: true,
    ...(q.colour.length && { colour: { in: q.colour } }),
    ...(q.size.length && { size: { in: q.size } }),
    ...((q.minPrice !== undefined || q.maxPrice !== undefined) && { price: { gte: q.minPrice, lte: q.maxPrice } }),
    ...(q.availability === 'in' && { inventory: { quantity: { gt: 0 } } }),
  };
  const words = (q.q ?? '').split(/\s+/).filter(Boolean).slice(0, 6);
  const where: Prisma.ProductWhereInput = {
    status: 'PUBLISHED',
    ...(q.category.length && { category: { slug: { in: q.category } } }),
    ...(q.collection && { collections: { some: { collection: { slug: q.collection, isActive: true } } } }),
    ...(q.featured && { isFeatured: true }),
    ...(q.ids && { id: { in: q.ids } }),
    variants: { some: variant },
    AND: words.map((w) => ({
      OR: [
        { name: { contains: w } },
        { description: { contains: w } },
        { category: { name: { contains: w } } },
        { variants: { some: { colour: { contains: w } } } },
      ],
    })),
    ...(q.availability === 'out' && {
      NOT: { variants: { some: { isActive: true, inventory: { quantity: { gt: 0 } } } } },
    }),
  };
  const orderBy: Prisma.ProductOrderByWithRelationInput[] = {
    newest: [{ publishedAt: 'desc' as const }, { id: 'asc' as const }],
    popular: [{ soldCount: 'desc' as const }, { ratingAvg: 'desc' as const }, { id: 'asc' as const }],
    price_asc: [{ minPrice: 'asc' as const }, { id: 'asc' as const }],
    price_desc: [{ minPrice: 'desc' as const }, { id: 'asc' as const }],
  }[q.sort];
  const [total, rows] = await Promise.all([
    prisma.product.count({ where }),
    prisma.product.findMany({ where, orderBy, include: cardInclude, skip: (q.page - 1) * q.limit, take: q.limit }),
  ]);
  return { items: rows.map(toCard), total, page: q.page, pages: Math.max(1, Math.ceil(total / q.limit)) };
}

export async function filterOptions() {
  const published = { product: { status: 'PUBLISHED' as const }, isActive: true };
  const [categories, colours, sizes, range] = await Promise.all([
    prisma.category.findMany({
      where: { isActive: true },
      orderBy: { sortOrder: 'asc' },
      include: { _count: { select: { products: { where: { status: 'PUBLISHED' } } } } },
    }),
    prisma.productVariant.groupBy({ by: ['colour', 'colourHex'], where: published, orderBy: { colour: 'asc' } }),
    prisma.productVariant.groupBy({ by: ['size'], where: published, orderBy: { size: 'asc' } }),
    prisma.productVariant.aggregate({ where: published, _min: { price: true }, _max: { price: true } }),
  ]);
  return {
    categories: categories.map((c) => ({
      name: c.name,
      slug: c.slug,
      description: c.description,
      imageUrl: c.imageUrl,
      count: c._count.products,
    })),
    colours: [...new Map(colours.map((c) => [c.colour, c.colourHex]))].map(([name, hex]) => ({ name, hex })),
    sizes: sizes.map((s) => s.size),
    price: { min: range._min.price ?? 0, max: range._max.price ?? 0 },
  };
}

export async function getProduct(slug: string) {
  const p = await prisma.product.findFirst({
    where: { slug, status: 'PUBLISHED' },
    include: { ...cardInclude, collections: { include: { collection: { select: { name: true, slug: true } } } } },
  });
  if (!p) throw notFound('Product');
  const related = await prisma.product.findMany({
    where: {
      status: 'PUBLISHED',
      id: { not: p.id },
      variants: { some: { isActive: true } },
      OR: [
        { categoryId: p.categoryId },
        { collections: { some: { collectionId: { in: p.collections.map((c) => c.collectionId) } } } },
      ],
    },
    include: cardInclude,
    orderBy: { soldCount: 'desc' },
    take: 4,
  });
  return {
    ...toCard(p),
    description: p.description,
    materials: p.materials,
    dimensions: p.dimensions,
    care: p.care,
    metaTitle: p.metaTitle,
    metaDescription: p.metaDescription,
    updatedAt: p.updatedAt,
    related: related.map(toCard),
  };
}

export async function listCollections() {
  const rows = await prisma.collection.findMany({
    where: { isActive: true },
    orderBy: { sortOrder: 'asc' },
    include: {
      products: {
        where: { product: { status: 'PUBLISHED' } },
        include: { product: { include: { images: { orderBy: { sortOrder: 'asc' }, take: 1 } } } },
      },
    },
  });
  return rows.map((c) => ({
    name: c.name,
    slug: c.slug,
    description: c.description,
    imageUrl: c.imageUrl ?? c.products[0]?.product.images[0]?.url ?? null,
    count: c.products.length,
  }));
}

export async function productReviews(productId: string) {
  const rows = await prisma.review.findMany({
    where: { productId, status: 'APPROVED' },
    orderBy: { createdAt: 'desc' },
    take: 50,
    include: { user: { select: { fullName: true } } },
  });
  return rows.map((r) => ({
    id: r.id,
    rating: r.rating,
    title: r.title,
    body: r.body,
    createdAt: r.createdAt,
    author: r.user.fullName.split(' ')[0],
  }));
}

export async function latestReviews() {
  const rows = await prisma.review.findMany({
    where: { status: 'APPROVED', rating: { gte: 1 }, product: { status: 'PUBLISHED' } },
    orderBy: { createdAt: 'desc' },
    take: 6,
    include: { user: { select: { fullName: true } }, product: { select: { name: true, slug: true } } },
  });
  return rows.map((r) => ({
    id: r.id,
    rating: r.rating,
    title: r.title,
    body: r.body,
    author: r.user.fullName.split(' ')[0],
    product: r.product,
  }));
}

export async function refreshRating(productId: string) {
  const agg = await prisma.review.aggregate({
    where: { productId, status: 'APPROVED' },
    _avg: { rating: true },
    _count: true,
  });
  await prisma.product.update({
    where: { id: productId },
    data: { ratingAvg: agg._avg.rating ?? 0, ratingCount: agg._count },
  });
}

export const sitemapEntries = () =>
  prisma.product.findMany({ where: { status: 'PUBLISHED', isDemo: false }, select: { slug: true, updatedAt: true } });
