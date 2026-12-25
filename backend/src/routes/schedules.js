const express = require('express');
const router = express.Router();
const scheduleController = require('../controllers/scheduleController');
const { protect, authorize } = require('../middleware/auth');
const { requireFeatureFlag } = require('../services/featureFlags');

// All routes require authentication
router.use(protect);

// Scoped read operations (row-level filtering applied in controller)
router.get('/', scheduleController.getSchedules);
router.get('/grid', scheduleController.getTimetableGrid);
router.get('/:id', scheduleController.getScheduleById);

// Admin & Class Teacher write operations
router.post('/', authorize('admin', 'classTeacher'), scheduleController.createSchedule);
router.put('/:id', authorize('admin', 'classTeacher'), scheduleController.updateSchedule);
router.delete('/:id', authorize('admin', 'classTeacher'), scheduleController.deleteSchedule);

// Advanced scheduling features (kill-switch guarded)
router.post('/auto-generate', authorize('admin', 'classTeacher'), requireFeatureFlag('autoScheduleGenerator'), scheduleController.generateAutoSchedule);
router.post('/detect-conflicts', authorize('admin', 'classTeacher'), requireFeatureFlag('autoScheduleGenerator'), scheduleController.detectConflicts);

module.exports = router;
