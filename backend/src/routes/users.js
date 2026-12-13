const express = require('express');
const router = express.Router();
const userController = require('../controllers/userController');
const { authenticateToken, authorizeRoles } = require('../middleware/auth');

// All user management routes require authentication
router.use(authenticateToken);

// Get all users (admin/teacher can view)
router.get('/', authorizeRoles('admin', 'teacher'), userController.getAllUsers);

// Get stats (admin only)
router.get('/stats', authorizeRoles('admin'), userController.getStats);

// Get single user
router.get('/:id', userController.getUserById);

// Update user (admin only for most fields)
router.put('/:id', authorizeRoles('admin'), userController.updateUser);

// Delete/deactivate user (admin only)
router.delete('/:id', authorizeRoles('admin'), userController.deleteUser);

module.exports = router;
