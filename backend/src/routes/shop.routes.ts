import { Router } from 'express';
import * as orders from '../controllers/order.controller.js';
import * as shop from '../controllers/shop.controller.js';
import { requireUser } from '../middleware/auth.js';
import { formLimit, orderLimit, trackLimit } from '../middleware/limits.js';

export const shopRoutes = Router();
shopRoutes.get('/settings', shop.settings);
shopRoutes.get('/products', shop.products);
shopRoutes.get('/products/filters', shop.filters);
shopRoutes.get('/products/:slug', shop.product);
shopRoutes.get('/products/:id/reviews', shop.reviews);
shopRoutes.post('/products/:id/reviews', requireUser, orders.writeReview);
shopRoutes.get('/reviews/latest', shop.latestReviews);
shopRoutes.get('/collections', shop.collections);
shopRoutes.get('/sitemap', shop.sitemap);
shopRoutes.get('/pincode/:pincode', shop.pincode);
shopRoutes.post('/quote', shop.quote);
shopRoutes.post('/messages', formLimit, shop.sendMessage);
shopRoutes.post('/newsletter', formLimit, shop.subscribe);
shopRoutes.post('/newsletter/unsubscribe', formLimit, shop.unsubscribe);

shopRoutes.get('/cart', requireUser, shop.getCart);
shopRoutes.put('/cart/items', requireUser, shop.putItem);
shopRoutes.put('/cart/coupon', requireUser, shop.putCoupon);
shopRoutes.post('/cart/merge', requireUser, shop.mergeCart);
shopRoutes.get('/wishlist', requireUser, shop.getWishlist);
shopRoutes.put('/wishlist/:id', requireUser, shop.addWish);
shopRoutes.delete('/wishlist/:id', requireUser, shop.removeWish);

shopRoutes.get('/addresses', requireUser, orders.addresses);
shopRoutes.post('/addresses', requireUser, orders.saveAddress);
shopRoutes.put('/addresses/:id', requireUser, orders.saveAddress);
shopRoutes.delete('/addresses/:id', requireUser, orders.deleteAddress);
shopRoutes.get('/reviews/mine', requireUser, orders.myReviews);

shopRoutes.post('/orders', orderLimit, orders.create);
shopRoutes.get('/orders', requireUser, orders.list);
shopRoutes.post('/orders/track', trackLimit, orders.track);
// These accept either the signed-in owner or a guest's private order token.
shopRoutes.get('/orders/:number', orders.get);
shopRoutes.get('/orders/:number/invoice', orders.invoice);
shopRoutes.post('/orders/:number/pay', orderLimit, orders.pay);
shopRoutes.post('/orders/:number/verify-payment', orderLimit, orders.verify);
shopRoutes.post('/orders/:number/check-payment', orders.checkPayment);
shopRoutes.post('/orders/:number/cancel', orders.cancel);
shopRoutes.post('/orders/:number/returns', orders.requestReturn);
