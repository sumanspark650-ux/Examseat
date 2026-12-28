import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  GraduationCap,
  Loader2,
  Lock,
  ShieldCheck,
} from 'lucide-react';
import { SmartStudentLogo } from './SmartStudentLogo';
import { useFirebase } from '../contexts/FirebaseContext';
import { fetchPublicAllotments, PublicSeatRecord } from '../services/firestoreService';
import { parseStudyYear } from '../utils/validation';
import { AnimatedBackground } from './AnimatedBackground';
import { PortalCard3D } from './PortalCard3D';

interface LoginPortalProps {
  onStudentLoginSuccess?: (seat: PublicSeatRecord) => void;
}

function normalizeText(value: string): string {
  return value.trim().replace(/\s+/g, ' ').toLowerCase();
}

export const LoginPortal: React.FC<LoginPortalProps> = ({ onStudentLoginSuccess }) => {
  const {
    signInAsAdminWithCredentials,
    sendAdminPasswordReset,
    isSigningIn,
    authError,
    clearAuthError,
  } = useFirebase();

  const [showAdminLoginPage, setShowAdminLoginPage] = useState(false);
  const [showStudentLoginPage, setShowStudentLoginPage] = useState(false);
  const [adminUserId, setAdminUserId] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [resetNotice, setResetNotice] = useState<string | null>(null);

  const [studentName, setStudentName] = useState('');
  const [studentRollNo, setStudentRollNo] = useState('');
  const [studentDepartment, setStudentDepartment] = useState('');
  const [studentYear, setStudentYear] = useState('');
  const [availableDepartments, setAvailableDepartments] = useState<string[]>([]);
  const [availableYears, setAvailableYears] = useState<number[]>([]);
  const [departmentsLoading, setDepartmentsLoading] = useState(false);
  const [studentLoading, setStudentLoading] = useState(false);
  const [studentError, setStudentError] = useState<string | null>(null);

  const openAdminLoginPage = () => {
    clearAuthError();
    setResetNotice(null);
    setShowStudentLoginPage(false);
    setShowAdminLoginPage(true);
  };

  const closeAdminLoginPage = () => {
    clearAuthError();
    setResetNotice(null);
    setAdminPassword('');
    setShowPassword(false);
    setShowAdminLoginPage(false);
  };

  const loadPublishedOptions = async () => {
    setDepartmentsLoading(true);
    try {
      const seats = await fetchPublicAllotments();
      const uniqueDepts = Array.from(
        new Set(seats.map((s) => s.department.trim()).filter(Boolean))
      ).sort((a, b) => a.localeCompare(b));
      const uniqueYears = Array.from(
        new Set(
          seats
            .map((s) => parseStudyYear(s.year))
            .filter((yr): yr is number => yr !== undefined)
        )
      ).sort((a, b) => a - b);
      setAvailableDepartments(uniqueDepts);
      setAvailableYears(uniqueYears);
    } catch {
      setAvailableDepartments([]);
      setAvailableYears([]);
    } finally {
      setDepartmentsLoading(false);
    }
  };

  const openStudentLoginPage = () => {
    clearAuthError();
    setStudentError(null);
    setShowAdminLoginPage(false);
    setShowStudentLoginPage(true);
    void loadPublishedOptions();
  };

  const closeStudentLoginPage = () => {
    setStudentError(null);
    setShowStudentLoginPage(false);
  };

  const handleAdminSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setResetNotice(null);
    await signInAsAdminWithCredentials(adminUserId, adminPassword);
  };

  const handleResetPassword = async () => {
    setResetNotice(null);
    const sent = await sendAdminPasswordReset(adminUserId);
    if (sent) {
      setResetNotice(
        'If an account exists for this email, a password setup/reset link has been sent to your inbox. Check spam if needed, or use Google Sign-In below.'
      );
    }
  };

  const handleStudentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = normalizeText(studentName);
    const cleanRoll = normalizeText(studentRollNo);
    const cleanDepartment = normalizeText(studentDepartment);
    const selectedYear = parseStudyYear(studentYear);
    if (!cleanName) {
      setStudentError('Please enter your full Student Name.');
      return;
    }
    if (!cleanRoll) {
      setStudentError('Please enter your Roll Number.');
      return;
    }
    if (!cleanDepartment) {
      setStudentError('Please select or enter your Department.');
      return;
    }
    if (selectedYear === undefined) {
      setStudentError('Please select your Year of Studying.');
      return;
    }

    setStudentError(null);
    setStudentLoading(true);
    try {
      const seats = await fetchPublicAllotments();
      if (seats.length === 0) {
        setStudentError(
          'No seating plan has been published yet. Please check back once your Exam Administrator publishes the plan.'
        );
        return;
      }
      const match = seats.find(
        (s) =>
          normalizeText(s.rollNo) === cleanRoll &&
          normalizeText(s.studentName) === cleanName &&
          normalizeText(s.department) === cleanDepartment &&
          parseStudyYear(s.year) === selectedYear
      );
      if (!match) {
        const matchWithoutYear = seats.find(
          (s) =>
            normalizeText(s.rollNo) === cleanRoll &&
            normalizeText(s.studentName) === cleanName &&
            normalizeText(s.department) === cleanDepartment &&
            parseStudyYear(s.year) === undefined
        );
        if (matchWithoutYear) {
          setStudentError(
            'Your published seat record does not have a Year of Studying yet. Please ask your Exam Administrator to republish the seating plan.'
          );
          return;
        }
        setStudentError(
          'No published seat allotment matched that Student Name, Roll Number, Department, and Year of Studying. Please check your details and try again.'
        );
        return;
      }
      onStudentLoginSuccess?.(match);
    } catch (err) {
      const raw = err instanceof Error ? err.message : '';
      if (raw.startsWith('{')) {
        setStudentError('Unable to check seat allotments right now. Please try again in a moment.');
      } else {
        setStudentError(raw || 'Unable to check seat allotments right now.');
      }
    } finally {
      setStudentLoading(false);
    }
  };

  if (showAdminLoginPage) {
    return (
      <div className="relative isolate min-h-screen flex flex-col justify-center items-center px-4 py-12">
        <AnimatedBackground variant="portal" />
        <div className="max-w-md w-full space-y-6">
          <button
            type="button"
            id="btn-back-to-portal"
            onClick={closeAdminLoginPage}
            disabled={isSigningIn}
            className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-medium text-slate-200 hover:text-white transition-colors cursor-pointer disabled:opacity-50"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Portal</span>
          </button>

          <div className="bg-white/95 backdrop-blur-md rounded-2xl border border-white/25 shadow-2xl shadow-blue-950/50 p-8 space-y-6">
            <div className="text-center space-y-3">
              <div className="flex justify-center">
                <SmartStudentLogo className="w-11 h-11" />
              </div>
              <div>
                <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 mb-1">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>Authorized Admin Access Only</span>
                </div>
                <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
                  Admin Login
                </h1>
                <p className="text-sm text-slate-500 mt-1">
                  Enter your Admin User ID and password to open the Admin Console.
                </p>
              </div>
            </div>

            {authError && (
              <div className="bg-rose-50 border border-rose-200 rounded-xl p-3.5 flex items-start justify-between gap-2.5 text-xs text-rose-800">
                <div className="flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <span>{authError}</span>
                </div>
                <button
                  type="button"
                  onClick={clearAuthError}
                  className="text-rose-600 hover:text-rose-800 font-semibold shrink-0 cursor-pointer"
                >
                  Dismiss
                </button>
              </div>
            )}

            {resetNotice && (
              <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3.5 flex items-start justify-between gap-2.5 text-xs text-emerald-800">
                <div className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span>{resetNotice}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setResetNotice(null)}
                  className="text-emerald-700 hover:text-emerald-900 font-semibold shrink-0 cursor-pointer"
                >
                  Dismiss
                </button>
              </div>
            )}

            <form onSubmit={handleAdminSubmit} className="space-y-4" autoComplete="on">
              <div>
                <label
                  htmlFor="input-admin-user-id"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  User ID (Email)
                </label>
                <input
                  id="input-admin-user-id"
                  name="username"
                  type="email"
                  required
                  autoFocus
                  autoComplete="username"
                  value={adminUserId}
                  onChange={(e) => {
                    setAdminUserId(e.target.value);
                    if (authError) clearAuthError();
                    if (resetNotice) setResetNotice(null);
                  }}
                  placeholder="Enter admin email"
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                />
              </div>

              <div>
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <label
                    htmlFor="input-admin-password"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Password
                  </label>
                  <button
                    type="button"
                    id="btn-reset-admin-password"
                    onClick={() => void handleResetPassword()}
                    disabled={isSigningIn}
                    className="text-xs font-medium text-blue-600 hover:text-blue-700 disabled:opacity-50 cursor-pointer"
                  >
                    Forgot / Set Password?
                  </button>
                </div>
                <div className="relative">
                  <input
                    id="input-admin-password"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete="current-password"
                    value={adminPassword}
                    onChange={(e) => {
                      setAdminPassword(e.target.value);
                      if (authError) clearAuthError();
                    }}
                    placeholder="Enter your password"
                    className="w-full pl-3.5 pr-10 py-2.5 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                id="btn-submit-admin-login"
                disabled={isSigningIn}
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-60 disabled:cursor-wait transition-colors cursor-pointer whitespace-nowrap"
              >
                {isSigningIn ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Signing in...</span>
                  </>
                ) : (
                  <>
                    <Lock className="w-4 h-4" />
                    <span>Sign In as Admin</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </form>
          </div>

          <p className="text-center text-xs text-slate-300/80">
            Email &amp; Password only · Authorized Admin account required
          </p>
        </div>
      </div>
    );
  }

  if (showStudentLoginPage) {
    return (
      <div className="relative isolate min-h-screen flex flex-col justify-center items-center px-4 py-12">
        <AnimatedBackground variant="portal" />
        <div className="max-w-md w-full space-y-6">
          <button
            type="button"
            id="btn-back-to-portal-student"
            onClick={closeStudentLoginPage}
            disabled={studentLoading}
            className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-medium text-slate-200 hover:text-white transition-colors cursor-pointer disabled:opacity-50"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Portal</span>
          </button>

          <div className="bg-white/95 backdrop-blur-md rounded-2xl border border-white/25 shadow-2xl shadow-blue-950/50 p-8 space-y-6">
            <div className="text-center space-y-3">
              <div className="flex justify-center">
                <SmartStudentLogo className="w-11 h-11" />
              </div>
              <div>
                <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 mb-1">
                  <GraduationCap className="w-3.5 h-3.5" />
                  <span>Candidate Seat Lookup</span>
                </div>
                <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
                  Student Login
                </h1>
                <p className="text-sm text-slate-500 mt-1">
                  Enter your Student Name, Roll Number, Department, and Year of Studying to view your matching seat allotments.
                </p>
              </div>
            </div>

            {studentError && (
              <div className="bg-rose-50 border border-rose-200 rounded-xl p-3.5 flex items-start justify-between gap-2.5 text-xs text-rose-800">
                <div className="flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <span>{studentError}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setStudentError(null)}
                  className="text-rose-600 hover:text-rose-800 font-semibold shrink-0 cursor-pointer"
                >
                  Dismiss
                </button>
              </div>
            )}

            <form onSubmit={handleStudentSubmit} className="space-y-4">
              <div>
                <label
                  htmlFor="input-student-login-name"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  Student Name
                </label>
                <input
                  id="input-student-login-name"
                  name="studentName"
                  type="text"
                  required
                  autoFocus
                  maxLength={120}
                  value={studentName}
                  onChange={(e) => {
                    setStudentName(e.target.value);
                    if (studentError) setStudentError(null);
                  }}
                  placeholder="Enter your full name"
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
                />
              </div>

              <div>
                <label
                  htmlFor="input-student-login-rollno"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  Roll Number
                </label>
                <input
                  id="input-student-login-rollno"
                  name="rollNo"
                  type="text"
                  required
                  maxLength={64}
                  value={studentRollNo}
                  onChange={(e) => {
                    setStudentRollNo(e.target.value);
                    if (studentError) setStudentError(null);
                  }}
                  placeholder="e.g., CS2026-001"
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-xl font-mono focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
                />
              </div>

              <div>
                <label
                  htmlFor={
                    availableDepartments.length > 0
                      ? 'select-student-login-department'
                      : 'input-student-login-department'
                  }
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  Department
                </label>
                {availableDepartments.length > 0 ? (
                  <select
                    id="select-student-login-department"
                    name="department"
                    required
                    value={studentDepartment}
                    onChange={(e) => {
                      setStudentDepartment(e.target.value);
                      if (studentError) setStudentError(null);
                    }}
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
                  >
                    <option value="">Select your department</option>
                    {availableDepartments.map((dept) => (
                      <option key={dept} value={dept}>
                        {dept}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    id="input-student-login-department"
                    name="department"
                    type="text"
                    required
                    maxLength={100}
                    value={studentDepartment}
                    onChange={(e) => {
                      setStudentDepartment(e.target.value);
                      if (studentError) setStudentError(null);
                    }}
                    placeholder={
                      departmentsLoading
                        ? 'Loading departments...'
                        : 'Enter your department (e.g., Computer Science)'
                    }
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
                  />
                )}
              </div>

              <div>
                <label
                  htmlFor="select-student-login-year"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  Year of Studying
                </label>
                <select
                  id="select-student-login-year"
                  name="year"
                  required
                  value={studentYear}
                  onChange={(e) => {
                    setStudentYear(e.target.value);
                    if (studentError) setStudentError(null);
                  }}
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
                >
                  <option value="">
                    {departmentsLoading ? 'Loading years...' : 'Select your year of studying'}
                  </option>
                  {Array.from(new Set([1, 2, 3, ...availableYears]))
                    .sort((a, b) => a - b)
                    .map((yr) => (
                      <option key={yr} value={String(yr)}>
                        {yr} Year
                      </option>
                    ))}
                </select>
              </div>

              <button
                type="submit"
                id="btn-submit-student-login"
                disabled={studentLoading}
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 disabled:cursor-wait transition-colors cursor-pointer whitespace-nowrap"
              >
                {studentLoading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Finding seat...</span>
                  </>
                ) : (
                  <>
                    <GraduationCap className="w-4 h-4" />
                    <span>View My Seat Allotment</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </form>
          </div>

          <p className="text-center text-xs text-slate-300/80">
            Student Name, Roll Number, Department &amp; Year lookup · Published seat allotments
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="relative isolate min-h-screen flex flex-col justify-center items-center px-4 py-12">
      <AnimatedBackground variant="portal" />
      <div className="max-w-4xl w-full space-y-10">
        {/* Brand Intro */}
        <div className="perspective-scene text-center space-y-4">
          <div className="relative flex justify-center items-center py-2">
            {/* Soft cyan orbital halo ring */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute w-24 h-24 rounded-full border border-cyan-400/55 shadow-[0_0_24px_rgba(34,211,238,0.35)] animate-orbit-ring"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute w-16 h-16 rounded-full bg-cyan-400/20 blur-xl"
            />
            <div className="animate-logo-3d relative drop-shadow-[0_10px_24px_rgba(14,165,233,0.45)]">
              <SmartStudentLogo className="w-12 h-12" />
            </div>
          </div>

          <div className="space-y-2.5">
            <h1 className="animate-title-3d text-3xl sm:text-4xl font-bold tracking-tight text-balance">
              <span className="animate-title-shimmer">Exam Seat Allotment</span>
            </h1>
            <div
              aria-hidden="true"
              className="mx-auto h-px w-52 sm:w-64 bg-gradient-to-r from-transparent via-cyan-300/90 to-transparent shadow-[0_0_16px_rgba(56,224,255,0.75)] animate-horizon-pulse"
            />
          </div>
        </div>

        {/* Auth Error Notice */}
        {authError && (
          <div className="max-w-2xl mx-auto bg-rose-50 border border-rose-200 rounded-xl p-4 flex items-start justify-between gap-3 text-xs sm:text-sm text-rose-800">
            <div className="flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span>{authError}</span>
            </div>
            <button
              type="button"
              onClick={clearAuthError}
              className="text-rose-600 hover:text-rose-800 font-semibold text-xs shrink-0 cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Dual Role Sign-In Panels */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">
          {/* Admin Panel */}
          <PortalCard3D accent="blue">
            <div>
              <div className="flex items-center justify-between mb-6">
                <div className="w-11 h-11 rounded-xl bg-blue-500/90 text-white flex items-center justify-center ring-1 ring-cyan-300/40 shadow-lg shadow-blue-950/60">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <span className="text-xs font-medium text-cyan-200/80">
                  Authorized Staff
                </span>
              </div>

              <h2 className="text-xl font-bold text-white tracking-tight">Admin Login</h2>
              <p className="text-sm text-slate-200/90 mt-2 leading-relaxed">
                Manage student rosters, import CSV or Excel lists, configure exam rooms, generate anti-malpractice seating plans, and publish seats.
              </p>
            </div>

            <button
              type="button"
              id="btn-login-admin"
              onClick={openAdminLoginPage}
              disabled={isSigningIn}
              className="mt-8 w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl text-sm font-semibold text-white bg-blue-600 hover:bg-blue-500 border border-cyan-300/30 disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap shadow-lg shadow-blue-950/50"
            >
              <Lock className="w-4 h-4" />
              <span>Continue as Admin</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </PortalCard3D>

          {/* Student Panel */}
          <PortalCard3D accent="emerald">
            <div>
              <div className="flex items-center justify-between mb-6">
                <div className="w-11 h-11 rounded-xl bg-emerald-500/90 text-white flex items-center justify-center ring-1 ring-teal-300/40 shadow-lg shadow-emerald-950/60">
                  <GraduationCap className="w-5 h-5" />
                </div>
                <span className="text-xs font-medium text-teal-200/80">
                  Candidate Access
                </span>
              </div>

              <h2 className="text-xl font-bold text-white tracking-tight">Student Login</h2>
              <p className="text-sm text-slate-200/90 mt-2 leading-relaxed">
                Enter your Student Name, Roll Number, Department, and Year of Studying to view your assigned exam hall, desk code, bench number, seat number, and printable hall ticket.
              </p>
            </div>

            <button
              type="button"
              id="btn-login-student"
              onClick={openStudentLoginPage}
              disabled={isSigningIn}
              className="mt-8 w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-500 border border-teal-300/30 disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap shadow-lg shadow-emerald-950/50"
            >
              <GraduationCap className="w-4 h-4" />
              <span>Continue as Student</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </PortalCard3D>
        </div>

        <p className="text-center text-xs text-slate-300/80">
          Role-based access control · Published hall, bench, and seat details
        </p>
      </div>
    </div>
  );
};
