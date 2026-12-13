const express = require('express');
const router = express.Router();
const notificationController = require('../controllers/notificationController');
const { authenticateToken, authorizeRoles } = require('../middleware/auth');

router.use(authenticateToken);

// Send notification (admin or teacher)
router.post('/', authorizeRoles('admin', 'teacher'), notificationController.sendNotification);

// Get my notifications
router.get('/me', notificationController.getMyNotifications);
router.get('/unread-count', notificationController.getUnreadCount);
router.put('/:id/read', notificationController.markAsRead);

module.exports = router;
