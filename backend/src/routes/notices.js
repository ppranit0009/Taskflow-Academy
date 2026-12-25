const express = require('express');
const router = express.Router();
const {
  getNotices,
  getPinnedNotices,
  getNoticeById,
  createNotice,
  updateNotice,
  deleteNotice,
  togglePinNotice,
  addComment,
  searchNotices,
  getNoticeStats
} = require('../controllers/noticeController');
const { protect, authorize } = require('../middleware/auth');
const { requireFeatureFlag } = require('../services/featureFlags');

// All notice routes require authentication for strict role/class row-level filtering
router.use(protect);

router.get('/', getNotices);
router.get('/pinned', getPinnedNotices);
router.get('/search', searchNotices);
router.get('/stats', authorize('admin'), getNoticeStats);
router.get('/:id', getNoticeById);

router.post('/', authorize('admin', 'teacher', 'classTeacher'), createNotice);
router.put('/:id', updateNotice);
router.delete('/:id', deleteNotice);
router.patch('/:id/pin', togglePinNotice);
router.post('/:id/comments', requireFeatureFlag('noticeComments'), addComment);

module.exports = router;
