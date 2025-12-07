const express = require('express');
const router = express.Router();
const authController = require('../controllers/auth.controller');

// Public routes
router.post('/login', authController.login);

// Protected routes (require authentication)
router.use(authController.requireAuth);

router.get('/profile', authController.getProfile);
router.post('/logout', authController.logout);
router.post('/change-password', authController.changePassword);

module.exports = router;