const express = require('express');
const router = express.Router();
const gradesController = require('../controllers/gradesController');
const { authenticateToken, authorizeRoles } = require('../middleware/auth');

router.use(authenticateToken);

// ============================================
// TEACHER ROUTES
// ============================================

// Add a grade (teacher or admin)
router.post('/', authorizeRoles('admin', 'teacher'), gradesController.addGrade);

// Edit a grade (teacher who created it or admin)
router.put('/:id', authorizeRoles('admin', 'teacher'), gradesController.editGrade);

// Delete a grade (teacher who created it or admin)
router.delete('/:id', authorizeRoles('admin', 'teacher'), gradesController.deleteGrade);

// Get grades assigned by this teacher
router.get('/my', authorizeRoles('teacher'), gradesController.getTeacherGrades);

// ============================================
// STUDENT ROUTES
// ============================================

// Get my own grades
router.get('/me', gradesController.getMyGrades);

// ============================================
// PARENT ROUTES
// ============================================

// Get child's grades
router.get('/child', gradesController.getChildGrades);

// ============================================
// ADMIN ROUTES
// ============================================

// Get all grades (admin only)
router.get('/all', authorizeRoles('admin'), gradesController.getAllGrades);

// ============================================
// SHARED: Get single grade by ID
// ============================================

router.get('/:id', gradesController.getGradeById);

module.exports = router;
