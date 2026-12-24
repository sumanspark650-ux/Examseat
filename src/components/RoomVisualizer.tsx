import React, { useState, useEffect } from 'react';
import { AllotmentResult, Room, SeatAllocation } from '../types';
import { getDepartmentColor, getDeskNumber, getSeatNumber } from '../utils/seatingAlgorithm';
import { downloadSeatingMapPNG, generateSeatingMapPDF } from '../utils/exportUtils';
import { Building2, ArrowLeftRight, Download, Image, MapPin, X } from 'lucide-react';

interface RoomVisualizerProps {
  result: AllotmentResult;
  rooms: Room[];
  onManualSwap: (seatAId: string, seatBId: string) => void;
}

export const RoomVisualizer: React.FC<RoomVisualizerProps> = ({
  result,
  rooms,
  onManualSwap,
}) => {
  const [selectedRoomId, setSelectedRoomId] = useState<string>(rooms[0]?.id || '');
  const [selectedSeat, setSelectedSeat] = useState<SeatAllocation | null>(null);
  const [swapTargetSeat, setSwapTargetSeat] = useState<SeatAllocation | null>(null);
  const [isSwapMode, setIsSwapMode] = useState(false);
  const [viewDensity, setViewDensity] = useState<'compact' | 'normal' | 'detailed'>('normal');

  // Keep selectedRoomId valid when rooms load asynchronously or change
  useEffect(() => {
    if (rooms.length === 0) {
      if (selectedRoomId !== '') setSelectedRoomId('');
      return;
    }
    if (!rooms.some((r) => r.id === selectedRoomId)) {
      setSelectedRoomId(rooms[0].id);
      setSelectedSeat(null);
      setSwapTargetSeat(null);
      setIsSwapMode(false);
    }
  }, [rooms, selectedRoomId]);

  // Close inspector on Escape
  useEffect(() => {
    if (!selectedSeat) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelectedSeat(null);
        setSwapTargetSeat(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedSeat]);

  const activeRoom = rooms.find((r) => r.id === selectedRoomId) || rooms[0];
  const roomAllocations = result.allocations.filter((a) => a.roomId === (activeRoom?.id || ''));

  if (!activeRoom) {
    return (
      <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-sm text-slate-500">
        No exam rooms available to display.
      </div>
    );
  }

  const roomSummary = result.roomSummaries.find((r) => r.roomId === activeRoom.id);
  const usableSeats = roomSummary?.usableSeats ?? activeRoom.rows * activeRoom.cols * activeRoom.seatsPerDesk;

  const getAllocationAt = (r: number, c: number, s: number) => {
    return roomAllocations.find((a) => a.row === r && a.col === c && a.seatIndex === s);
  };

  const isSeatBlocked = (r: number, c: number, s: number) => {
    return activeRoom.blockedSeats.some((b) => b.row === r && b.col === c && b.seatIndex === s);
  };

  const handleSeatClick = (alloc?: SeatAllocation) => {
    if (!alloc) return;
    if (isSwapMode) {
      if (!selectedSeat) {
        setSelectedSeat(alloc);
      } else if (selectedSeat.id === alloc.id) {
        setSelectedSeat(null);
      } else {
        setSwapTargetSeat(alloc);
      }
    } else {
      setSelectedSeat(alloc);
    }
  };

  const handleExecuteSwap = () => {
    if (selectedSeat && swapTargetSeat) {
      onManualSwap(selectedSeat.id, swapTargetSeat.id);
      setSelectedSeat(null);
      setSwapTargetSeat(null);
      setIsSwapMode(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Room Selector & Controls Toolbar */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center gap-2 overflow-x-auto pb-1 lg:pb-0 scrollbar-none">
          <span className="text-xs font-medium text-slate-400 mr-1 shrink-0">Halls</span>
          {rooms.map((room) => {
            const summary = result.roomSummaries.find((s) => s.roomId === room.id);
            const isSelected = activeRoom.id === room.id;
            return (
              <button
                type="button"
                key={room.id}
                id={`btn-tab-room-${room.id}`}
                onClick={() => {
                  setSelectedRoomId(room.id);
                  setSelectedSeat(null);
                  setSwapTargetSeat(null);
                  setIsSwapMode(false);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer flex items-center gap-2 border ${
                  isSelected
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                <Building2 className="w-3.5 h-3.5" />
                <span>{room.name}</span>
                {summary && (
                  <span
                    className={`font-mono tabular-nums text-[11px] ${
                      isSelected ? 'text-slate-300' : 'text-slate-400'
                    }`}
                  >
                    {summary.allocatedCount}/{summary.usableSeats}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Density Toggle, Swap Mode & Visual Map Downloads */}
        <div className="flex flex-wrap items-center gap-2 justify-end shrink-0">
          <div className="flex items-center bg-slate-100 p-1 rounded-lg text-xs">
            {([
              { id: 'compact', label: 'Compact' },
              { id: 'normal', label: 'Standard' },
              { id: 'detailed', label: 'Detailed' },
            ] as const).map((opt) => (
              <button
                type="button"
                key={opt.id}
                onClick={() => setViewDensity(opt.id)}
                className={`px-2.5 py-1 rounded-md font-medium cursor-pointer transition-colors whitespace-nowrap ${
                  viewDensity === opt.id
                    ? 'bg-white text-slate-900 shadow-xs font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => {
              setIsSwapMode((prev) => !prev);
              setSelectedSeat(null);
              setSwapTargetSeat(null);
            }}
            id="btn-toggle-swap-mode"
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              isSwapMode
                ? 'bg-amber-50 text-amber-900 border-amber-300'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
            }`}
          >
            <ArrowLeftRight className="w-3.5 h-3.5 text-amber-600" />
            <span>{isSwapMode ? 'Cancel Swap' : 'Swap Seats'}</span>
          </button>

          <button
            type="button"
            id="btn-download-map-pdf"
            onClick={() => generateSeatingMapPDF(result, rooms, activeRoom.id)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download Map PDF</span>
          </button>

          <button
            type="button"
            id="btn-download-map-png"
            onClick={() => downloadSeatingMapPNG(result, activeRoom)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Image className="w-3.5 h-3.5 text-emerald-600" />
            <span>PNG</span>
          </button>
        </div>
      </div>

      {/* Swap Mode Banner */}
      {isSwapMode && (
        <div className="px-4 py-3 bg-amber-50 border border-amber-200 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-amber-900">
          <span>
            {!selectedSeat
              ? 'Select the first candidate seat to swap.'
              : !swapTargetSeat
              ? `Selected ${selectedSeat.student.name} (Seat ${selectedSeat.seatLabel}). Now select the second candidate seat.`
              : `Ready to swap ${selectedSeat.student.rollNo} and ${swapTargetSeat.student.rollNo}.`}
          </span>

          {selectedSeat && swapTargetSeat && (
            <button
              type="button"
              onClick={handleExecuteSwap}
              id="btn-confirm-seat-swap"
              className="px-4 py-1.5 bg-amber-600 hover:bg-amber-700 text-white font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              Confirm Swap
            </button>
          )}
        </div>
      )}

      {/* Classroom Floor Map */}
      <div className="bg-slate-900 rounded-2xl border border-slate-800 p-6 text-white overflow-hidden">
        {/* Front Podium Strip */}
        <div className="max-w-lg mx-auto mb-7 border border-slate-700 bg-slate-800/80 rounded-xl py-2.5 px-4 text-center">
          <div className="text-xs font-semibold text-emerald-400">
            Front · Blackboard / Invigilator Podium
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5 tabular-nums">
            {activeRoom.name} · {activeRoom.rows} rows × {activeRoom.cols} columns ·{' '}
            {activeRoom.invigilatorName || 'Unassigned invigilator'}
          </div>
        </div>

        {/* Desk Grid */}
        <div className="overflow-x-auto pb-3">
          <div
            className="grid gap-3 mx-auto w-max min-w-full justify-center"
            style={{
              gridTemplateColumns: `repeat(${Math.max(1, activeRoom.cols)}, minmax(140px, 1fr))`,
            }}
          >
            {Array.from({ length: activeRoom.rows }).map((_, r) =>
              Array.from({ length: activeRoom.cols }).map((_, c) => {
                const deskNumber = getDeskNumber(activeRoom, r, c);
                return (
                  <div
                    key={`${r}_${c}`}
                    className="bg-slate-800/80 border border-slate-700 rounded-xl p-2.5 flex flex-col justify-between"
                  >
                    <div className="flex items-center justify-between text-[10px] text-slate-400 mb-2 pb-1 border-b border-slate-700/70 tabular-nums">
                      <span className="font-mono font-semibold text-slate-300">Desk {deskNumber}</span>
                      <span className="font-mono text-slate-500">R{r + 1}C{c + 1}</span>
                    </div>

                    <div
                      className={`grid gap-1.5 ${
                        activeRoom.seatsPerDesk === 1
                          ? 'grid-cols-1'
                          : activeRoom.seatsPerDesk === 2
                          ? 'grid-cols-2'
                          : 'grid-cols-3'
                      }`}
                    >
                      {Array.from({ length: activeRoom.seatsPerDesk }).map((_, s) => {
                        const isBlocked = isSeatBlocked(r, c, s);
                        const alloc = getAllocationAt(r, c, s);
                        const seatNum = getSeatNumber(activeRoom, r, c, s);
                        const isSelectedForSwap =
                          isSwapMode && (selectedSeat?.id === alloc?.id || swapTargetSeat?.id === alloc?.id);

                        if (isBlocked) {
                          return (
                            <div
                              key={s}
                              className="bg-rose-950/40 border border-rose-800/60 rounded-lg p-2 text-center flex flex-col items-center justify-center min-h-[70px] tabular-nums"
                            >
                              <span className="text-[10px] font-mono font-semibold text-rose-300">Seat {seatNum}</span>
                              <span className="text-[9px] text-rose-400 mt-0.5">Blocked</span>
                            </div>
                          );
                        }

                        if (!alloc) {
                          return (
                            <div
                              key={s}
                              className="bg-slate-900/40 border border-dashed border-slate-700 rounded-lg p-2 text-center flex flex-col items-center justify-center min-h-[70px] text-slate-500 tabular-nums"
                            >
                              <span className="text-[10px] font-mono">Seat {seatNum}</span>
                              <span className="text-[9px] mt-0.5">Empty</span>
                            </div>
                          );
                        }

                        const deptColors = getDepartmentColor(alloc.student.department);

                        return (
                          <button
                            type="button"
                            key={s}
                            onClick={() => handleSeatClick(alloc)}
                            id={`seat-card-${alloc.id}`}
                            className={`rounded-lg p-2 text-left cursor-pointer transition-colors border flex flex-col justify-between min-h-[74px] w-full ${
                              isSelectedForSwap
                                ? 'bg-amber-500/20 border-amber-400 ring-1 ring-amber-400'
                                : 'bg-slate-900 border-slate-700 hover:border-blue-400 hover:bg-slate-800'
                            }`}
                          >
                            <div>
                              <div className="flex items-center justify-between gap-1 mb-1">
                                <span className="text-[11px] font-mono font-bold text-emerald-400 tabular-nums">
                                  #{seatNum}
                                </span>
                                <span
                                  className={`text-[9px] px-1.5 py-0.5 rounded font-semibold truncate max-w-[78px] ${deptColors.badgeBg} text-white`}
                                  title={alloc.student.department}
                                >
                                  {alloc.student.department.split(' ')[0]}
                                </span>
                              </div>

                              <div className="text-[11px] font-bold text-white font-mono tabular-nums tracking-tight truncate">
                                {alloc.student.rollNo}
                              </div>

                              {(viewDensity === 'normal' || viewDensity === 'detailed') && (
                                <div className="text-[11px] text-slate-300 truncate mt-0.5">
                                  {alloc.student.name}
                                </div>
                              )}

                              {viewDensity === 'detailed' && (
                                <div className="text-[9px] font-mono text-slate-400 truncate mt-0.5">
                                  {alloc.student.subjectCode}
                                </div>
                              )}
                            </div>

                            <div className="mt-1 pt-1 border-t border-slate-800 text-[9px] font-mono text-slate-400 tabular-nums">
                              Seat {seatNum}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Bottom Legend */}
        <div className="mt-5 pt-4 border-t border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-400">
          <div className="flex flex-wrap items-center gap-4">
            {roomSummary &&
              Object.keys(roomSummary.departmentCounts).map((dept) => {
                const colors = getDepartmentColor(dept);
                return (
                  <div key={dept} className="flex items-center gap-1.5">
                    <span className={`w-2.5 h-2.5 rounded-sm ${colors.badgeBg}`} />
                    <span className="text-slate-300">{dept}</span>
                    <span className="text-slate-500 font-mono tabular-nums">
                      {roomSummary.departmentCounts[dept]}
                    </span>
                  </div>
                );
              })}
          </div>

          <div className="text-xs text-slate-400 tabular-nums">
            Seated in {activeRoom.name}:{' '}
            <strong className="text-white font-mono">{roomAllocations.length}</strong> /{' '}
            <span className="font-mono">{usableSeats}</span> usable
          </div>
        </div>
      </div>

      {/* Seat Inspector Modal */}
      {selectedSeat && !isSwapMode && (
        <div
          className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4"
          onClick={() => setSelectedSeat(null)}
        >
          <div
            className="bg-white rounded-2xl max-w-md w-full p-6 border border-slate-200 text-slate-900 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 pb-4 border-b border-slate-100">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-slate-900 text-white flex items-center justify-center font-mono font-bold text-sm shrink-0 tabular-nums">
                  {getSeatNumber(activeRoom, selectedSeat.row, selectedSeat.col, selectedSeat.seatIndex)}
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">{selectedSeat.student.name}</h3>
                  <p className="text-xs text-slate-500 font-mono tabular-nums">{selectedSeat.student.rollNo}</p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setSelectedSeat(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg cursor-pointer"
                aria-label="Close seat details"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="py-4 space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <span className="text-slate-400 block">Department</span>
                  <span className="font-semibold text-slate-800">{selectedSeat.student.department}</span>
                </div>
                <div>
                  <span className="text-slate-400 block">Subject Code</span>
                  <span className="font-semibold font-mono text-slate-800">{selectedSeat.student.subjectCode}</span>
                </div>
              </div>

              {selectedSeat.student.subjectName && (
                <div>
                  <span className="text-slate-400 block">Subject Title</span>
                  <span className="font-semibold text-slate-800">{selectedSeat.student.subjectName}</span>
                </div>
              )}

              <div className="grid grid-cols-3 gap-3 pt-3 border-t border-slate-100">
                <div>
                  <span className="text-slate-400 block">Exam Hall</span>
                  <span className="font-semibold text-slate-900">{selectedSeat.roomName}</span>
                </div>
                <div>
                  <span className="text-slate-400 block">Desk Code</span>
                  <span className="font-mono font-semibold text-slate-900">{selectedSeat.deskCode}</span>
                </div>
                <div>
                  <span className="text-slate-400 block">Seat No.</span>
                  <span className="font-mono font-semibold text-blue-700 tabular-nums">
                    Seat {getSeatNumber(activeRoom, selectedSeat.row, selectedSeat.col, selectedSeat.seatIndex)}
                  </span>
                </div>
              </div>
            </div>

            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 flex items-center gap-2 text-xs text-slate-700">
              <MapPin className="w-4 h-4 text-slate-500 shrink-0" />
              <span className="tabular-nums">
                Row {selectedSeat.row + 1}, Column {selectedSeat.col + 1} ·{' '}
                {selectedSeat.seatIndex === 0
                  ? 'Left position'
                  : selectedSeat.seatIndex === 1
                  ? 'Right position'
                  : 'Center position'}
              </span>
            </div>

            <div className="flex items-center justify-end gap-2 mt-5">
              <button
                type="button"
                onClick={() => setIsSwapMode(true)}
                className="px-3.5 py-2 text-xs font-semibold text-amber-900 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-lg transition-colors cursor-pointer inline-flex items-center gap-1.5"
              >
                <ArrowLeftRight className="w-3.5 h-3.5" />
                <span>Swap Seat</span>
              </button>
              <button
                type="button"
                onClick={() => setSelectedSeat(null)}
                className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
