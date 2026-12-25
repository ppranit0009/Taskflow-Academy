import React, { useState, useEffect, lazy, Suspense } from 'react';
import { Moon, Sun, GraduationCap, LogOut, Lock, User, Plus, ShieldCheck, ShieldAlert, X } from 'lucide-react';
import PageLoader from './components/PageLoader';
import { FormErrorBanner, FormFieldError } from './components/FormFieldError';
import { useToast } from './context/ToastContext';
import { useFeatureFlags } from './context/FeatureFlagContext';
import { getTwoFactorStatus } from './utils/totp';
import { filterRecordsForUser } from './utils/userScope';
import { IS_STAGING, getScopedEnvKey } from './utils/env';

const StudentView = lazy(() => import('./components/StudentView'));
const TeacherView = lazy(() => import('./components/TeacherView'));
const ClassTeacherView = lazy(() => import('./components/ClassTeacherView'));
const AdminView = lazy(() => import('./components/AdminView'));
const StudentProfile = lazy(() => import('./components/StudentProfile'));
const TeacherProfile = lazy(() => import('./components/TeacherProfile'));
const RegistrationForm = lazy(() => import('./components/RegistrationForm'));
const ScheduleManager = lazy(() => import('./components/ScheduleManager'));
const TwoFactorChallenge = lazy(() => import('./components/TwoFactorChallenge'));
const TwoFactorSetupModal = lazy(() => import('./components/TwoFactorSetupModal'));
// Data will be fetched from backend API

