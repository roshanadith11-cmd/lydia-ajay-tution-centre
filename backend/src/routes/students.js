const express = require('express');
const router = express.Router();
const studentController = require('../controllers/studentController');
const { authenticateToken, authorizeRoles } = require('../middleware/auth');

router.use(authenticateToken);

// --- Topics ---
router.get('/topics', studentController.getTopics);                                    // student/teacher view topics
router.post('/topics', authorizeRoles('teacher'), studentController.saveTopic);        // teacher saves topic

// --- Homework ---
router.post('/homework', authorizeRoles('teacher'), studentController.assignHomework); // teacher assigns
router.get('/homework/my', authorizeRoles('student'), studentController.getMyHomework); // student views own
router.put('/homework/:id', authorizeRoles('student'), studentController.updateHomeworkStatus); // student updates status
router.get('/homework/submissions', authorizeRoles('teacher'), studentController.getHomeworkSubmissions); // teacher views

// --- Doubts ---
router.post('/doubts', authorizeRoles('student'), studentController.submitDoubt);      // student submits doubt
router.get('/doubts', authorizeRoles('teacher', 'student'), studentController.getDoubts); // teacher views, student views own
router.put('/doubts/:id/resolve', authorizeRoles('teacher'), studentController.resolveDoubt);

// --- Learning Progress ---
router.post('/progress', authorizeRoles('teacher'), studentController.recordProgress); // teacher records
router.get('/progress', studentController.getProgress); // student/parent views

// --- Parent Requirements ---
router.post('/requirements', authorizeRoles('parent'), studentController.addParentRequirement); // parent raises
router.get('/requirements', authorizeRoles('teacher'), studentController.getParentRequirements); // teacher views

module.exports = router;
