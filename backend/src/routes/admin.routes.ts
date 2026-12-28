import { Router } from 'express';
import multer from 'multer';
import * as c from '../controllers/admin.controller.js';
import { requireAdmin } from '../middleware/auth.js';

const images = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024, files: 8 } }).array(
  'images',
  8,
);

export const adminRoutes = Router();
adminRoutes.use(requireAdmin); // applies to every route below

adminRoutes.get('/dashboard', c.dashboard);
adminRoutes.route('/products').get(c.listProducts).post(c.saveProduct);
adminRoutes.route('/products/:id').get(c.getProduct).put(c.saveProduct).patch(c.patchProduct).delete(c.deleteProduct);
adminRoutes.post('/uploads', images, c.upload);
for (const [path, kind] of [
  ['categories', 'category'],
  ['collections', 'collection'],
] as const) {
  adminRoutes.route(`/${path}`).get(c.listGroups(kind)).post(c.saveGroup(kind));
  adminRoutes.route(`/${path}/:id`).put(c.saveGroup(kind)).delete(c.deleteGroup(kind));
}
adminRoutes.get('/inventory', c.inventory);
adminRoutes.patch('/inventory/:id', c.adjustStock);
adminRoutes.get('/orders', c.listOrders);
adminRoutes.get('/orders/:id', c.getOrder);
adminRoutes.post('/orders/:id/status', c.advance);
adminRoutes.post('/orders/:id/cancel', c.cancelOrder);
adminRoutes.get('/orders/:id/invoice', c.orderInvoice);
adminRoutes.post('/orders/:id/refunds', c.createRefund);
adminRoutes.get('/returns', c.listReturns);
adminRoutes.patch('/returns/:id', c.updateReturn);
adminRoutes.get('/refunds', c.listRefunds);
adminRoutes.post('/refunds/:id/process', c.processRefund);
adminRoutes.get('/customers', c.listCustomers);
adminRoutes.route('/customers/:id').get(c.getCustomer).patch(c.setCustomerActive);
adminRoutes.get('/messages', c.listMessages);
adminRoutes.patch('/messages/:id', c.updateMessage);
adminRoutes.get('/reviews', c.listReviews);
adminRoutes.patch('/reviews/:id', c.updateReview);
adminRoutes.route('/coupons').get(c.listCoupons).post(c.saveCoupon);
adminRoutes.route('/coupons/:id').put(c.saveCoupon).delete(c.deleteCoupon);
adminRoutes.get('/subscribers', c.listSubscribers);
adminRoutes.delete('/subscribers/:id', c.deleteSubscriber);
adminRoutes.get('/settings', c.settings);
adminRoutes.put('/settings/:key', c.updateSettings);
adminRoutes.route('/service-areas').get(c.listAreas).post(c.saveArea);
adminRoutes.route('/service-areas/:id').put(c.saveArea).delete(c.deleteArea);
adminRoutes.get('/reports/:kind', c.reports);
adminRoutes.get('/audit-logs', c.auditLogs);
