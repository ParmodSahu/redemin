import type { Request, Response } from 'express';
import { prisma, upserting } from '../lib/prisma.js';
import * as cart from '../services/cart.service.js';
import * as catalogue from '../services/catalogue.service.js';
import { buildQuote } from '../services/quote.service.js';
import { publicSettings } from '../services/settings.service.js';
import { checkPincode } from '../services/shipping.service.js';
import { notFound } from '../utils/errors.js';
import { randomToken } from '../utils/crypto.js';
import { idParam } from '../validation/common.js';
import { emailSchema } from '../validation/auth.schemas.js';
import { pincodeParam, productQuery } from '../validation/catalogue.schemas.js';
import { cartItemSchema, couponSchema, mergeSchema, messageSchema, quoteSchema } from '../validation/order.schemas.js';

export const settings = async (_req: Request, res: Response) => {
  res.json(await publicSettings());
};
export const products = async (req: Request, res: Response) => {
  res.json(await catalogue.listProducts(productQuery.parse(req.query)));
};
export const filters = async (_req: Request, res: Response) => {
  res.json(await catalogue.filterOptions());
};
export const product = async (req: Request, res: Response) => {
  res.json(await catalogue.getProduct(String(req.params.slug)));
};
export const reviews = async (req: Request, res: Response) => {
  res.json(await catalogue.productReviews(idParam.parse(req.params).id));
};
export const latestReviews = async (_req: Request, res: Response) => {
  res.json(await catalogue.latestReviews());
};
export const collections = async (_req: Request, res: Response) => {
  res.json(await catalogue.listCollections());
};
export const sitemap = async (_req: Request, res: Response) => {
  res.json(await catalogue.sitemapEntries());
};
export const pincode = async (req: Request, res: Response) => {
  res.json(await checkPincode(pincodeParam.parse(req.params).pincode));
};

export const quote = async (req: Request, res: Response) => {
  const body = quoteSchema.parse(req.body);
  res.json(await buildQuote({ ...body, email: req.user?.email ?? body.email }));
};

const sendCart = async (req: Request, res: Response) => {
  res.json(await cart.getCart(req.user!.id, req.user!.email));
};
export const getCart = sendCart;
export const putItem = async (req: Request, res: Response) => {
  const { mode, ...item } = cartItemSchema.parse(req.body);
  await cart.setItem(req.user!.id, item, mode);
  await sendCart(req, res);
};
export const mergeCart = async (req: Request, res: Response) => {
  const body = mergeSchema.parse(req.body);
  await cart.mergeCart(req.user!.id, body.items, body.couponCode);
  await sendCart(req, res);
};
export const putCoupon = async (req: Request, res: Response) => {
  await cart.setCoupon(req.user!.id, couponSchema.parse(req.body).code);
  await sendCart(req, res);
};

export const getWishlist = async (req: Request, res: Response) => {
  const rows = await prisma.wishlist.findMany({
    where: { userId: req.user!.id },
    orderBy: { createdAt: 'desc' },
    select: { productId: true },
  });
  res.json({ ids: rows.map((r) => r.productId) });
};
export const addWish = async (req: Request, res: Response) => {
  const { id } = idParam.parse(req.params);
  if (!(await prisma.product.findFirst({ where: { id, status: 'PUBLISHED' } }))) throw notFound('Product');
  await upserting(() =>
    prisma.wishlist.upsert({
      where: { userId_productId: { userId: req.user!.id, productId: id } },
      create: { userId: req.user!.id, productId: id },
      update: {},
    }),
  );
  res.json({ ok: true });
};
export const removeWish = async (req: Request, res: Response) => {
  await prisma.wishlist.deleteMany({ where: { userId: req.user!.id, productId: idParam.parse(req.params).id } });
  res.json({ ok: true });
};

export const sendMessage = async (req: Request, res: Response) => {
  const { website, ...body } = messageSchema.parse(req.body);
  void website;
  await prisma.contactMessage.create({ data: { ...body, userId: req.user?.id } });
  res.status(201).json({ message: 'Thank you. We have your message and will reply by email.' });
};
export const subscribe = async (req: Request, res: Response) => {
  const { email } = emailSchema.parse(req.body);
  await upserting(() =>
    prisma.newsletterSubscriber.upsert({
      where: { email },
      create: { email, unsubscribeToken: randomToken() },
      update: { unsubscribedAt: null },
    }),
  );
  res.status(201).json({ message: 'You are on the list.' });
};
export const unsubscribe = async (req: Request, res: Response) => {
  await prisma.newsletterSubscriber.updateMany({
    where: { unsubscribeToken: String(req.body?.token ?? '') },
    data: { unsubscribedAt: new Date() },
  });
  res.json({ message: 'You have been unsubscribed.' });
};
