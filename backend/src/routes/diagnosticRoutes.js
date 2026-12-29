const router = require('express').Router();
const ctrl = require('../controllers/diagnosticController');
const { authenticate, authorize } = require('../middleware/auth');

router.get('/', authenticate, ctrl.listOrders);
router.post('/', authenticate, authorize('RECEPTIONIST', 'ADMIN', 'LAB_TECH'), ctrl.createOrder);
router.patch('/:id/status', authenticate, authorize('LAB_TECH', 'DOCTOR', 'ADMIN'), ctrl.updateOrderStatus);

module.exports = router;