function App() {
  // Initialize state from environment-scoped localStorage or defaults
  const [role, setRole] = useState(() => {
    const saved = localStorage.getItem(getScopedEnvKey('taskflow-role'));
    return saved || 'student';
  });
  const [darkMode, setDarkMode] = useState(() => {
    const saved = localStorage.getItem(getScopedEnvKey('taskflow-darkMode'));
    return saved === 'true';
  });
  const [isLoggedIn, setIsLoggedIn] = useState(() => {
    const saved = localStorage.getItem(getScopedEnvKey('taskflow-isLoggedIn'));
    return saved === 'true';
  });
  const [activeUser, setActiveUser] = useState(() => {
    const saved = localStorage.getItem(getScopedEnvKey('taskflow-activeUser'));
    return saved ? JSON.parse(saved) : null;
  });
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loginErrors, setLoginErrors] = useState({});
  const [showProfile, setShowProfile] = useState(false);
  const [pendingTwoFactor, setPendingTwoFactor] = useState(null);
  const [showTwoFactorModal, setShowTwoFactorModal] = useState(false);
  const [twoFactorStatus, setTwoFactorStatus] = useState(() => getTwoFactorStatus(activeUser?.id));
  const [dismissed2faPrompt, setDismissed2faPrompt] = useState(false);
  const toast = useToast();
  const { isFeatureEnabled } = useFeatureFlags();

  // State for data management (will be fetched from API)
  const [studentList, setStudentList] = useState([
    {
      id: 'S1001',
      name: 'Alice Johnson',
      email: 'alice.j@taskflow.academy',
      classId: 'C101',
      progress: 85,
      status: 'On Track',
      avatar: 'AJ',
      role: 'student'
    },
    {
      id: 'S1002',
      name: 'Bob Smith',
      email: 'bob.s@taskflow.academy',
      classId: 'C101',
      progress: 92,
      status: 'Ahead',
      avatar: 'BS',
      role: 'student'
    },
    {
      id: 'S1003',
      name: 'Carol Davis',
      email: 'carol.d@taskflow.academy',
      classId: 'C102',
      progress: 78,
      status: 'On Track',
      avatar: 'CD',
      role: 'student'
    },
    {
      id: 'S1004',
      name: 'David Wilson',
      email: 'david.w@taskflow.academy',
      classId: 'C102',
      progress: 88,
      status: 'Ahead',
      avatar: 'DW',
      role: 'student'
    }
  ]);
  
  // Mock subjects for testing
  const [mockSubjects] = useState([
    { id: 'SUB001', name: 'Mathematics', code: 'MATH' },
    { id: 'SUB002', name: 'Physics', code: 'PHY' },
    { id: 'SUB003', name: 'Chemistry', code: 'CHEM' },
    { id: 'SUB004', name: 'Biology', code: 'BIO' },
    { id: 'SUB005', name: 'Computer Science', code: 'CS' }
  ]);
  const [teacherList, setTeacherList] = useState([
    {
      id: 'T2001',
      name: 'Sarah Johnson',
      email: 'sarah.j@taskflow.academy',
      password: '123',
      department: 'Mathematics',
      avatar: 'SJ',
      role: 'teacher',
      subjects: ['SUB001', 'SUB005']
    },
    {
      id: 'T2002',
      name: 'David Chen',
      email: 'david.c@taskflow.academy',
      password: '123',
      department: 'Physics',
      avatar: 'DC',
      role: 'teacher',
      subjects: ['SUB002', 'SUB005']
    }
  ]);
  const [classTeacherList, setClassTeacherList] = useState([
    {
      id: 'CT3001',
      name: 'Michael Brown',
      email: 'michael.b@taskflow.academy',
      password: '123',
      classId: 'C101',
      department: 'Administration',
      avatar: 'MB',
      role: 'classTeacher',
      permissions: {
        viewAllSubjects: true,
        markAttendance: true,
        viewTeacherActivity: true,
        generateReports: true,
        contactParents: true
      }
    },
    {
      id: 'CT3002',
      name: 'Emily Davis',
      email: 'emily.d@taskflow.academy',
      password: '123',
      classId: 'C102',
      department: 'Administration',
      avatar: 'ED',
      role: 'classTeacher',
      permissions: {
        viewAllSubjects: true,
        markAttendance: true,
        viewTeacherActivity: true,
        generateReports: true,
        contactParents: true
      }
    }
  ]);

  // Registration View State
  const [isRegistering, setIsRegistering] = useState(false);

  // Attendance State
  const [attendanceList, setAttendanceList] = useState([]);

  // Create Assignment State
  const [showCreateAssignmentModal, setShowCreateAssignmentModal] = useState(false);
  
  // Schedule Manager State
  const [showScheduleManager, setShowScheduleManager] = useState(false);

  // Toggle Dark Mode
  useEffect(() => {
    if (darkMode) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
    localStorage.setItem(getScopedEnvKey('taskflow-darkMode'), darkMode.toString());
  }, [darkMode]);

  // Save role to localStorage
  useEffect(() => {
    localStorage.setItem(getScopedEnvKey('taskflow-role'), role);
  }, [role]);

  // Save login state to localStorage
  useEffect(() => {
    localStorage.setItem(getScopedEnvKey('taskflow-isLoggedIn'), isLoggedIn.toString());
  }, [isLoggedIn]);

  // Save active user to localStorage
  useEffect(() => {
    const key = getScopedEnvKey('taskflow-activeUser');
    if (activeUser) {
      localStorage.setItem(key, JSON.stringify(activeUser));
    } else {
      localStorage.removeItem(key);
    }
  }, [activeUser]);

  const toggleTheme = () => setDarkMode(!darkMode);

  // Keep 2FA status synced when activeUser changes
  useEffect(() => {
    setTwoFactorStatus(getTwoFactorStatus(activeUser?.id));
    setDismissed2faPrompt(false);
  }, [activeUser?.id]);

  // Handle Registration
  const handleRegister = (formData) => {
    const isStudent = formData.role === 'student';
    const isClassTeacher = formData.role === 'classTeacher';
    // Remove admin registration - only exclusive admin login
    const list = isStudent ? studentList : isClassTeacher ? classTeacherList : teacherList;
    const prefix = isStudent ? 'S' : isClassTeacher ? 'CT' : 'T';
    const baseId = isStudent ? 1000 : isClassTeacher ? 3000 : 2000;

    // Generate simple ID: prefix + (baseId + length + 1)
    // Finding max ID to be safe
    const maxIdNum = list.reduce((max, user) => {
      const num = parseInt(user.id.replace(prefix, ''));
      return num > max ? num : max;
    }, baseId);

    const newId = `${prefix}${maxIdNum + 1}`;

    const newUser = {
      id: newId,
      name: formData.name,
      email: formData.email,
      phone: formData.phone,
      password: formData.password,
      ...formData.role === 'student' ? {
        classId: 'C101', // Default class
        progress: 0,
        status: 'On Track',
        avatar: formData.name.split(' ').map(n => n[0]).join('').toUpperCase(),
        lastActive: 'Just now'
      } : formData.role === 'classTeacher' ? {
        classId: 'C101', // Default assigned class
        department: 'Administration',
        avatar: formData.name.split(' ').map(n => n[0]).join('').toUpperCase(),
        role: 'classTeacher',
        permissions: {
          viewAllSubjects: true,
          markAttendance: true,
          viewTeacherActivity: true,
          generateReports: true,
          contactParents: true
        }
      } : {
        department: 'General',
        role: 'teacher',
        avatar: formData.name.split(' ').map(n => n[0]).join('').toUpperCase()
      }
    };

    if (isStudent) {
      setStudentList([...studentList, newUser]);
    } else if (isClassTeacher) {
      setClassTeacherList([...classTeacherList, newUser]);
    } else {
      setTeacherList([...teacherList, newUser]);
    }

    toast.success(`Account created! Your User ID is ${newId}.`, { title: 'Registration Complete' });
    return { success: true, id: newId };
  };

  const completeSignIn = (targetRole, targetUser) => {
    setRole(targetRole);
    setActiveUser(targetUser);
    setIsLoggedIn(true);
    setPendingTwoFactor(null);
    setError('');
    setUsername('');
    setPassword('');
    const welcomeText = targetRole === 'admin'
      ? 'Welcome back, System Administrator!'
      : `Welcome back, ${targetUser.name}!`;
    toast.success(welcomeText);
  };

  const initiateLogin = (targetRole, targetUser) => {
    const status = getTwoFactorStatus(targetUser.id);
    if (isFeatureEnabled('twoFactorAuth') && status.enabled) {
      setPendingTwoFactor({ role: targetRole, user: targetUser });
      setError('');
      setPassword('');
      toast.info('Password verified. Enter your 2FA code to complete sign-in.', {
        title: '2-Step Verification',
      });
      return;
    }

    completeSignIn(targetRole, targetUser);
  };

  // Handle Login
  const handleLogin = (e) => {
    e.preventDefault();
    const cleanUsername = username.trim();
    const cleanPassword = password.trim();
    const fieldErrors = {};

    if (!cleanUsername) {
      fieldErrors.username = 'User ID is required.';
    }
    if (!cleanPassword) {
      fieldErrors.password = 'Password is required.';
    }

    if (Object.keys(fieldErrors).length > 0) {
      setLoginErrors(fieldErrors);
      const msg = 'Please fill in all required sign-in fields.';
      setError(msg);
      toast.warning(msg);
      return;
    }

    setLoginErrors({});

    // Search in Students, Teachers, Class Teachers
    const student = studentList.find(s => s.id === cleanUsername);
    const teacher = teacherList.find(t => t.id === cleanUsername);
    const classTeacher = classTeacherList.find(ct => ct.id === cleanUsername);

    // Exclusive admin login - only for you (PRANIT_ADMIN)
    const isAdmin = cleanUsername === 'PRANIT_ADMIN' && cleanPassword === 'pranit123';

    if (isAdmin) {
      initiateLogin('admin', {
        id: 'PRANIT_ADMIN',
        name: 'Pranit Patil',
        email: 'admin@taskflow.academy',
        role: 'admin',
        status: 'active',
        permissions: {
          canManageUsers: true,
          canManageClasses: true,
          canManageSystem: true,
          canViewReports: true,
          canDeleteData: true,
          canManageSettings: true
        }
      });
      return;
    }

    if (student && (cleanPassword === '123' || cleanPassword === student.password)) {
      initiateLogin('student', student);
      return;
    }

    if (teacher && (cleanPassword === '123' || cleanPassword === teacher.password)) {
      initiateLogin('teacher', teacher);
      return;
    }

    if (classTeacher && (cleanPassword === '123' || cleanPassword === classTeacher.password)) {
      initiateLogin('classTeacher', classTeacher);
      return;
    }

    // Not found
    console.log(`Failed login attempt: ID=${cleanUsername}`); // Debugging
    const failedMsg = 'User ID not found or incorrect password.';
    setError(failedMsg);
    toast.error(failedMsg, { title: 'Sign In Failed' });
  };

  const handleLogout = () => {
    setIsLoggedIn(false);
    setRole(null);
    setActiveUser(null);
    setPendingTwoFactor(null);
    setShowTwoFactorModal(false);
    setUsername('');
    setPassword('');
    setError('');
    setShowProfile(false);
    setShowScheduleManager(false);
    toast.info('You have been logged out.');
  };

  const verifyCurrentUserPassword = (candidate) => {
    if (!activeUser) return false;
    const cleaned = String(candidate || '').trim();
    if (activeUser.id === 'PRANIT_ADMIN') {
      return cleaned === 'pranit123';
    }
    return cleaned === '123' || (activeUser.password && cleaned === activeUser.password);
  };

  // Handle Update Attendance (for teachers)
  const handleUpdateAttendance = (updatedRecord) => {
    const scopedRecord = {
      ...updatedRecord,
      markedById: updatedRecord.markedById || activeUser?.id,
    };

    // Check if record exists
    const existingIndex = attendanceList.findIndex(r => r.id === scopedRecord.id);

    if (existingIndex >= 0) {
      // Update existing record
      setAttendanceList(prev =>
        prev.map(record =>
          record.id === scopedRecord.id ? scopedRecord : record
        )
      );
    } else {
      // Add new record
      setAttendanceList(prev => [...prev, scopedRecord]);
    }

    toast.success('Attendance updated successfully!');
  };

  if (!isLoggedIn && pendingTwoFactor) {
    return (
      <Suspense fallback={<PageLoader />}>
        <TwoFactorChallenge
          pendingUser={pendingTwoFactor.user}
          onVerified={() => completeSignIn(pendingTwoFactor.role, pendingTwoFactor.user)}
          onCancel={() => {
            setPendingTwoFactor(null);
            setPassword('');
          }}
        />
      </Suspense>
    );
  }

  if (!isLoggedIn) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-slate-50 dark:bg-slate-950 transition-colors px-4">
        {IS_STAGING && (
          <div className="mb-4 px-4 py-2 rounded-full bg-amber-100 dark:bg-amber-900/40 border border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-200 text-xs font-bold uppercase tracking-wider">
            Staging Environment — Tests Never Affect Live Users
          </div>
        )}
        <div className="bg-white dark:bg-slate-900 p-8 rounded-2xl shadow-xl border border-slate-200 dark:border-slate-800 w-full max-w-md backdrop-blur-sm">

          {isRegistering ? (
            <Suspense fallback={<PageLoader />}>
              <RegistrationForm
                onRegister={handleRegister}
                onBackToLogin={() => setIsRegistering(false)}
              />
            </Suspense>
          ) : (
            <>
              <div className="text-center mb-8">
                <div className="bg-indigo-600 w-16 h-16 rounded-xl flex items-center justify-center mx-auto mb-4 shadow-lg shadow-indigo-500/20">
                  <GraduationCap className="text-white w-8 h-8" />
                </div>
                <h1 className="text-2xl font-bold text-slate-900 dark:text-white mb-2">TaskFlow Academy</h1>
                <p className="text-slate-500 dark:text-slate-400">Sign in to your account</p>
              </div>

              <form onSubmit={handleLogin} noValidate className="space-y-4">
                <FormErrorBanner message={error} />

                <div className="space-y-1">
                  <label className="text-sm font-medium text-slate-700 dark:text-slate-300">User ID</label>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                      <User className="h-5 w-5 text-slate-400" />
                    </div>
                    <input
                      type="text"
                      value={username}
                      onChange={(e) => {
                        setUsername(e.target.value);
                        if (loginErrors.username || error) {
                          setLoginErrors((prev) => ({ ...prev, username: '' }));
                          setError('');
                        }
                      }}
                      aria-invalid={Boolean(loginErrors.username)}
                      aria-describedby={loginErrors.username ? 'login-username-error' : undefined}
                      className={`block w-full pl-10 pr-3 py-2.5 border rounded-xl bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:border-transparent transition-all ${
                        loginErrors.username
                          ? 'border-red-500 focus:ring-red-500'
                          : 'border-slate-200 dark:border-slate-700 focus:ring-indigo-500'
                      }`}
                      placeholder="e.g. S1001 or T2001"
                    />
                  </div>
                  <FormFieldError id="login-username-error" message={loginErrors.username} />
                </div>

                <div className="space-y-1">
                  <label className="text-sm font-medium text-slate-700 dark:text-slate-300">Password</label>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                      <Lock className="h-5 w-5 text-slate-400" />
                    </div>
                    <input
                      type="password"
                      value={password}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        if (loginErrors.password || error) {
                          setLoginErrors((prev) => ({ ...prev, password: '' }));
                          setError('');
                        }
                      }}
                      aria-invalid={Boolean(loginErrors.password)}
                      aria-describedby={loginErrors.password ? 'login-password-error' : undefined}
                      className={`block w-full pl-10 pr-3 py-2.5 border rounded-xl bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:border-transparent transition-all ${
                        loginErrors.password
                          ? 'border-red-500 focus:ring-red-500'
                          : 'border-slate-200 dark:border-slate-700 focus:ring-indigo-500'
                      }`}
                      placeholder="••••••••"
                    />
                  </div>
                  <FormFieldError id="login-password-error" message={loginErrors.password} />
                </div>

                <button
                  type="submit"
                  className="w-full py-3 px-4 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold rounded-xl shadow-lg shadow-indigo-500/30 transition-all transform active:scale-[0.98] mt-2"
                >
                  Sign In
                </button>

                <div className="mt-4 flex items-center justify-between">
                  <div className="text-sm text-slate-500">
                    Don't have an account?
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsRegistering(true)}
                    className="text-sm font-semibold text-indigo-600 hover:text-indigo-500 dark:text-indigo-400"
                  >
                    Create Account
                  </button>
                </div>

                <div className="mt-4 p-4 bg-slate-50 dark:bg-slate-800/50 rounded-lg text-xs text-slate-500 dark:text-slate-400 border border-slate-100 dark:border-slate-800">
                  <p className="font-semibold mb-1">Demo Credentials:</p>
                  <div className="space-y-1">
                    <div className="flex justify-between">
                      <span>Student: <strong>S1001 / 123</strong></span>
                      <span>Teacher: <strong>T2001 / 123</strong></span>
                    </div>
                    <div className="flex justify-between">
                      <span>Class Teacher: <strong>CT3001 / 123</strong></span>
                      <span>Admin: <strong>PRANIT_ADMIN / pranit123</strong></span>
                    </div>
                  </div>
                </div>
              </form>
            </>
          )}

          <div className="mt-8 flex justify-center">
            <button
              onClick={toggleTheme}
              className="p-2 rounded-full text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors"
            >
              {darkMode ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={`min-h-screen bg-slate-50 dark:bg-slate-950 transition-colors ${showProfile ? 'overflow-hidden' : ''}`}>
      {IS_STAGING && (
        <div className="bg-amber-500 text-slate-950 text-center py-1.5 px-4 text-xs font-bold tracking-wide">
          STAGING ENVIRONMENT — Safe for testing; isolated from live users and production data
        </div>
      )}
      {/* Navigation Bar */}
      <nav className="sticky top-0 z-50 bg-white/80 dark:bg-slate-900/80 backdrop-blur-lg border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between h-16">
            <div className="flex items-center">
              <div className="bg-indigo-600 p-2 rounded-lg mr-3">
                <GraduationCap className="text-white w-5 h-5" />
              </div>
              <span className="text-xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-indigo-600 to-violet-600 dark:from-indigo-400 dark:to-violet-400">
                TaskFlow Academy
              </span>
              <span className="ml-4 px-3 py-1 text-xs font-medium rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 capitalize">
                {role} View
              </span>
            </div>

            <div className="flex items-center space-x-4">
              {role === 'teacher' && (
                <button
                  onClick={() => setShowCreateAssignmentModal(true)}
                  className="flex items-center px-4 py-2 bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-700 hover:to-violet-700 text-white text-sm font-medium rounded-lg shadow-lg shadow-indigo-500/30 hover:shadow-xl hover:shadow-indigo-500/40 transition-all duration-200 transform hover:scale-105"
                >
                  <Plus className="w-4 h-4 mr-2" />
                  Create Assignment
                </button>
              )}
              {role === 'admin' && (
                <button
                  onClick={() => setShowScheduleManager(true)}
                  className="flex items-center px-4 py-2 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white text-sm font-medium rounded-lg shadow-lg shadow-blue-500/30 hover:shadow-xl hover:shadow-blue-500/40 transition-all duration-200 transform hover:scale-105"
                >
                  <Plus className="w-4 h-4 mr-2" />
                  Schedule Manager
                </button>
              )}

              {isFeatureEnabled('twoFactorAuth') && (
                <button
                  onClick={() => setShowTwoFactorModal(true)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors ${
                    twoFactorStatus.enabled
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100 dark:bg-emerald-900/30 dark:text-emerald-300 dark:border-emerald-800'
                      : 'bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100 dark:bg-amber-900/30 dark:text-amber-300 dark:border-amber-800'
                  }`}
                  title="Manage Two-Factor Authentication"
                >
                  {twoFactorStatus.enabled ? (
                    <ShieldCheck className="w-4 h-4" />
                  ) : (
                    <ShieldAlert className="w-4 h-4" />
                  )}
                  <span className="hidden md:inline">
                    {twoFactorStatus.enabled ? '2FA Protected' : 'Enable 2FA'}
                  </span>
                </button>
              )}

              <button
                onClick={toggleTheme}
                className="p-2 rounded-full text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800 transition-colors"
              >
                {darkMode ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
              </button>

              <button
                onClick={() => setShowProfile(true)}
                className="p-2 rounded-full text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800 transition-colors relative group"
                title="View Profile"
              >
                <User className="w-5 h-5" />
                <span className="absolute top-0 right-0 block h-2 w-2 rounded-full ring-2 ring-white dark:ring-slate-900 bg-red-400"></span>
              </button>

              <div className="h-6 w-px bg-slate-200 dark:bg-slate-700"></div>

              <button
                onClick={handleLogout}
                className="flex items-center text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-red-600 dark:hover:text-red-400 transition-colors"
              >
                <LogOut className="w-4 h-4 mr-2" />
                Logout
              </button>
            </div>
          </div>
        </div>
      </nav>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {isFeatureEnabled('twoFactorAuth') && !twoFactorStatus.enabled && !dismissed2faPrompt && (
          <div className="mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/70">
            <div className="flex items-start sm:items-center gap-3">
              <div className="p-2 rounded-xl bg-amber-100 dark:bg-amber-900/40 text-amber-600 dark:text-amber-400 flex-shrink-0">
                <ShieldAlert className="w-5 h-5" />
              </div>
              <div>
                <p className="text-sm font-bold text-amber-900 dark:text-amber-200">
                  Protect your account with Two-Factor Authentication (2FA)
                </p>
                <p className="text-xs text-amber-800 dark:text-amber-300">
                  Even if someone steals your password, they cannot sign in without your authenticator code.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 self-end sm:self-center">
              <button
                type="button"
                onClick={() => setShowTwoFactorModal(true)}
                className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold shadow-sm transition-colors whitespace-nowrap"
              >
                Enable 2FA Now
              </button>
              <button
                type="button"
                onClick={() => setDismissed2faPrompt(true)}
                className="p-1.5 rounded-lg text-amber-600 hover:bg-amber-100 dark:text-amber-400 dark:hover:bg-amber-900/40 transition-colors"
                aria-label="Dismiss 2FA reminder"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
        <Suspense fallback={<PageLoader />}>
          {showScheduleManager && role === 'admin' ? (
            <ScheduleManager user={activeUser} />
          ) : role === 'admin' ? (
            <AdminView
              user={activeUser}
              onLogout={handleLogout}
            />
          ) : role === 'student' ? (
            <StudentView
              user={activeUser}
              attendanceRecords={filterRecordsForUser(attendanceList, activeUser)}
              subjects={[]}
              assignments={[]}
              submissions={[]}
              notices={[]}
            />
          ) : role === 'classTeacher' ? (
            (() => {
              const scopedStudents = filterRecordsForUser(studentList, activeUser);
              const scopedStudentIds = new Set(scopedStudents.map((s) => s.id));
              const scopedAttendance = attendanceList.filter((r) => scopedStudentIds.has(r.studentId));
              return (
                <ClassTeacherView
                  user={activeUser}
                  students={scopedStudents}
                  teachers={teacherList}
                  subjects={mockSubjects}
                  attendanceRecords={scopedAttendance}
                  assignments={[]}
                  submissions={[]}
                  onUpdateAttendance={handleUpdateAttendance}
                  classes={[]}
                  notices={[]}
                />
              );
            })()
          ) : (
            <TeacherView
              user={activeUser}
              attendanceRecords={filterRecordsForUser(attendanceList, { ...activeUser, role: 'teacher' }, { ownerIdField: 'markedById' })}
              onUpdateAttendance={handleUpdateAttendance}
              subjects={[]}
              notices={[]}
              showCreateModal={showCreateAssignmentModal}
              setShowCreateModal={setShowCreateAssignmentModal}
            />
          )}
        </Suspense>
      </main>

      {/* Profile Modals - Load profile chunk & class data only when opened */}
      {showProfile && (
        <Suspense fallback={null}>
          {role === 'student' ? (
            <StudentProfile
              isOpen={showProfile}
              onClose={() => setShowProfile(false)}
              assignments={[]}
              submissions={[]}
              user={activeUser}
            />
          ) : (
            <TeacherProfile
              isOpen={showProfile}
              onClose={() => setShowProfile(false)}
              students={role === 'classTeacher' ? filterRecordsForUser(studentList, activeUser) : []}
              assignments={[]}
              submissions={[]}
              user={activeUser}
            />
          )}
        </Suspense>
      )}
      {/* Two-Factor Security Setup Modal */}
      {showTwoFactorModal && (
        <Suspense fallback={null}>
          <TwoFactorSetupModal
            isOpen={showTwoFactorModal}
            onClose={() => setShowTwoFactorModal(false)}
            user={activeUser}
            verifyPassword={verifyCurrentUserPassword}
            onStatusChange={(nextStatus) => setTwoFactorStatus(nextStatus)}
          />
        </Suspense>
      )}
    </div>
  );
}

export default App;
