const express = require('express');
const Attendance = require('../models/Attendance');
const Class = require('../models/Class');
const { protect, authorize } = require('../middleware/auth');
const { buildAttendanceScopeFilter, isSameId } = require('../middleware/rowLevelSecurity');

const router = express.Router();

router.use(protect);

// @desc    Get attendance records strictly scoped to the authenticated user
// @route   GET /api/attendance
router.get('/', async (req, res) => {
  try {
    const scopeFilter = buildAttendanceScopeFilter(req.user);
    const { date, classId, studentId } = req.query;

    if (req.user.role === 'student' && studentId && !isSameId(studentId, req.user._id)) {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: students can only view their own attendance records',
      });
    }

    const query = { ...scopeFilter };
    if (date) query.date = date;
    if (classId) query.class = classId;
    if (studentId && req.user.role !== 'student') query.student = studentId;

    const records = await Attendance.find(query)
      .populate('student', 'name id email')
      .populate('class', 'name code section')
      .sort({ date: -1 });

    return res.status(200).json({
      success: true,
      count: records.length,
      data: records,
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
});

// @desc    Mark attendance for a student in a teacher's class (Teacher / ClassTeacher / Admin)
// @route   POST /api/attendance/mark
router.post('/mark', authorize('teacher', 'classTeacher', 'admin'), async (req, res) => {
  try {
    const { studentId, classId, subjectId, date, status, notes } = req.body;
    if (!studentId || !classId || !date || !status) {
      return res.status(400).json({
        success: false,
        message: 'studentId, classId, date, and status are required',
      });
    }

    const cls = await Class.findById(classId);
    if (!cls) {
      return res.status(404).json({ success: false, message: 'Class not found' });
    }

    if (req.user.role !== 'admin' && !isSameId(cls.teacher, req.user._id)) {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: you can only mark attendance for classes you manage',
      });
    }

    const record = await Attendance.findOneAndUpdate(
      { student: studentId, class: classId, date },
      {
        $set: {
          subject: subjectId,
          status,
          notes,
          markedAt: new Date().toISOString(),
          markedBy: req.user._id,
        },
      },
      { new: true, upsert: true, runValidators: true }
    );

    return res.status(200).json({ success: true, data: record });
  } catch (error) {
    return res.status(400).json({ success: false, message: error.message });
  }
});

module.exports = router;
