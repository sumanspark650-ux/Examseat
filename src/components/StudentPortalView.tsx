import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Edit2,
  GraduationCap,
  Link2,
  Loader2,
  LogOut,
  Mail,
  MapPin,
  Printer,
  RefreshCw,
  Search,
  ShieldCheck,
  UserCheck,
  X,
} from 'lucide-react';
import { useFirebase } from '../contexts/FirebaseContext';
import {
  claimSeatByRollNo,
  fetchAllPublishedAllocations,
  fetchMyAllocations,
  fetchMyStudentRecords,
  linkAllocationEmail,
  PublishedSeatRecord,
  syncPublicAllotments,
  syncSeatClaimIndex,
} from '../services/firestoreService';
import { Student } from '../types';
import { SmartStudentLogo } from './SmartStudentLogo';
import { PublicSeatAllotmentBoard } from './PublicSeatAllotmentBoard';

interface StudentPortalViewProps {
  justPublishedCount?: number | null;
}

function formatPortalError(err: unknown, fallback: string): string {
  const raw = err instanceof Error ? err.message : typeof err === 'string' ? err : '';
  if (!raw) return fallback;
  if (raw.startsWith('{')) {
    try {
      const parsed = JSON.parse(raw) as { error?: string };
      if (parsed.error && /permission/i.test(parsed.error)) {
        return 'Permission denied while accessing seat records. Please make sure you are signed in with a verified Google account or contact your Exam Administrator.';
      }
      if (parsed.error) return parsed.error;
    } catch {
      // fall through to raw text
    }
  }
  return raw;
}

const HallTicketCard: React.FC<{ seat: PublishedSeatRecord }> = ({ seat }) => (
  <div className="bg-white rounded-xl border border-slate-200 overflow-hidden print:border-slate-300">
    {/* Ticket Header */}
    <div className="bg-slate-900 text-white px-6 py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
      <div>
        <p className="text-[11px] uppercase tracking-wider font-semibold text-emerald-300">
          Official Exam Seat Allotment
        </p>
        <h2 className="text-xl font-bold mt-0.5 tracking-tight">
          {seat.examTitle || 'University Examination'}
        </h2>
        {seat.academicSession && (
          <p className="text-xs text-slate-300 mt-0.5">{seat.academicSession}</p>
        )}
      </div>
      <button
        type="button"
        onClick={() => window.print()}
        className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-white/10 hover:bg-white/20 text-white rounded-lg transition-colors cursor-pointer self-start sm:self-auto whitespace-nowrap print:hidden"
      >
        <Printer className="w-4 h-4" />
        <span>Print Hall Ticket</span>
      </button>
    </div>

    {/* Seat Highlight Banner */}
    <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-slate-200 bg-emerald-50/50 border-b border-slate-200 tabular-nums">
      <div className="p-5 text-center">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
          Exam Hall / Room
        </div>
        <div className="text-xl font-bold text-slate-900 mt-1 flex items-center justify-center gap-1.5">
          <Building2 className="w-5 h-5 text-emerald-600 shrink-0" />
          <span>{seat.roomName}</span>
        </div>
        {(seat.building || seat.floor) && (
          <div className="text-xs text-slate-500 mt-1">
            {[seat.building, seat.floor].filter(Boolean).join(' · ')}
          </div>
        )}
      </div>
      <div className="p-5 text-center">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
          Seat Number
        </div>
        <div className="text-2xl font-bold font-mono text-emerald-700 mt-1">
          {seat.seatLabel}
        </div>
        <div className="text-xs text-slate-500 mt-1">
          Row {seat.row + 1}, Column {seat.col + 1}
        </div>
      </div>
      <div className="p-5 text-center">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
          Bench / Desk
        </div>
        <div className="text-xl font-bold font-mono text-slate-900 mt-1">
          Bench #{seat.benchNumber}
        </div>
        <div className="text-xs text-slate-500 mt-1">Desk Code: {seat.deskCode}</div>
      </div>
    </div>

    {/* Candidate & Schedule Details */}
    <div className="p-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 text-sm">
      <div>
        <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
          Candidate Name
        </div>
        <div className="font-bold text-slate-900 mt-0.5">{seat.studentName}</div>
        {seat.studentEmail && (
          <div className="text-xs text-slate-500 flex items-center gap-1 mt-0.5">
            <Mail className="w-3 h-3 text-slate-400 shrink-0" />
            <span className="truncate">{seat.studentEmail}</span>
          </div>
        )}
      </div>
      <div>
        <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
          Roll Number
        </div>
        <div className="font-bold font-mono text-slate-900 mt-0.5 tabular-nums">
          {seat.rollNo}
        </div>
      </div>
      <div>
        <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
          Department / Branch
        </div>
        <div className="font-semibold text-slate-800 mt-0.5">{seat.department}</div>
      </div>
      <div>
        <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
          Subject Code &amp; Paper
        </div>
        <div className="font-mono font-semibold text-slate-800 mt-0.5">
          {seat.subjectCode}
          {seat.subjectName && (
            <span className="font-sans font-normal text-slate-500 block text-xs">
              {seat.subjectName}
            </span>
          )}
        </div>
      </div>
      <div>
        <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1">
          <Calendar className="w-3.5 h-3.5" /> Exam Date
        </div>
        <div className="font-semibold text-slate-800 mt-0.5">
          {seat.examDate || 'To be announced'}
        </div>
      </div>
      <div>
        <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1">
          <Clock className="w-3.5 h-3.5" /> Session / Time
        </div>
        <div className="font-semibold text-slate-800 mt-0.5">
          {seat.examTime || 'To be announced'}
        </div>
      </div>
    </div>
  </div>
);

