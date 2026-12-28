import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  GraduationCap,
  LogOut,
  MapPin,
  Printer,
  RefreshCw,
  Search,
  ShieldCheck,
} from 'lucide-react';
import { useFirebase } from '../contexts/FirebaseContext';
import {
  fetchAllPublishedAllocations,
  fetchPublicAllotments,
  PublicSeatRecord,
  syncPublicAllotments,
} from '../services/firestoreService';
import { SmartStudentLogo } from './SmartStudentLogo';
import { AnimatedBackground } from './AnimatedBackground';
import { formatStudyYear, parseStudyYear } from '../utils/validation';

interface StudentPortalViewProps {
  justPublishedCount?: number | null;
  initialSelectedSeatId?: string | null;
  restrictedDepartment?: string | null;
  restrictedYear?: number | null;
  onGuestSignOut?: () => void;
}

function formatPortalError(err: unknown, fallback: string): string {
  const raw = err instanceof Error ? err.message : typeof err === 'string' ? err : '';
  if (!raw) return fallback;
  if (raw.startsWith('{')) {
    try {
      const parsed = JSON.parse(raw) as { error?: string };
      if (parsed.error && /permission/i.test(parsed.error)) {
        return 'Permission denied while loading seat allotments. Please try again in a moment.';
      }
      if (parsed.error) return parsed.error;
    } catch {
      // fall through to raw text
    }
  }
  return raw;
}

