import { prisma } from '../backend/src/lib/prisma.js';

// Removes sample products before launch. Ones that appear in an order are archived instead, to keep order history intact.
const demo = await prisma.product.findMany({
  where: { isDemo: true },
  include: { _count: { select: { orderItems: true } } },
});
const ordered = demo.filter((p) => p._count.orderItems > 0).map((p) => p.id);
await prisma.product.updateMany({ where: { id: { in: ordered } }, data: { status: 'ARCHIVED' } });
const { count } = await prisma.product.deleteMany({ where: { isDemo: true, id: { notIn: ordered } } });
console.log(`Deleted ${count} demo products, archived ${ordered.length} that were part of an order.`);
await prisma.$disconnect();
