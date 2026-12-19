const express = require('express');
const router = express.Router();
const authController = require('../controllers/authController');
const { protect } = require('../middleware/authMiddleware');
const { uploadAvatar } = require('../middleware/uploadMiddleware');

router.post('/register', authController.register);
router.post('/login', authController.login);
router.get('/me', protect, authController.getMe);
router.put('/profile', protect, uploadAvatar.single('avatar'), authController.updateProfile);
router.put('/password', protect, authController.changePassword);
router.get('/users/search', protect, authController.searchUsers);

module.exports = router;
