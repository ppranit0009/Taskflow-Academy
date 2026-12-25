const express = require('express');
const Assignment = require('../models/Assignment');
const Class = require('../models/Class');
const { protect, authorize } = require('../middleware/auth');
const {
  buildAssignmentScopeFilter,
  includesId,
  isSameId,
  sanitizeAssignmentForUser,
} = require('../middleware/rowLevelSecurity');

const router = express.Router();

router.use(protect);

// @desc    Get assignments scoped strictly to the logged-in user
// @route   GET /api/assignments
router.get('/', async (req, res) => {
  try {
    const scopeFilter = buildAssignmentScopeFilter(req.user);
    const assignments = await Assignment.find(scopeFilter)
      .populate('class', 'name code section')
      .populate('teacher', 'name email')
      .sort({ dueDate: 1 });

    const sanitized = assignments.map((item) => sanitizeAssignmentForUser(item, req.user));

    return res.status(200).json({
      success: true,
      count: sanitized.length,
      data: sanitized,
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
});

// @desc    Get a single assignment if owned/enrolled
// @route   GET /api/assignments/:id
router.get('/:id', async (req, res) => {
  try {
    const scopeFilter = buildAssignmentScopeFilter(req.user);
    const assignment = await Assignment.findOne({ _id: req.params.id, ...scopeFilter })
      .populate('class', 'name code section')
      .populate('teacher', 'name email');

    if (!assignment) {
      return res.status(404).json({
        success: false,
        message: 'Assignment not found or access denied',
      });
    }

    return res.status(200).json({
      success: true,
      data: sanitizeAssignmentForUser(assignment, req.user),
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
});

// @desc    Create an assignment (teacher/classTeacher/admin; owner bound to req.user)
// @route   POST /api/assignments
router.post('/', authorize('teacher', 'classTeacher', 'admin'), async (req, res) => {
  try {
    const assignment = await Assignment.create({
      ...req.body,
      teacher: req.user._id,
    });
    return res.status(201).json({ success: true, data: assignment });
  } catch (error) {
    return res.status(400).json({ success: false, message: error.message });
  }
});

// @desc    Submit an assignment (student only, enrolled class only, bound to req.user._id)
// @route   POST /api/assignments/submit
router.post('/submit', authorize('student'), async (req, res) => {
  try {
    const { assignmentId, fileUrl, textContent, linkUrl } = req.body;
    const assignment = await Assignment.findById(assignmentId);

    if (!assignment || assignment.status !== 'published') {
      return res.status(404).json({ success: false, message: 'Assignment not found' });
    }

    if (!includesId(req.user.enrolledClasses, assignment.class)) {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: you are not enrolled in this class',
      });
    }

    const existing = assignment.submissions.find((sub) => isSameId(sub.student, req.user._id));
    if (existing) {
      return res.status(400).json({ success: false, message: 'You have already submitted this assignment' });
    }

    const status = assignment.isOverdue ? 'late' : 'submitted';
    assignment.submissions.push({
      student: req.user._id,
      fileUrl,
      textContent,
      linkUrl,
      status,
    });
    await assignment.save();

    return res.status(200).json({
      success: true,
      message: 'Assignment submitted successfully',
      data: sanitizeAssignmentForUser(assignment, req.user),
    });
  } catch (error) {
    return res.status(400).json({ success: false, message: error.message });
  }
});

// @desc    Grade a student's submission (owning teacher or admin only)
// @route   PUT /api/assignments/:id/grade
router.put('/:id/grade', authorize('teacher', 'classTeacher', 'admin'), async (req, res) => {
  try {
    const { studentId, marks, feedback } = req.body;
    const assignment = await Assignment.findById(req.params.id);

    if (!assignment) {
      return res.status(404).json({ success: false, message: 'Assignment not found' });
    }

    if (req.user.role !== 'admin' && !isSameId(assignment.teacher, req.user._id)) {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: only the assignment owner can grade submissions',
      });
    }

    const submission = assignment.submissions.find((sub) => isSameId(sub.student, studentId));
    if (!submission) {
      return res.status(404).json({ success: false, message: 'Submission not found' });
    }

    submission.marks = marks;
    submission.feedback = feedback;
    submission.status = 'graded';
    await assignment.save();

    return res.status(200).json({ success: true, data: submission });
  } catch (error) {
    return res.status(400).json({ success: false, message: error.message });
  }
});

module.exports = router;