export const StudentPortalView: React.FC<StudentPortalViewProps> = ({
  justPublishedCount = null,
}) => {
  const { user, isAdmin, switchPortalMode, signOutUser, authError, clearAuthError } = useFirebase();
  const [studentRecords, setStudentRecords] = useState<Student[]>([]);
  const [allocations, setAllocations] = useState<PublishedSeatRecord[]>([]);
  const [selectedSeatId, setSelectedSeatId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [roomFilter, setRoomFilter] = useState('ALL');
  const [showUnlinkedOnly, setShowUnlinkedOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  // Student self-service seat linking state
  const [claimRollNo, setClaimRollNo] = useState('');
  const [isClaiming, setIsClaiming] = useState(false);
  const [claimError, setClaimError] = useState<string | null>(null);
  const hasPrefilledRollRef = useRef(false);

  // Admin inline email linking state
  const [editingEmailSeatId, setEditingEmailSeatId] = useState<string | null>(null);
  const [emailDraft, setEmailDraft] = useState('');
  const [isSavingEmail, setIsSavingEmail] = useState(false);
  const [emailEditError, setEmailEditError] = useState<string | null>(null);
  const [isSyncingClaims, setIsSyncingClaims] = useState(false);

  const loadData = useCallback(async () => {
    if (!user?.email) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      if (isAdmin) {
        let allPublished = await fetchAllPublishedAllocations();
        // Automatically backfill rollKey / seatClaims for plans published before self-linking was enabled
        if (allPublished.some((s) => !s.rollKey)) {
          try {
            const syncRes = await syncSeatClaimIndex(user.uid, allPublished);
            if (syncRes.updatedRollKeys.size > 0) {
              allPublished = allPublished.map((s) => {
                const key = syncRes.updatedRollKeys.get(s.id);
                return key ? { ...s, rollKey: key } : s;
              });
            }
          } catch (syncErr) {
            console.warn('Could not backfill seat claim index:', syncErr);
          }
        }
        // Backfill missing publicAllotments mirror records so Login page displays previously published plans
        try {
          await syncPublicAllotments(user.uid, allPublished);
        } catch (publicSyncErr) {
          console.warn('Could not sync public allotments board:', publicSyncErr);
        }
        setAllocations(allPublished);
        setStudentRecords([]);
        setSelectedSeatId((prev) => {
          if (prev && allPublished.some((s) => s.id === prev)) return prev;
          const ownSeat = allPublished.find(
            (s) => s.studentEmail?.toLowerCase() === user.email?.toLowerCase()
          );
          return ownSeat?.id || allPublished[0]?.id || null;
        });
      } else {
        const [records, seats] = await Promise.all([
          fetchMyStudentRecords(user.email),
          fetchMyAllocations(user.email),
        ]);
        setStudentRecords(records);
        setAllocations(seats);
        setSelectedSeatId(seats[0]?.id || null);
      }
    } catch (err) {
      setError(formatPortalError(err, 'Unable to load exam seat details.'));
    } finally {
      setLoading(false);
    }
  }, [user?.email, user?.uid, isAdmin]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const roomOptions = useMemo(() => {
    const unique = Array.from(new Set(allocations.map((a) => a.roomName))).sort();
    return unique;
  }, [allocations]);

  const filteredAllocations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allocations.filter((a) => {
      if (roomFilter !== 'ALL' && a.roomName !== roomFilter) return false;
      if (showUnlinkedOnly && Boolean(a.studentEmail)) return false;
      if (!q) return true;
      return (
        a.rollNo.toLowerCase().includes(q) ||
        a.studentName.toLowerCase().includes(q) ||
        a.department.toLowerCase().includes(q) ||
        a.roomName.toLowerCase().includes(q) ||
        a.seatLabel.toLowerCase().includes(q) ||
        (a.studentEmail && a.studentEmail.toLowerCase().includes(q))
      );
    });
  }, [allocations, roomFilter, showUnlinkedOnly, searchQuery]);

  const handleClaimSeat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    const trimmed = claimRollNo.trim();
    if (!trimmed) {
      setClaimError('Please enter your exam roll number.');
      return;
    }
    setIsClaiming(true);
    setClaimError(null);
    setStatusNotice(null);
    try {
      const linked = await claimSeatByRollNo(user, trimmed);
      setAllocations([linked]);
      setSelectedSeatId(linked.id);
      setClaimRollNo('');
      setStatusNotice(`Exam seat linked for ${linked.rollNo} (${linked.roomName}, Seat ${linked.seatLabel}).`);
    } catch (err) {
      setClaimError(
        formatPortalError(
          err,
          'Unable to link your exam seat. Please check your roll number and try again.'
        )
      );
    } finally {
      setIsClaiming(false);
    }
  };

  const handleSyncClaimIndex = async () => {
    if (!user || !isAdmin || allocations.length === 0) return;
    setIsSyncingClaims(true);
    setError(null);
    setStatusNotice(null);
    try {
      const res = await syncSeatClaimIndex(user.uid, allocations);
      if (res.updatedRollKeys.size > 0) {
        setAllocations((prev) =>
          prev.map((s) => {
            const key = res.updatedRollKeys.get(s.id);
            return key ? { ...s, rollKey: key } : s;
          })
        );
      }
      setStatusNotice(
        res.syncedCount > 0
          ? `Synced ${res.syncedCount} seat records so students can self-link using their roll number.`
          : 'All published seats are already synced and ready for student login linking.'
      );
    } catch (err) {
      setError(formatPortalError(err, 'Unable to sync student seat link index.'));
    } finally {
      setIsSyncingClaims(false);
    }
  };

  const startEditingEmail = (seat: PublishedSeatRecord, e: React.MouseEvent) => {
    e.stopPropagation();
    setEditingEmailSeatId(seat.id);
    setEmailDraft(seat.studentEmail || '');
    setEmailEditError(null);
    setStatusNotice(null);
  };

  const cancelEditingEmail = (e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setEditingEmailSeatId(null);
    setEmailDraft('');
    setEmailEditError(null);
  };

  const handleSaveSeatEmail = async (seat: PublishedSeatRecord, e: React.FormEvent | React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!user) return;
    setIsSavingEmail(true);
    setEmailEditError(null);
    setStatusNotice(null);
    try {
      const { email: savedEmail, rollKey: savedRollKey } = await linkAllocationEmail(
        user.uid,
        seat,
        emailDraft
      );
      setAllocations((prev) =>
        prev.map((item) =>
          item.id === seat.id
            ? {
                ...item,
                studentEmail: savedEmail,
                ...(savedRollKey ? { rollKey: savedRollKey } : {}),
              }
            : item
        )
      );
      setEditingEmailSeatId(null);
      setEmailDraft('');
      setStatusNotice(
        savedEmail
          ? `Linked ${savedEmail} to ${seat.rollNo}. The student can now sign in to view their hall ticket.`
          : `Unlinked email from ${seat.rollNo}. The student can re-link using their roll number.`
      );
    } catch (err) {
      setEmailEditError(formatPortalError(err, 'Unable to save email link.'));
    } finally {
      setIsSavingEmail(false);
    }
  };

  const selectedSeat = useMemo(() => {
    if (!isAdmin) return null;
    if (selectedSeatId) {
      const match = allocations.find((a) => a.id === selectedSeatId);
      if (match) return match;
    }
    return filteredAllocations[0] || allocations[0] || null;
  }, [isAdmin, selectedSeatId, allocations, filteredAllocations]);

  const linkedEmailCount = useMemo(
    () => allocations.filter((a) => Boolean(a.studentEmail)).length,
    [allocations]
  );

  const unlinkedEmailCount = allocations.length - linkedEmailCount;
  const missingIndexCount = useMemo(
    () => allocations.filter((a) => !a.rollKey).length,
    [allocations]
  );

  const primaryStudent = studentRecords[0];

  useEffect(() => {
    if (!isAdmin && primaryStudent?.rollNo && !hasPrefilledRollRef.current) {
      hasPrefilledRollRef.current = true;
      setClaimRollNo(primaryStudent.rollNo);
    }
  }, [isAdmin, primaryStudent?.rollNo]);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* Header */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30 print:hidden">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <SmartStudentLogo className="w-9 h-9 shrink-0" />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight whitespace-nowrap">
                  ExamSeat
                </h1>
                <span className="text-slate-300" aria-hidden="true">/</span>
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 whitespace-nowrap">
                  <GraduationCap className="w-3.5 h-3.5 shrink-0" />
                  Student Portal
                </span>
              </div>
              <p className="text-xs text-slate-500 truncate">{user?.email}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={loadData}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>

            {isAdmin && (
              <button
                type="button"
                id="btn-switch-to-admin"
                onClick={() => switchPortalMode('admin')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Admin Console</span>
              </button>
            )}

            <button
              type="button"
              id="btn-student-signout"
              onClick={signOutUser}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-rose-700 bg-rose-50 hover:bg-rose-100 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
        {isAdmin && justPublishedCount !== null && (
          <div className="bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-3 flex items-start sm:items-center justify-between gap-3 text-xs sm:text-sm text-emerald-900 print:hidden">
            <div className="flex items-start sm:items-center gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5 sm:mt-0" />
              <span>
                Published <strong className="tabular-nums">{justPublishedCount}</strong> seat allotments to the Student Portal.
                {unlinkedEmailCount > 0
                  ? ` ${unlinkedEmailCount} seats do not have a Google email linked yet—link them below, or students can self-link using their Roll Number when they sign in.`
                  : ' Students can now sign in with their linked Google email to view their hall ticket below.'}
              </span>
            </div>
          </div>
        )}

        {authError && (
          <div className="bg-amber-50 border border-amber-200 rounded-xl p-3.5 flex items-start justify-between gap-3 text-xs sm:text-sm text-amber-900 print:hidden">
            <div className="flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <span>{authError}</span>
            </div>
            <button
              type="button"
              onClick={clearAuthError}
              className="text-amber-600 hover:text-amber-800 text-xs font-semibold cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {statusNotice && (
          <div className="bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-3 flex items-start justify-between gap-3 text-xs sm:text-sm text-emerald-900 print:hidden">
            <div className="flex items-start sm:items-center gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5 sm:mt-0" />
              <span>{statusNotice}</span>
            </div>
            <button
              type="button"
              onClick={() => setStatusNotice(null)}
              className="text-emerald-700 hover:text-emerald-900 text-xs font-semibold cursor-pointer shrink-0"
            >
              Dismiss
            </button>
          </div>
        )}

        {error && (
          <div className="bg-rose-50 border border-rose-200 rounded-xl p-4 flex items-center gap-2.5 text-xs sm:text-sm text-rose-800 print:hidden">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {loading ? (
          <div className="bg-white rounded-xl border border-slate-200 p-12 text-center">
            <RefreshCw className="w-6 h-6 text-emerald-600 animate-spin mx-auto mb-3" />
            <p className="text-sm font-medium text-slate-600">Loading published seat allotments...</p>
          </div>
        ) : isAdmin ? (
          allocations.length > 0 ? (
            <div className="space-y-6">
              {/* Selected Hall Ticket Preview + Quick Email Link */}
              {selectedSeat && (
                <div className="space-y-2.5">
                  <div className="bg-white rounded-xl border border-slate-200 px-4 py-2.5 space-y-1.5 text-xs print:hidden">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <Link2 className={`w-4 h-4 shrink-0 ${selectedSeat.studentEmail ? 'text-emerald-600' : 'text-amber-600'}`} />
                        {selectedSeat.studentEmail ? (
                          <span className="text-slate-700 truncate">
                            Linked to <strong className="text-slate-900">{selectedSeat.studentEmail}</strong> ({selectedSeat.rollNo})
                          </span>
                        ) : (
                          <span className="text-amber-800">
                            <strong>{selectedSeat.rollNo}</strong> is not linked to a student email yet. Link an email or let the student claim it with their roll number.
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {missingIndexCount > 0 && (
                          <button
                            type="button"
                            onClick={handleSyncClaimIndex}
                            disabled={isSyncingClaims}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-md cursor-pointer disabled:opacity-60"
                          >
                            <RefreshCw className={`w-3 h-3 ${isSyncingClaims ? 'animate-spin' : ''}`} />
                            <span>Sync Self-Link Index ({missingIndexCount})</span>
                          </button>
                        )}
                        {editingEmailSeatId === selectedSeat.id ? (
                          <form
                            onSubmit={(e) => handleSaveSeatEmail(selectedSeat, e)}
                            className="flex items-center gap-1.5"
                          >
                            <input
                              type="email"
                              value={emailDraft}
                              onChange={(e) => setEmailDraft(e.target.value)}
                              placeholder="student@gmail.com"
                              className="w-48 px-2 py-1 text-xs bg-white border border-emerald-400 rounded-md focus:outline-none focus:ring-2 focus:ring-emerald-500"
                            />
                            <button
                              type="submit"
                              disabled={isSavingEmail}
                              className="px-2.5 py-1 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-md disabled:opacity-60 cursor-pointer"
                            >
                              {isSavingEmail ? 'Saving...' : 'Save'}
                            </button>
                            <button
                              type="button"
                              onClick={cancelEditingEmail}
                              className="px-2 py-1 text-xs font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-md cursor-pointer"
                            >
                              Cancel
                            </button>
                          </form>
                        ) : (
                          <button
                            type="button"
                            onClick={(e) => startEditingEmail(selectedSeat, e)}
                            className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded-md border cursor-pointer transition-colors ${
                              selectedSeat.studentEmail
                                ? 'text-slate-700 bg-white border-slate-200 hover:bg-slate-50'
                                : 'text-amber-800 bg-amber-50 border-amber-200 hover:bg-amber-100'
                            }`}
                          >
                            {selectedSeat.studentEmail ? (
                              <>
                                <Edit2 className="w-3 h-3" />
                                <span>Change Email</span>
                              </>
                            ) : (
                              <>
                                <Link2 className="w-3 h-3" />
                                <span>Link Email</span>
                              </>
                            )}
                          </button>
                        )}
                      </div>
                    </div>
                    {editingEmailSeatId === selectedSeat.id && emailEditError && (
                      <p className="text-[11px] text-rose-600">{emailEditError}</p>
                    )}
                  </div>
                  <HallTicketCard seat={selectedSeat} />
                </div>
              )}

              {/* Published Allotments Directory (Admin Preview) */}
              <div className="bg-white rounded-xl border border-slate-200 overflow-hidden print:hidden">
                <div className="p-4 border-b border-slate-100 bg-slate-50/70 flex flex-col md:flex-row md:items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">
                      Published Seat Allotments (Student Login Preview)
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                      {allocations.length} published seats · {linkedEmailCount} linked to student login emails
                    </p>
                  </div>

                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                      <input
                        type="text"
                        id="input-portal-search"
                        placeholder="Search roll no, name, room, email..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="w-full sm:w-64 pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      />
                    </div>
                    <select
                      value={roomFilter}
                      onChange={(e) => setRoomFilter(e.target.value)}
                      className="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    >
                      <option value="ALL">All Rooms ({roomOptions.length})</option>
                      {roomOptions.map((room) => (
                        <option key={room} value={room}>
                          {room}
                        </option>
                      ))}
                    </select>
                    {unlinkedEmailCount > 0 && (
                      <button
                        type="button"
                        onClick={() => setShowUnlinkedOnly((v) => !v)}
                        className={`px-2.5 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer whitespace-nowrap tabular-nums ${
                          showUnlinkedOnly
                            ? 'bg-amber-600 text-white border-amber-600'
                            : 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100'
                        }`}
                      >
                        Unlinked ({unlinkedEmailCount})
                      </button>
                    )}
                  </div>
                </div>

                {filteredAllocations.length === 0 ? (
                  <div className="p-8 text-center text-xs text-slate-500">
                    No published seat allotments match your search.
                  </div>
                ) : (
                  <div className="overflow-x-auto max-h-[420px] overflow-y-auto">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead className="bg-slate-50 sticky top-0 z-10 text-slate-600 text-[11px] font-semibold uppercase tracking-wider border-b border-slate-200">
                        <tr>
                          <th className="py-2.5 px-3">Roll No</th>
                          <th className="py-2.5 px-3">Student</th>
                          <th className="py-2.5 px-3">Department</th>
                          <th className="py-2.5 px-3">Room</th>
                          <th className="py-2.5 px-3">Seat No.</th>
                          <th className="py-2.5 px-3">Login Email</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {filteredAllocations.map((seat) => {
                          const isSelected = selectedSeat?.id === seat.id;
                          return (
                            <tr
                              key={seat.id}
                              onClick={() => setSelectedSeatId(seat.id)}
                              className={`cursor-pointer transition-colors ${
                                isSelected
                                  ? 'bg-emerald-50 text-emerald-950'
                                  : 'hover:bg-slate-50 text-slate-800'
                              }`}
                            >
                              <td className="py-2.5 px-3 font-mono font-semibold tabular-nums whitespace-nowrap">
                                {seat.rollNo}
                              </td>
                              <td className="py-2.5 px-3 font-medium whitespace-nowrap">
                                {seat.studentName}
                              </td>
                              <td className="py-2.5 px-3 text-slate-600 whitespace-nowrap">
                                {seat.department}
                              </td>
                              <td className="py-2.5 px-3 font-medium whitespace-nowrap">
                                {seat.roomName}
                              </td>
                              <td className="py-2.5 px-3 font-mono font-bold text-emerald-700 tabular-nums whitespace-nowrap">
                                {seat.seatLabel}
                              </td>
                              <td className="py-2.5 px-3 whitespace-nowrap">
                                {editingEmailSeatId === seat.id ? (
                                  <div
                                    onClick={(e) => e.stopPropagation()}
                                    className="space-y-1 min-w-[240px]"
                                  >
                                    <form
                                      onSubmit={(e) => handleSaveSeatEmail(seat, e)}
                                      className="flex items-center gap-1.5"
                                    >
                                      <input
                                        type="email"
                                        autoFocus
                                        value={emailDraft}
                                        onChange={(e) => setEmailDraft(e.target.value)}
                                        placeholder="student@gmail.com"
                                        className="flex-1 min-w-0 px-2 py-1 text-xs bg-white border border-emerald-400 rounded-md focus:outline-none focus:ring-2 focus:ring-emerald-500"
                                      />
                                      <button
                                        type="submit"
                                        disabled={isSavingEmail}
                                        className="p-1.5 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white disabled:opacity-60 cursor-pointer"
                                        title="Save linked email"
                                        aria-label="Save linked email"
                                      >
                                        {isSavingEmail ? (
                                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                        ) : (
                                          <Check className="w-3.5 h-3.5" />
                                        )}
                                      </button>
                                      <button
                                        type="button"
                                        onClick={cancelEditingEmail}
                                        disabled={isSavingEmail}
                                        className="p-1.5 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-600 cursor-pointer"
                                        title="Cancel"
                                        aria-label="Cancel email edit"
                                      >
                                        <X className="w-3.5 h-3.5" />
                                      </button>
                                    </form>
                                    {emailEditError && (
                                      <p className="text-[11px] text-rose-600">{emailEditError}</p>
                                    )}
                                  </div>
                                ) : seat.studentEmail ? (
                                  <div className="flex items-center gap-1.5">
                                    <span className="text-slate-700">{seat.studentEmail}</span>
                                    <button
                                      type="button"
                                      onClick={(e) => startEditingEmail(seat, e)}
                                      className="p-1 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded cursor-pointer"
                                      title="Edit linked email"
                                      aria-label={`Edit linked email for ${seat.rollNo}`}
                                    >
                                      <Edit2 className="w-3 h-3" />
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={(e) => startEditingEmail(seat, e)}
                                    className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-md cursor-pointer transition-colors"
                                  >
                                    <Link2 className="w-3 h-3" />
                                    <span>Link Email</span>
                                  </button>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="bg-white rounded-xl border border-slate-200 p-10 text-center space-y-4">
              <div className="w-12 h-12 rounded-xl bg-slate-100 text-slate-500 flex items-center justify-center mx-auto">
                <MapPin className="w-6 h-6" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-slate-900">No Seating Plan Published Yet</h2>
                <p className="text-sm text-slate-500 max-w-md mx-auto mt-1">
                  Return to the Admin Console, generate a seating plan, and click Publish Plan so students can view their hall tickets here.
                </p>
              </div>
              <button
                type="button"
                onClick={() => switchPortalMode('admin')}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg cursor-pointer"
              >
                <ShieldCheck className="w-4 h-4" />
                <span>Go to Admin Console</span>
              </button>
            </div>
          )
        ) : allocations.length > 0 ? (
          <div className="space-y-6">
            {allocations.map((seat) => (
              <HallTicketCard key={seat.id} seat={seat} />
            ))}
            <div className="print:hidden">
              <PublicSeatAllotmentBoard
                title="All Published Exam Seat Allotments"
                subtitle="View all published exam halls and sequential seat numbers."
                highlightRollNo={allocations[0]?.rollNo}
              />
            </div>
          </div>
        ) : primaryStudent ? (
          <div className="space-y-6">
            <div className="bg-white rounded-xl border border-slate-200 p-8 sm:p-10 text-center space-y-5 max-w-xl mx-auto">
              <div className="w-12 h-12 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto">
                <UserCheck className="w-6 h-6" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  Welcome, {primaryStudent.name} ({primaryStudent.rollNo})
                </h2>
                <p className="text-sm text-slate-500 max-w-md mx-auto mt-1">
                  Your student profile is registered under <strong>{primaryStudent.department}</strong> ({primaryStudent.subjectCode}), but no exam seat is linked to <strong>{user?.email}</strong> yet.
                </p>
              </div>
              <form onSubmit={handleClaimSeat} className="pt-4 border-t border-slate-100 space-y-3 text-left">
                <label htmlFor="input-claim-roll-no" className="block text-xs font-semibold text-slate-700">
                  Link your published exam seat using your roll number:
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    id="input-claim-roll-no"
                    type="text"
                    value={claimRollNo}
                    onChange={(e) => {
                      setClaimRollNo(e.target.value);
                      if (claimError) setClaimError(null);
                    }}
                    placeholder="Enter roll number (e.g. 2026-CS-001)"
                    className="flex-1 px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500 font-mono"
                  />
                  <button
                    type="submit"
                    id="btn-claim-seat"
                    disabled={isClaiming}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 rounded-lg cursor-pointer whitespace-nowrap"
                  >
                    {isClaiming ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Linking...</span>
                      </>
                    ) : (
                      <>
                        <Link2 className="w-4 h-4" />
                        <span>Link Exam Seat</span>
                      </>
                    )}
                  </button>
                </div>
                {claimError && (
                  <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{claimError}</span>
                  </div>
                )}
              </form>
            </div>

            <PublicSeatAllotmentBoard
              title="Published Exam Seat Allotment"
              subtitle="Find your roll number below or click Use Roll No to fill it into the linking form above."
              actionLabel="Use Roll No"
              highlightRollNo={primaryStudent.rollNo}
              onSelectRollNo={(rollNo) => {
                setClaimRollNo(rollNo);
                setClaimError(null);
                document
                  .getElementById('input-claim-roll-no')
                  ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
              }}
            />
          </div>
        ) : (
          <div className="space-y-6">
            <div className="bg-white rounded-xl border border-slate-200 p-8 sm:p-10 text-center space-y-5 max-w-xl mx-auto">
              <div className="w-12 h-12 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto">
                <Link2 className="w-6 h-6" />
              </div>
              <div>
                <h2 className="text-xl font-bold text-slate-900">Link Your Exam Seat</h2>
                <p className="text-sm text-slate-500 max-w-md mx-auto mt-1.5">
                  Enter your exam roll number below to link your published hall ticket to{' '}
                  <strong className="text-slate-700">{user?.email}</strong>.
                </p>
              </div>

              <form onSubmit={handleClaimSeat} className="space-y-3 text-left pt-2">
                <div>
                  <label htmlFor="input-claim-roll-no" className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Roll Number / Registration ID
                  </label>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      id="input-claim-roll-no"
                      type="text"
                      required
                      value={claimRollNo}
                      onChange={(e) => {
                        setClaimRollNo(e.target.value);
                        if (claimError) setClaimError(null);
                      }}
                      placeholder="e.g. 2026-CS-001"
                      className="flex-1 px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500 font-mono"
                    />
                    <button
                      type="submit"
                      id="btn-claim-seat"
                      disabled={isClaiming}
                      className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 rounded-lg cursor-pointer whitespace-nowrap transition-colors"
                    >
                      {isClaiming ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>Linking...</span>
                        </>
                      ) : (
                        <>
                          <Link2 className="w-4 h-4" />
                          <span>Link Exam Seat</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {claimError && (
                  <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs sm:text-sm text-rose-700 flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{claimError}</span>
                  </div>
                )}
              </form>

              <p className="text-xs text-slate-400 max-w-md mx-auto pt-2 border-t border-slate-100">
                Each roll number can be linked once to a student&apos;s Google email. If your seat is already linked to another email, contact your Exam Administrator.
              </p>
            </div>

            <PublicSeatAllotmentBoard
              title="Published Exam Seat Allotment"
              subtitle="Browse the seat allotment below or click Use Roll No to link your seat to your Google account."
              actionLabel="Use Roll No"
              onSelectRollNo={(rollNo) => {
                setClaimRollNo(rollNo);
                setClaimError(null);
                document
                  .getElementById('input-claim-roll-no')
                  ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
              }}
            />
          </div>
        )}
      </main>
    </div>
  );
};
