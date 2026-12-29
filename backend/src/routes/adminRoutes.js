const router = require('express').Router();
const ctrl = require('../controllers/adminController');
const { authenticate, authorize } = require('../middleware/auth');

router.get('/audit-logs', authenticate, authorize('ADMIN'), ctrl.getAuditLogs);
router.get('/notifications', authenticate, ctrl.getNotifications);

module.exports = router;