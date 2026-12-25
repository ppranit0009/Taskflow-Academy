const express = require('express');
const { getClasses, getClassById, joinClass, getEnrolledClasses, createClass } = require('../controllers/classController');
const { protect, authorize } = require('../middleware/auth');
const { requireFeatureFlag } = require('../services/featureFlags');

const router = express.Router();

router.use(protect);

router.get('/', getClasses);
router.post('/join', authorize('student'), requireFeatureFlag('studentClassJoin'), joinClass);
router.get('/enrolled', getEnrolledClasses);
router.get('/:id', getClassById);
router.post('/', authorize('teacher', 'classTeacher', 'admin'), createClass);

module.exports = router;
