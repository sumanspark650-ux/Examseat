import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Building2,
  Calendar,
  Clock,
  Link2,
  MapPin,
  Printer,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import { fetchPublicAllotments, PublicSeatRecord } from '../services/firestoreService';

interface PublicSeatAllotmentBoardProps {
  title?: string;
  subtitle?: string;
  onSelectRollNo?: (rollNo: string) => void;
  actionLabel?: string;
  highlightRollNo?: string;
}

function getFriendlyLoadError(err: unknown): string {
  const raw = err instanceof Error ? err.message : '';
  if (raw.startsWith('{')) {
    try {
      const parsed = JSON.parse(raw) as { error?: string };
      if (parsed.error && /permission/i.test(parsed.error)) {
        return 'Published seat allotments are temporarily unavailable. Please try again in a moment.';
      }
      if (parsed.error) return parsed.error;
    } catch {
      // fall through
    }
  }
  return raw || 'Unable to load published seat allotments.';
}

export const PublicSeatAllotmentBoard: React.FC<PublicSeatAllotmentBoardProps> = ({
  title = 'Published Exam Seat Allotment',
  subtitle = 'Search your roll number, name, room, or seat number to find your assigned exam hall.',
  onSelectRollNo,
  actionLabel = 'Link Seat',
  highlightRollNo,
}) => {
  const [seats, setSeats] = useState<PublicSeatRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [roomFilter, setRoomFilter] = useState('ALL');
  const [selectedSeatId, setSelectedSeatId] = useState<string | null>(null);

  const loadPublicSeats = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const records = await fetchPublicAllotments();
      setSeats(records);
    } catch (err) {
      setError(getFriendlyLoadError(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadPublicSeats();
  }, [loadPublicSeats]);

  const roomOptions = useMemo(
    () => Array.from(new Set(seats.map((s) => s.roomName))).sort(),
    [seats]
  );

  const filteredSeats = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return seats.filter((s) => {
      if (roomFilter !== 'ALL' && s.roomName !== roomFilter) return false;
      if (!q) return true;
      return (
        s.rollNo.toLowerCase().includes(q) ||
        s.studentName.toLowerCase().includes(q) ||
        s.department.toLowerCase().includes(q) ||
        s.subjectCode.toLowerCase().includes(q) ||
        s.roomName.toLowerCase().includes(q) ||
        s.seatLabel.toLowerCase().includes(q)
      );
    });
  }, [seats, roomFilter, searchQuery]);

  const selectedSeat = useMemo(
    () => seats.find((s) => s.id === selectedSeatId) || null,
    [seats, selectedSeatId]
  );

  const examMeta = seats[0];

  return (
    <section
      aria-label={title}
      className="bg-white rounded-2xl border border-slate-200 overflow-hidden print:border-slate-300"
    >
      {/* Header */}
      <div className="p-5 sm:p-6 border-b border-slate-100 bg-slate-50/70 flex flex-col lg:flex-row lg:items-center justify-between gap-4 print:hidden">
        <div className="space-y-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base sm:text-lg font-bold text-slate-900 flex items-center gap-2">
              <MapPin className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{title}</span>
            </h2>
            {seats.length > 0 && (
              <span className="text-xs font-medium text-slate-500 tabular-nums">
                {seats.length} {seats.length === 1 ? 'seat' : 'seats'} · {roomOptions.length}{' '}
                {roomOptions.length === 1 ? 'hall' : 'halls'}
              </span>
            )}
          </div>
          <p className="text-xs sm:text-sm text-slate-500">{subtitle}</p>
          {examMeta && (examMeta.examTitle || examMeta.examDate || examMeta.examTime) && (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 text-xs text-slate-600">
              {examMeta.examTitle && (
                <span className="font-semibold text-slate-800">{examMeta.examTitle}</span>
              )}
              {examMeta.examDate && (
                <span className="inline-flex items-center gap-1 tabular-nums">
                  <Calendar className="w-3.5 h-3.5 text-slate-400" />
                  {examMeta.examDate}
                </span>
              )}
              {examMeta.examTime && (
                <span className="inline-flex items-center gap-1 tabular-nums">
                  <Clock className="w-3.5 h-3.5 text-slate-400" />
                  {examMeta.examTime}
                </span>
              )}
            </div>
          )}
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              id="input-public-allotment-search"
              placeholder="Search roll no, name, seat..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full sm:w-56 pl-8 pr-3 py-1.5 text-xs sm:text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          {roomOptions.length > 0 && (
            <select
              aria-label="Filter by exam hall"
              value={roomFilter}
              onChange={(e) => setRoomFilter(e.target.value)}
              className="px-2.5 py-1.5 text-xs sm:text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
            >
              <option value="ALL">All Halls ({roomOptions.length})</option>
              {roomOptions.map((room) => (
                <option key={room} value={room}>
                  {room}
                </option>
              ))}
            </select>
          )}

          <button
            type="button"
            onClick={() => void loadPublicSeats()}
            disabled={loading}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Selected Seat Pass Preview */}
      {selectedSeat && (
        <div className="p-4 sm:p-5 bg-emerald-50/50 border-b border-emerald-200">
          <div className="bg-white rounded-xl border border-emerald-200 p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700">
                  Seat Allotment Slip
                </p>
                <h3 className="text-base sm:text-lg font-bold text-slate-900 mt-0.5">
                  {selectedSeat.studentName}
                  <span className="ml-2 font-mono text-sm font-semibold text-slate-500 tabular-nums">
                    ({selectedSeat.rollNo})
                  </span>
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {selectedSeat.department} · {selectedSeat.subjectCode}
                  {selectedSeat.subjectName ? ` (${selectedSeat.subjectName})` : ''}
                </p>
              </div>
              <div className="flex items-center gap-2 print:hidden">
                {onSelectRollNo && (
                  <button
                    type="button"
                    onClick={() => onSelectRollNo(selectedSeat.rollNo)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg cursor-pointer"
                  >
                    <Link2 className="w-3.5 h-3.5" />
                    <span>{actionLabel}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedSeatId(null)}
                  aria-label="Close seat slip"
                  className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-center tabular-nums">
              <div className="rounded-lg bg-slate-50 border border-slate-200 p-3">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Exam Hall / Room
                </div>
                <div className="text-base font-bold text-slate-900 mt-1 flex items-center justify-center gap-1.5">
                  <Building2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>{selectedSeat.roomName}</span>
                </div>
                {(selectedSeat.building || selectedSeat.floor) && (
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    {[selectedSeat.building, selectedSeat.floor].filter(Boolean).join(' · ')}
                  </div>
                )}
              </div>
              <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-3">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700">
                  Seat Number
                </div>
                <div className="text-2xl font-bold font-mono text-emerald-700 mt-0.5">
                  {selectedSeat.seatLabel}
                </div>
                <div className="text-[11px] text-emerald-800/80">
                  Row {selectedSeat.row + 1}, Column {selectedSeat.col + 1}
                </div>
              </div>
              <div className="rounded-lg bg-slate-50 border border-slate-200 p-3">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Bench / Desk
                </div>
                <div className="text-base font-bold font-mono text-slate-900 mt-1">
                  Bench #{selectedSeat.benchNumber}
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  Desk {selectedSeat.deskCode}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Body */}
      {error && (
        <div className="p-4 m-4 rounded-xl bg-rose-50 border border-rose-200 flex items-center gap-2 text-xs sm:text-sm text-rose-800">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="p-10 text-center">
          <RefreshCw className="w-5 h-5 text-emerald-600 animate-spin mx-auto mb-2.5" />
          <p className="text-xs sm:text-sm font-medium text-slate-500">
            Loading published seat allotment...
          </p>
        </div>
      ) : seats.length === 0 ? (
        <div className="p-10 text-center space-y-1.5">
          <MapPin className="w-6 h-6 text-slate-300 mx-auto" />
          <p className="text-sm font-semibold text-slate-700">No Seat Allotment Published Yet</p>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Once the Exam Administrator publishes the seating plan, exam halls, bench codes, and seat numbers will appear here.
          </p>
        </div>
      ) : filteredSeats.length === 0 ? (
        <div className="p-8 text-center text-xs sm:text-sm text-slate-500">
          No seats match &ldquo;{searchQuery}&rdquo;. Try searching by roll number, name, or hall.
        </div>
      ) : (
        <div className="overflow-x-auto max-h-[380px] overflow-y-auto print:max-h-none">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-slate-50 sticky top-0 z-10 text-slate-600 text-[11px] font-semibold uppercase tracking-wider border-b border-slate-200">
              <tr>
                <th className="py-2.5 px-4">Roll No</th>
                <th className="py-2.5 px-3">Student</th>
                <th className="py-2.5 px-3">Department</th>
                <th className="py-2.5 px-3">Subject</th>
                <th className="py-2.5 px-3">Exam Hall</th>
                <th className="py-2.5 px-3">Bench</th>
                <th className="py-2.5 px-3 text-right">Seat No.</th>
                {onSelectRollNo && <th className="py-2.5 px-4 text-right print:hidden">Action</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredSeats.map((seat) => {
                const isSelected = selectedSeatId === seat.id;
                const isHighlighted =
                  highlightRollNo &&
                  seat.rollNo.toLowerCase() === highlightRollNo.toLowerCase();
                return (
                  <tr
                    key={seat.id}
                    onClick={() => setSelectedSeatId(seat.id)}
                    className={`cursor-pointer transition-colors ${
                      isSelected || isHighlighted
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
                    <td className="py-2.5 px-3 font-mono text-slate-600 whitespace-nowrap">
                      {seat.subjectCode}
                    </td>
                    <td className="py-2.5 px-3 font-medium whitespace-nowrap">
                      {seat.roomName}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-slate-600 tabular-nums whitespace-nowrap">
                      #{seat.benchNumber} ({seat.deskCode})
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-bold text-emerald-700 tabular-nums whitespace-nowrap">
                      {seat.seatLabel}
                    </td>
                    {onSelectRollNo && (
                      <td className="py-2.5 px-4 text-right whitespace-nowrap print:hidden">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectRollNo(seat.rollNo);
                          }}
                          className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-md cursor-pointer transition-colors"
                        >
                          <Link2 className="w-3 h-3" />
                          <span>{actionLabel}</span>
                        </button>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
};
