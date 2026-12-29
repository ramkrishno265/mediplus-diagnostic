const router = require('express').Router();
const ctrl = require('../controllers/appointmentController');
const { authenticate, authorize } = require('../middleware/auth');

router.post('/', authenticate, authorize('PATIENT', 'RECEPTIONIST', 'ADMIN'), ctrl.createAppointment);
router.get('/queue', authenticate, ctrl.getQueue);
router.patch('/:id/status', authenticate, authorize('RECEPTIONIST', 'DOCTOR', 'ADMIN'), ctrl.updateStatus);

module.exports = router;