const HallTicketCard: React.FC<{ seat: PublicSeatRecord }> = ({ seat }) => (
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
        <div className="font-semibold text-slate-800 mt-0.5">
          {seat.department}
          {seat.year !== undefined && (
            <span className="font-normal text-slate-500 block text-xs">
              {formatStudyYear(seat.year)}
            </span>
          )}
        </div>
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
  initialSelectedSeatId = null,
  restrictedDepartment = null,
  restrictedYear = null,
  onGuestSignOut,
}) => {
  const { user, isAdmin, switchPortalMode, signOutUser, authError, clearAuthError } = useFirebase();
  const [allocations, setAllocations] = useState<PublicSeatRecord[]>([]);
  const [selectedSeatId, setSelectedSeatId] = useState<string | null>(initialSelectedSeatId);
  const [searchQuery, setSearchQuery] = useState('');
  const [roomFilter, setRoomFilter] = useState('ALL');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      if (isAdmin && user) {
        const allPublished = await fetchAllPublishedAllocations();
        // Ensure previously published plans are also mirrored into publicAllotments for students
        try {
          await syncPublicAllotments(user.uid, allPublished);
        } catch (syncErr) {
          console.warn('Could not sync public allotments board:', syncErr);
        }
        setAllocations(allPublished);
        setSelectedSeatId((prev) =>
          prev && allPublished.some((s) => s.id === prev) ? prev : allPublished[0]?.id || null
        );
      } else {
        const publicSeats = await fetchPublicAllotments();
        const deptFilterNorm = restrictedDepartment
          ? restrictedDepartment.trim().replace(/\s+/g, ' ').toLowerCase()
          : '';
        const yearFilterNum =
          restrictedYear !== null && restrictedYear !== undefined
            ? parseStudyYear(restrictedYear)
            : undefined;
        const scopedSeats = publicSeats.filter((s) => {
          if (
            deptFilterNorm &&
            s.department.trim().replace(/\s+/g, ' ').toLowerCase() !== deptFilterNorm
          ) {
            return false;
          }
          if (yearFilterNum !== undefined && parseStudyYear(s.year) !== yearFilterNum) {
            return false;
          }
          return true;
        });
        setAllocations(scopedSeats);
        setSelectedSeatId((prev) =>
          prev && scopedSeats.some((s) => s.id === prev)
            ? prev
            : initialSelectedSeatId && scopedSeats.some((s) => s.id === initialSelectedSeatId)
            ? initialSelectedSeatId
            : scopedSeats[0]?.id || null
        );
      }
    } catch (err) {
      setError(formatPortalError(err, 'Unable to load exam seat allotments.'));
    } finally {
      setLoading(false);
    }
  }, [isAdmin, user, initialSelectedSeatId, restrictedDepartment, restrictedYear]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const roomOptions = useMemo(
    () => Array.from(new Set(allocations.map((a) => a.roomName))).sort(),
    [allocations]
  );

  const filteredAllocations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allocations.filter((a) => {
      if (roomFilter !== 'ALL' && a.roomName !== roomFilter) return false;
      if (!q) return true;
      return (
        a.rollNo.toLowerCase().includes(q) ||
        a.studentName.toLowerCase().includes(q) ||
        a.department.toLowerCase().includes(q) ||
        formatStudyYear(a.year).toLowerCase().includes(q) ||
        a.subjectCode.toLowerCase().includes(q) ||
        a.roomName.toLowerCase().includes(q) ||
        a.seatLabel.toLowerCase().includes(q)
      );
    });
  }, [allocations, roomFilter, searchQuery]);

  const selectedSeat = useMemo(() => {
    if (selectedSeatId) {
      const match = allocations.find((a) => a.id === selectedSeatId);
      if (match) return match;
    }
    return filteredAllocations[0] || allocations[0] || null;
  }, [selectedSeatId, allocations, filteredAllocations]);

  return (
    <div className="relative isolate min-h-screen text-slate-900 flex flex-col">
      <AnimatedBackground variant="workspace" />
      {/* Header */}
      <header className="bg-white/90 backdrop-blur-md border-b border-slate-200 sticky top-0 z-30 print:hidden">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <SmartStudentLogo className="w-9 h-9 shrink-0" />
            <div className="flex items-center gap-2 min-w-0">
              <h1 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight whitespace-nowrap">
                ExamSeat
              </h1>
              <span className="text-slate-300" aria-hidden="true">/</span>
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 whitespace-nowrap">
                <GraduationCap className="w-3.5 h-3.5 shrink-0" />
                Student Portal
              </span>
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

            <button
              type="button"
              id="btn-student-signout"
              onClick={() => {
                if (onGuestSignOut && !user) {
                  onGuestSignOut();
                } else {
                  void signOutUser();
                }
              }}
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
          <div className="bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-3 flex items-start sm:items-center gap-2.5 text-xs sm:text-sm text-emerald-900 print:hidden">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5 sm:mt-0" />
            <span>
              Published <strong className="tabular-nums">{justPublishedCount}</strong> seat allotments to the Student Portal. Students can now sign in to view their hall ticket and seat number.
            </span>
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
        ) : allocations.length > 0 ? (
          <div className="space-y-6">
            {/* Selected Hall Ticket */}
            {selectedSeat && <HallTicketCard seat={selectedSeat} />}

            {/* Published Seat Allotments Directory */}
            <div className="bg-white rounded-xl border border-slate-200 overflow-hidden print:hidden">
              <div className="p-4 border-b border-slate-100 bg-slate-50/70 flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Exam Seat Allotment
                    {!isAdmin &&
                      (restrictedDepartment || restrictedYear !== null) &&
                      ` · ${[
                        restrictedDepartment || '',
                        restrictedYear !== null ? formatStudyYear(restrictedYear) : '',
                      ]
                        .filter(Boolean)
                        .join(' · ')}`}
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                    {allocations.length} published {allocations.length === 1 ? 'seat' : 'seats'} · {roomOptions.length}{' '}
                    {roomOptions.length === 1 ? 'hall' : 'halls'}
                    {!isAdmin && (restrictedDepartment || restrictedYear !== null)
                      ? ` · Showing ${[
                          restrictedDepartment || '',
                          restrictedYear !== null ? formatStudyYear(restrictedYear) : '',
                        ]
                          .filter(Boolean)
                          .join(' · ')} only`
                      : ''}{' '}
                    · Click a row to view &amp; print hall ticket
                  </p>
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      type="text"
                      id="input-portal-search"
                      placeholder="Search roll no, name, hall, seat..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="w-full sm:w-64 pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>
                  <select
                    aria-label="Filter by exam hall"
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
                </div>
              </div>

              {filteredAllocations.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500">
                  No published seat allotments match your search.
                </div>
              ) : (
                <div className="overflow-x-auto max-h-[460px] overflow-y-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead className="bg-slate-50 sticky top-0 z-10 text-slate-600 text-[11px] font-semibold uppercase tracking-wider border-b border-slate-200">
                      <tr>
                        <th className="py-2.5 px-4">Roll No</th>
                        <th className="py-2.5 px-3">Student</th>
                        <th className="py-2.5 px-3">Department</th>
                        <th className="py-2.5 px-3">Year</th>
                        <th className="py-2.5 px-3">Subject</th>
                        <th className="py-2.5 px-3">Exam Hall</th>
                        <th className="py-2.5 px-3">Bench</th>
                        <th className="py-2.5 px-4 text-right">Seat No.</th>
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
                            <td className="py-2.5 px-4 font-mono font-semibold tabular-nums whitespace-nowrap">
                              {seat.rollNo}
                            </td>
                            <td className="py-2.5 px-3 font-medium whitespace-nowrap">
                              {seat.studentName}
                            </td>
                            <td className="py-2.5 px-3 text-slate-600 whitespace-nowrap">
                              {seat.department}
                            </td>
                            <td className="py-2.5 px-3 text-slate-600 whitespace-nowrap">
                              {seat.year !== undefined ? formatStudyYear(seat.year) : '—'}
                            </td>
                            <td className="py-2.5 px-3 font-mono text-slate-600 whitespace-nowrap">
                              {seat.subjectCode}
                            </td>
                            <td className="py-2.5 px-3 font-medium whitespace-nowrap">
                              {seat.roomName}
                            </td>
                            <td className="py-2.5 px-3 font-mono text-slate-600 tabular-nums whitespace-nowrap">
                              #{seat.benchNumber} ({seat.deskCode})
                            </td>
                            <td className="py-2.5 px-4 text-right font-mono font-bold text-emerald-700 tabular-nums whitespace-nowrap">
                              {seat.seatLabel}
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
                {isAdmin
                  ? 'Return to the Admin Console, generate a seating plan, and click Publish Plan so students can view their hall tickets here.'
                  : 'Once your Exam Administrator publishes the seating plan, exam halls and seat numbers will appear here.'}
              </p>
            </div>
            {isAdmin && (
              <button
                type="button"
                onClick={() => switchPortalMode('admin')}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg cursor-pointer"
              >
                <ShieldCheck className="w-4 h-4" />
                <span>Go to Admin Console</span>
              </button>
            )}
          </div>
        )}
      </main>
    </div>
  );
};
