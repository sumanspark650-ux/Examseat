import React, { useState, useMemo, useEffect } from 'react';
import { Search, MapPin, Clock, Calendar, Printer } from 'lucide-react';
import { AllotmentResult, Room, SeatAllocation } from '../types';
import { getDeskNumber, getSeatNumber } from '../utils/seatingAlgorithm';

interface StudentLookupProps {
  result: AllotmentResult;
  rooms: Room[];
}

export const StudentLookup: React.FC<StudentLookupProps> = ({
  result,
  rooms,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedAllocation, setSelectedAllocation] = useState<SeatAllocation | null>(
    result.allocations[0] || null
  );

  // Sync selectedAllocation whenever the allotment result updates
  useEffect(() => {
    if (result.allocations.length === 0) {
      setSelectedAllocation(null);
      return;
    }
    if (!selectedAllocation) {
      setSelectedAllocation(result.allocations[0]);
      return;
    }
    const updated = result.allocations.find(
      (a) => a.studentId === selectedAllocation.studentId
    );
    setSelectedAllocation(updated || result.allocations[0]);
  }, [result.allocations, selectedAllocation]);

  const matchingAllocations = useMemo(() => {
    if (!searchQuery.trim()) return result.allocations.slice(0, 15);
    const q = searchQuery.toLowerCase().trim();
    return result.allocations.filter(
      (a) =>
        a.student.rollNo.toLowerCase().includes(q) ||
        a.student.name.toLowerCase().includes(q) ||
        a.student.department.toLowerCase().includes(q) ||
        a.roomName.toLowerCase().includes(q)
    );
  }, [result.allocations, searchQuery]);

  const activeRoom = useMemo(() => {
    if (!selectedAllocation) return null;
    return rooms.find((r) => r.id === selectedAllocation.roomId) || null;
  }, [selectedAllocation, rooms]);

  if (result.allocations.length === 0) {
    return (
      <div className="bg-white rounded-xl border border-slate-200 p-12 text-center">
        <div className="w-12 h-12 bg-slate-100 rounded-xl flex items-center justify-center mx-auto mb-3 text-slate-500">
          <Search className="w-6 h-6" />
        </div>
        <h3 className="text-base font-bold text-slate-800">No Seating Plan Generated Yet</h3>
        <p className="text-xs sm:text-sm text-slate-500 max-w-md mx-auto mt-1">
          Generate a seating arrangement in the Seating Map tab to search candidates and print hall passes.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Search Bar */}
      <div className="bg-white rounded-xl border border-slate-200 p-6 print:hidden">
        <div className="max-w-xl mx-auto text-center mb-4">
          <h2 className="text-lg font-bold text-slate-900">
            Candidate Hall & Seat Locator
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            Search by roll number, candidate name, department, or room name.
          </p>
        </div>

        <div className="max-w-xl mx-auto relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
          <input
            type="text"
            id="input-candidate-search"
            placeholder="Enter roll number (e.g. 2026-CS-001) or name..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-10 pr-4 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white transition-colors"
          />
        </div>

        {searchQuery.trim() && (
          <div className="max-w-xl mx-auto mt-3 max-h-52 overflow-y-auto divide-y divide-slate-100 bg-white border border-slate-200 rounded-xl">
            {matchingAllocations.length === 0 ? (
              <div className="p-4 text-center text-xs text-slate-500">
                No matching candidate found for &ldquo;{searchQuery}&rdquo;.
              </div>
            ) : (
              matchingAllocations.map((alloc) => (
                <button
                  type="button"
                  key={alloc.id}
                  onClick={() => setSelectedAllocation(alloc)}
                  className={`w-full p-3 text-left text-xs flex items-center justify-between gap-3 cursor-pointer hover:bg-blue-50/70 transition-colors ${
                    selectedAllocation?.id === alloc.id
                      ? 'bg-blue-50 font-semibold text-blue-900'
                      : 'text-slate-800'
                  }`}
                >
                  <div className="min-w-0 truncate">
                    <span className="font-mono font-bold text-slate-900">{alloc.student.rollNo}</span>
                    <span className="mx-1.5 text-slate-300">·</span>
                    <span className="text-slate-700">{alloc.student.name}</span>
                    <span className="mx-1.5 text-slate-300">·</span>
                    <span className="text-slate-500">{alloc.student.department}</span>
                  </div>
                  <div className="text-right whitespace-nowrap shrink-0">
                    <span className="font-semibold text-blue-700">{alloc.roomName}</span>
                    <span className="text-slate-400 ml-2 font-mono tabular-nums">Seat {alloc.seatLabel}</span>
                  </div>
                </button>
              ))
            )}
          </div>
        )}
      </div>

      {/* Seating Pass & Room Minimap */}
      {selectedAllocation && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* Seating Pass */}
          <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-6 flex flex-col justify-between print:border-slate-300">
            <div>
              <div className="flex items-start justify-between border-b border-slate-100 pb-4 mb-5">
                <div>
                  <span className="text-[11px] font-medium text-blue-700">
                    Exam Seating Pass
                  </span>
                  <h3 className="text-lg font-bold text-slate-900 mt-0.5">
                    {result.settings.examTitle || 'Semester Examination'}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {result.settings.academicSession || 'Academic Session'}
                  </p>
                </div>

                <div className="w-11 h-11 rounded-xl bg-slate-900 text-white flex items-center justify-center font-mono font-bold text-sm shrink-0">
                  {selectedAllocation.student.department.substring(0, 2).toUpperCase()}
                </div>
              </div>

              <div className="space-y-4 text-xs">
                <div>
                  <span className="text-slate-400 block">Candidate Name</span>
                  <span className="text-base font-bold text-slate-900">
                    {selectedAllocation.student.name}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <span className="text-slate-400 block">Roll Number</span>
                    <span className="font-mono font-bold text-sm text-slate-900 tabular-nums">
                      {selectedAllocation.student.rollNo}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400 block">Department</span>
                    <span className="font-semibold text-slate-800">
                      {selectedAllocation.student.department}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <span className="text-slate-400 block">Subject Code</span>
                    <span className="font-mono font-semibold text-slate-800">
                      {selectedAllocation.student.subjectCode}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400 block">Semester</span>
                    <span className="font-semibold text-slate-800 tabular-nums">
                      {selectedAllocation.student.semester
                        ? `Semester ${selectedAllocation.student.semester}`
                        : 'Regular'}
                    </span>
                  </div>
                </div>

                {/* Seat Callout */}
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="text-[11px] font-medium text-slate-500 mb-1">
                    Assigned Examination Seat
                  </div>
                  <div className="text-lg font-bold text-slate-900">
                    {selectedAllocation.roomName}
                  </div>
                  <div className="grid grid-cols-3 gap-2 mt-3 pt-3 border-t border-slate-200 font-mono text-xs tabular-nums">
                    <div>
                      <span className="text-[11px] text-slate-500 font-sans block">Desk</span>
                      <strong className="text-slate-900">{selectedAllocation.deskCode}</strong>
                    </div>
                    <div>
                      <span className="text-[11px] text-slate-500 font-sans block">Seat No.</span>
                      <strong className="text-blue-700">
                        {activeRoom
                          ? `Seat ${getSeatNumber(activeRoom, selectedAllocation.row, selectedAllocation.col, selectedAllocation.seatIndex)}`
                          : `Seat ${selectedAllocation.seatLabel}`}
                      </strong>
                    </div>
                    <div>
                      <span className="text-[11px] text-slate-500 font-sans block">Side</span>
                      <strong className="text-slate-900 font-sans">
                        {selectedAllocation.seatIndex === 0
                          ? 'Left'
                          : selectedAllocation.seatIndex === 1
                          ? 'Right'
                          : 'Center'}
                      </strong>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-slate-600 pt-2 border-t border-slate-100">
                  <div className="flex items-center gap-1.5 tabular-nums">
                    <Calendar className="w-3.5 h-3.5 text-slate-400" />
                    <span>{result.settings.examDate || 'Scheduled date'}</span>
                  </div>
                  <div className="flex items-center gap-1.5 tabular-nums">
                    <Clock className="w-3.5 h-3.5 text-slate-400" />
                    <span>{result.settings.examTime || 'Session time'}</span>
                  </div>
                </div>
              </div>
            </div>

            <div className="pt-5 mt-5 border-t border-slate-100 flex items-center justify-between print:hidden">
              <span className="text-[11px] text-slate-400">
                Bring valid college ID to the hall
              </span>
              <button
                type="button"
                onClick={() => window.print()}
                id="btn-print-hall-pass"
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print Pass</span>
              </button>
            </div>
          </div>

          {/* Room Minimap */}
          <div className="lg:col-span-7 bg-slate-900 rounded-2xl border border-slate-800 p-6 text-white flex flex-col justify-between print:hidden">
            <div>
              <div className="flex items-center justify-between pb-3 mb-5 border-b border-slate-800">
                <div>
                  <h4 className="text-sm font-bold text-white flex items-center gap-2">
                    <MapPin className="w-4 h-4 text-emerald-400" />
                    <span>{selectedAllocation.roomName}</span>
                  </h4>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Highlighted seat marks the candidate&apos;s assigned position.
                  </p>
                </div>
                <span className="text-xs text-slate-400 font-mono tabular-nums">
                  Row {selectedAllocation.row + 1}, Col {selectedAllocation.col + 1}
                </span>
              </div>

              <div className="bg-slate-800 border border-slate-700 rounded-lg py-1.5 text-center text-[11px] font-medium text-emerald-400 mb-5">
                Front · Teacher Podium &amp; Blackboard
              </div>

              {activeRoom && (
                <div className="overflow-x-auto pb-2">
                  <div
                    className="grid gap-2 mx-auto w-max min-w-full justify-center"
                    style={{
                      gridTemplateColumns: `repeat(${Math.max(1, activeRoom.cols)}, minmax(72px, 1fr))`,
                    }}
                  >
                    {Array.from({ length: activeRoom.rows }).map((_, r) =>
                      Array.from({ length: activeRoom.cols }).map((_, c) => {
                        const isStudentDesk =
                          r === selectedAllocation.row && c === selectedAllocation.col;
                        const deskNum = getDeskNumber(activeRoom, r, c);

                        return (
                          <div
                            key={`${r}_${c}`}
                            className={`p-2 rounded-lg text-center border transition-colors ${
                              isStudentDesk
                                ? 'bg-blue-600/25 border-blue-400'
                                : 'bg-slate-800/60 border-slate-700/70'
                            }`}
                          >
                            <div className="text-[9px] font-mono text-slate-400 mb-1 tabular-nums">
                              D{deskNum}
                            </div>
                            <div className="flex gap-1 justify-center">
                              {Array.from({ length: activeRoom.seatsPerDesk }).map((_, s) => {
                                const isExactSeat =
                                  isStudentDesk && s === selectedAllocation.seatIndex;
                                const seatNum = getSeatNumber(activeRoom, r, c, s);
                                return (
                                  <div
                                    key={s}
                                    className={`min-w-[24px] px-1 h-6 rounded text-[10px] font-mono font-bold tabular-nums flex items-center justify-center ${
                                      isExactSeat
                                        ? 'bg-blue-500 text-white ring-2 ring-white'
                                        : isStudentDesk
                                        ? 'bg-slate-700 text-slate-200'
                                        : 'bg-slate-900 text-slate-500'
                                    }`}
                                  >
                                    {seatNum}
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              )}
            </div>

            <div className="mt-5 pt-3 border-t border-slate-800 flex items-center justify-between text-xs text-slate-400">
              <span>
                Candidate <strong className="text-white">{selectedAllocation.student.name}</strong>
              </span>
              <span className="font-mono text-emerald-400 tabular-nums">
                Seat {activeRoom
                  ? getSeatNumber(activeRoom, selectedAllocation.row, selectedAllocation.col, selectedAllocation.seatIndex)
                  : selectedAllocation.seatLabel}
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
