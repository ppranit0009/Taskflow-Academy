import { getScopedEnvKey } from './env';

/** Build an environment- and user-scoped localStorage key so staging/user data stays isolated. */
export function getUserScopedKey(baseKey, userId) {
  const envKey = getScopedEnvKey(baseKey);
  return userId ? `${envKey}:${userId}` : envKey;
}

/** Row-level filter for frontend records based on user role and ownership. */
export function filterRecordsForUser(records = [], user, options = {}) {
  if (!Array.isArray(records) || !user) return [];
  const { studentIdField = 'studentId', classIdField = 'classId', ownerIdField = 'teacherId' } = options;

  if (user.role === 'admin') {
    return records;
  }

  if (user.role === 'student') {
    return records.filter((item) => item?.[studentIdField] === user.id);
  }

  if (user.role === 'classTeacher') {
    return records.filter((item) => !user.classId || item?.[classIdField] === user.classId);
  }

  if (user.role === 'teacher') {
    return records.filter(
      (item) => item?.[ownerIdField] === user.id || item?.submittedBy === user.name
    );
  }

  return [];
}
