import React from 'react';
import { ShieldCheck, GraduationCap, AlertCircle, ArrowRight, Loader2, Lock } from 'lucide-react';
import { SmartStudentLogo } from './SmartStudentLogo';
import { useFirebase } from '../contexts/FirebaseContext';

export const LoginPortal: React.FC = () => {
  const { signInAsAdmin, signInAsStudent, isSigningIn, authError, clearAuthError } = useFirebase();

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center items-center px-4 py-12">
      <div className="max-w-4xl w-full space-y-10">
        {/* Brand Intro */}
        <div className="text-center space-y-3">
          <div className="flex justify-center">
            <SmartStudentLogo className="w-12 h-12" />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-3xl sm:text-4xl font-bold text-slate-900 tracking-tight text-balance">
              ExamSeat
            </h1>
            <p className="text-sm sm:text-base text-slate-500 max-w-lg mx-auto">
              Sign in to manage examination seating rosters or view your assigned hall and bench number.
            </p>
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
          <div className="bg-white rounded-2xl border border-slate-200 p-8 flex flex-col justify-between transition-colors hover:border-slate-300">
            <div>
              <div className="flex items-center justify-between mb-6">
                <div className="w-11 h-11 rounded-xl bg-blue-600 text-white flex items-center justify-center">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <span className="text-xs font-medium text-slate-400">
                  Authorized Staff
                </span>
              </div>

              <h2 className="text-xl font-bold text-slate-900">Admin Login</h2>
              <p className="text-sm text-slate-500 mt-2 leading-relaxed">
                Manage student rosters, import CSV or Excel lists, configure exam rooms, generate anti-malpractice seating plans, and publish seats.
              </p>

              <div className="mt-6 pt-5 border-t border-slate-100 space-y-2.5 text-xs text-slate-600">
                <p>Full student database CRUD and bulk spreadsheet import</p>
                <p>Room dimensions, desk layouts, and invigilator assignments</p>
                <p>Publish finalized seating charts directly to Student Portal</p>
              </div>
            </div>

            <button
              type="button"
              id="btn-login-admin"
              onClick={signInAsAdmin}
              disabled={isSigningIn}
              className="mt-8 w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-60 disabled:cursor-wait transition-colors cursor-pointer whitespace-nowrap"
            >
              {isSigningIn ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Signing in...</span>
                </>
              ) : (
                <>
                  <Lock className="w-4 h-4" />
                  <span>Continue as Admin</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </div>

          {/* Student Panel */}
          <div className="bg-white rounded-2xl border border-slate-200 p-8 flex flex-col justify-between transition-colors hover:border-slate-300">
            <div>
              <div className="flex items-center justify-between mb-6">
                <div className="w-11 h-11 rounded-xl bg-emerald-600 text-white flex items-center justify-center">
                  <GraduationCap className="w-5 h-5" />
                </div>
                <span className="text-xs font-medium text-slate-400">
                  Candidate Access
                </span>
              </div>

              <h2 className="text-xl font-bold text-slate-900">Student Login</h2>
              <p className="text-sm text-slate-500 mt-2 leading-relaxed">
                Sign in with your registered Google email to view only your assigned exam hall, desk code, bench number, and printable seating pass.
              </p>

              <div className="mt-6 pt-5 border-t border-slate-100 space-y-2.5 text-xs text-slate-600">
                <p>Private access restricted strictly to your own seat record</p>
                <p>Clear hall, building, floor, row, column, and seat coordinates</p>
                <p>One-click printable exam hall ticket and schedule details</p>
              </div>
            </div>

            <button
              type="button"
              id="btn-login-student"
              onClick={signInAsStudent}
              disabled={isSigningIn}
              className="mt-8 w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 disabled:cursor-wait transition-colors cursor-pointer whitespace-nowrap"
            >
              {isSigningIn ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Signing in...</span>
                </>
              ) : (
                <>
                  <GraduationCap className="w-4 h-4" />
                  <span>Continue as Student</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </div>
        </div>

        <p className="text-center text-xs text-slate-400">
          Google Sign-In · Role-based access control · Student records stay private to each candidate
        </p>
      </div>
    </div>
  );
};
