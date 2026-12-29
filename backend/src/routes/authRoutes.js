const router = require('express').Router();
const authController = require('../controllers/authController');
const { authenticate } = require('../middleware/auth');

router.post('/auth/login', authController.login);
router.post('/auth/register', authController.register);
router.get('/auth/me', authenticate, authController.me);
router.get('/branches', authController.getBranches);
router.get('/doctors', authController.getDoctors);

module.exports = router;