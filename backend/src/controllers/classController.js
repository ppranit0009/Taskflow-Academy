const Class = require('../models/Class');
const User = require('../models/User');
const { includesId, isSameId } = require('../middleware/rowLevelSecurity');

// Strip student roster/assignment IDs unless requester is admin or owning teacher
const sanitizeClassForUser = (clsDoc, user) => {
  const plain = typeof clsDoc.toObject === 'function' ? clsDoc.toObject() : { ...clsDoc };
  const isOwner = isSameId(plain.teacher?._id || plain.teacher, user._id);
  if (user.role !== 'admin' && !isOwner) {
    delete plain.enrolledStudents;
  }
  return plain;
};

// @desc    Get available classes (rosters hidden from non-owners)
// @route   GET /api/classes
// @access  Private
const getClasses = async (req, res) => {
  try {
    const { search, grade } = req.query;
    
    let query = { status: 'active' };
    
    if (grade) {
      query.grade = grade;
    }
    
    if (search) {
      query.$or = [
        { name: { $regex: search, $options: 'i' } },
        { code: { $regex: search, $options: 'i' } },
        { subjects: { $in: [new RegExp(search, 'i')] } }
      ];
    }

    const classes = await Class.find(query)
      .select('-enrolledStudents')
      .populate('teacher', 'name email')
      .sort({ createdAt: -1 });

    res.status(200).json({
      success: true,
      count: classes.length,
      data: classes
    });
  } catch (error) {
    res.status(500).json({
      message: 'Server error',
      error: error.message
    });
  }
};

// @desc    Get single class (only enrolled student, owning teacher, or admin)
// @route   GET /api/classes/:id
// @access  Private
const getClassById = async (req, res) => {
  try {
    const cls = await Class.findById(req.params.id).populate('teacher', 'name email');
    if (!cls) {
      return res.status(404).json({ message: 'Class not found' });
    }

    const isOwner = isSameId(cls.teacher?._id || cls.teacher, req.user._id);
    const isEnrolled = includesId(cls.enrolledStudents, req.user._id) || includesId(req.user.enrolledClasses, cls._id);

    if (req.user.role !== 'admin' && !isOwner && !isEnrolled) {
      return res.status(403).json({ message: 'Forbidden: you do not have access to this class' });
    }

    return res.status(200).json({
      success: true,
      data: sanitizeClassForUser(cls, req.user)
    });
  } catch (error) {
    return res.status(500).json({ message: 'Server error', error: error.message });
  }
};

// @desc    Join a class (students only)
// @route   POST /api/classes/join
// @access  Private
const joinClass = async (req, res) => {
  try {
    const { classCode } = req.body;
    const userId = req.user._id;

    // Find class by code
    const classToJoin = await Class.findOne({ code: String(classCode || '').toUpperCase() });
    
    if (!classToJoin) {
      return res.status(404).json({
        message: 'Invalid class code'
      });
    }

    // Check if class is full
    if (classToJoin.isFull) {
      return res.status(400).json({
        message: 'This class is already full'
      });
    }

    // Check if user is already enrolled
    if (includesId(classToJoin.enrolledStudents, userId)) {
      return res.status(400).json({
        message: 'You are already enrolled in this class'
      });
    }

    // Add user to class
    classToJoin.enrolledStudents.push(userId);
    classToJoin.currentStudents += 1;
    await classToJoin.save();

    // Add class to user's enrolled classes
    const user = await User.findById(userId);
    user.enrolledClasses.push(classToJoin._id);
    await user.save();

    res.status(200).json({
      success: true,
      message: 'Successfully joined the class',
      data: sanitizeClassForUser(classToJoin, req.user)
    });
  } catch (error) {
    res.status(500).json({
      message: 'Server error',
      error: error.message
    });
  }
};

// @desc    Get user's own enrolled or taught classes
// @route   GET /api/classes/enrolled
// @access  Private
const getEnrolledClasses = async (req, res) => {
  try {
    if (req.user.role === 'admin') {
      const allClasses = await Class.find({}).populate('teacher', 'name email').sort({ createdAt: -1 });
      return res.status(200).json({ success: true, count: allClasses.length, data: allClasses });
    }

    if (req.user.role === 'teacher' || req.user.role === 'classTeacher') {
      const taughtClasses = await Class.find({ teacher: req.user._id }).populate('teacher', 'name email');
      return res.status(200).json({ success: true, count: taughtClasses.length, data: taughtClasses });
    }

    const user = await User.findById(req.user._id).populate({
      path: 'enrolledClasses',
      select: '-enrolledStudents',
      populate: {
        path: 'teacher',
        select: 'name email'
      }
    });

    res.status(200).json({
      success: true,
      count: user.enrolledClasses.length,
      data: user.enrolledClasses
    });
  } catch (error) {
    res.status(500).json({
      message: 'Server error',
      error: error.message
    });
  }
};

// @desc    Create a new class (teacher only)
// @route   POST /api/classes
// @access  Private (Teacher/ClassTeacher/Admin)
const createClass = async (req, res) => {
  try {
    const { name, code, grade, section, description, roomNumber, schedule, maxStudents, subjects } = req.body;

    // Check if class code already exists
    const existingClass = await Class.findOne({ code: code.toUpperCase() });
    if (existingClass) {
      return res.status(400).json({
        message: 'Class code already exists'
      });
    }

    const classData = {
      name,
      code: code.toUpperCase(),
      grade,
      section,
      description,
      roomNumber,
      schedule,
      maxStudents,
      subjects,
      teacher: req.user._id
    };

    const newClass = await Class.create(classData);

    res.status(201).json({
      success: true,
      message: 'Class created successfully',
      data: newClass
    });
  } catch (error) {
    res.status(500).json({
      message: 'Server error',
      error: error.message
    });
  }
};

module.exports = {
  getClasses,
  getClassById,
  joinClass,
  getEnrolledClasses,
  createClass
};
