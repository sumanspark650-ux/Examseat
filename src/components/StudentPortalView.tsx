import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  GraduationCap,
  LogOut,
  Mail,
  MapPin,
  Printer,
  RefreshCw,
  Search,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { useFirebase } from '../contexts/FirebaseContext';
import {
  fetchAllPublishedAllocations,
  fetchMyAllocations,
  fetchMyStudentRecords,
  PublishedSeatRecord,
} from '../services/firestoreService';
import { Student } from '../types';
import { SmartStudentLogo } from './SmartStudentLogo';

interface StudentPortalViewProps {
  justPublishedCount?: number | null;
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
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    if (!user?.email) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      if (isAdmin) {
        const allPublished = await fetchAllPublishedAllocations();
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
      setError(err instanceof Error ? err.message : 'Unable to load exam seat details.');
    } finally {
      setLoading(false);
    }
  }, [user?.email, isAdmin]);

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
  }, [allocations, roomFilter, searchQuery]);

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

  const primaryStudent = studentRecords[0];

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
                Published <strong className="tabular-nums">{justPublishedCount}</strong> seat allotments to the Student Portal. Students can now sign in with their Google email to view their hall ticket below.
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
              {/* Selected Hall Ticket Preview */}
              {selectedSeat && <HallTicketCard seat={selectedSeat} />}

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
                                {seat.studentEmail ? (
                                  <span className="text-slate-600">{seat.studentEmail}</span>
                                ) : (
                                  <span className="text-amber-700/80">Not linked</span>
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
          <div className="space-y-5">
            {allocations.map((seat) => (
              <HallTicketCard key={seat.id} seat={seat} />
            ))}
          </div>
        ) : primaryStudent ? (
          <div className="bg-white rounded-xl border border-slate-200 p-8 text-center space-y-4">
            <div className="w-12 h-12 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto">
              <UserCheck className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                Welcome, {primaryStudent.name} ({primaryStudent.rollNo})
              </h2>
              <p className="text-sm text-slate-500 max-w-md mx-auto mt-1">
                Your student profile is registered under <strong>{primaryStudent.department}</strong> ({primaryStudent.subjectCode}), but your exam seat has not been published yet.
              </p>
            </div>
            <p className="text-xs text-slate-400">
              Please check back after the Exam Controller publishes the seating plan.
            </p>
          </div>
        ) : (
          <div className="bg-white rounded-xl border border-slate-200 p-10 text-center space-y-4">
            <div className="w-12 h-12 rounded-xl bg-slate-100 text-slate-500 flex items-center justify-center mx-auto">
              <MapPin className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900">No Exam Seat Linked Yet</h2>
              <p className="text-sm text-slate-500 max-w-md mx-auto mt-1">
                We couldn&apos;t find a student record or published seat allotment matching{' '}
                <strong className="text-slate-700">{user?.email}</strong>.
              </p>
            </div>
            <p className="text-xs text-slate-400 max-w-md mx-auto">
              Ask your Exam Administrator to add your Google email address to your student record in the Admin Console and publish the seating plan.
            </p>
          </div>
        )}
      </main>
    </div>
  );
};
