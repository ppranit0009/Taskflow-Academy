const Teacher = require('../models/Teacher');

/** Check whether a Mongoose ObjectId or string matches the authenticated user. */
function isSameId(a, b) {
  if (!a || !b) return false;
  return String(a) === String(b);
}

/** Check whether an array of ObjectIds contains the target ID. */
function includesId(list = [], targetId) {
  if (!targetId || !Array.isArray(list)) return false;
  return list.some((item) => isSameId(item?._id || item, targetId));
}

/** Resolve whether `teacherIdentifier` belongs to the authenticated `req.user`. */
async function ownsTeacherIdentity(user, teacherIdentifier) {
  if (!user || !teacherIdentifier) return false;
  if (user.role === 'admin') return true;
  if (isSameId(user._id, teacherIdentifier) || isSameId(user.id, teacherIdentifier)) {
    return true;
  }

  const teacher = await Teacher.findById(teacherIdentifier).select('email id').lean();
  if (!teacher) return false;

  return (
    (teacher.email && user.email && teacher.email.toLowerCase() === user.email.toLowerCase()) ||
    (teacher.id && user.id && teacher.id === user.id)
  );
}

/** Express middleware allowing access only to the owner (`:paramName`) or an admin. */
function requireSelfOrAdmin(paramName = 'id') {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ success: false, message: 'Not authorized' });
    }
    if (req.user.role === 'admin') {
      return next();
    }

    const targetId = req.params[paramName];
    if (isSameId(req.user._id, targetId) || isSameId(req.user.id, targetId)) {
      return next();
    }

    return res.status(403).json({
      success: false,
      message: 'Forbidden: you can only access your own records',
    });
  };
}

/** Compute the allowed Notice `audience` values strictly from the authenticated user's role. */
function getAllowedNoticeAudiences(role) {
  switch (role) {
    case 'admin':
      return null; // Unrestricted
    case 'classTeacher':
      return ['all', 'classTeachers', 'teachers', 'faculty'];
    case 'teacher':
      return ['all', 'teachers', 'faculty'];
    case 'student':
    default:
      return ['all', 'students'];
  }
}

/** Build a row-level Mongoose filter scoping Notice visibility to `req.user`. */
function buildNoticeScopeFilter(user, requestedAudience = null) {
  const allowedAudiences = getAllowedNoticeAudiences(user?.role);

  if (!allowedAudiences) {
    return requestedAudience && requestedAudience !== 'all'
      ? { audience: requestedAudience }
      : {};
  }

  const filter = {
    audience: { $in: allowedAudiences },
  };

  if (requestedAudience && requestedAudience !== 'all') {
    if (!allowedAudiences.includes(requestedAudience)) {
      // Force empty result when requesting an audience above the user's role
      return { _id: null };
    }
    filter.audience = requestedAudience;
  }

  if (user.role === 'student') {
    const enrolled = user.enrolledClasses || [];
    filter.$and = [
      {
        $or: [
          { targetClasses: { $exists: false } },
          { targetClasses: { $size: 0 } },
          { targetClasses: { $in: enrolled } },
        ],
      },
    ];
  }

  return filter;
}

/** Verify whether `user` is allowed to read a single Notice document. */
function canAccessNotice(user, notice) {
  if (!user || !notice) return false;
  if (user.role === 'admin') return true;
  if (isSameId(notice.author?._id || notice.author, user._id)) return true;

  const allowedAudiences = getAllowedNoticeAudiences(user.role);
  if (!allowedAudiences.includes(notice.audience)) {
    return false;
  }

  if (user.role === 'student' && Array.isArray(notice.targetClasses) && notice.targetClasses.length > 0) {
    return notice.targetClasses.some((clsId) => includesId(user.enrolledClasses, clsId));
  }

  return true;
}

/** Build a row-level Mongoose filter for Attendance records. */
function buildAttendanceScopeFilter(user) {
  if (!user) return { _id: null };
  if (user.role === 'admin') return {};
  if (user.role === 'student') return { student: user._id };
  if (user.role === 'teacher' || user.role === 'classTeacher') {
    return {
      $or: [
        { markedBy: user._id },
        { class: { $in: user.enrolledClasses || [] } },
      ],
    };
  }
  return { _id: null };
}

/** Build a row-level Mongoose filter for Assignment records. */
function buildAssignmentScopeFilter(user) {
  if (!user) return { _id: null };
  if (user.role === 'admin') return {};
  if (user.role === 'student') {
    return {
      status: 'published',
      class: { $in: user.enrolledClasses || [] },
    };
  }
  if (user.role === 'teacher' || user.role === 'classTeacher') {
    return { teacher: user._id };
  }
  return { _id: null };
}

/** Strip other students' submissions before returning an assignment to a student. */
function sanitizeAssignmentForUser(assignmentDoc, user) {
  const plain = typeof assignmentDoc.toObject === 'function'
    ? assignmentDoc.toObject()
    : { ...assignmentDoc };

  if (user.role === 'student' && Array.isArray(plain.submissions)) {
    plain.submissions = plain.submissions.filter((sub) =>
      isSameId(sub.student?._id || sub.student, user._id)
    );
  }

  return plain;
}

module.exports = {
  isSameId,
  includesId,
  ownsTeacherIdentity,
  requireSelfOrAdmin,
  getAllowedNoticeAudiences,
  buildNoticeScopeFilter,
  canAccessNotice,
  buildAttendanceScopeFilter,
  buildAssignmentScopeFilter,
  sanitizeAssignmentForUser,
};
