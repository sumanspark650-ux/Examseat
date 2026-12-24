import React, { useEffect, useState } from 'react';
import {
  Building2,
  Plus,
  Trash2,
  Edit2,
  CheckCircle2,
  AlertTriangle,
  AlertCircle,
  Sparkles,
  UserCheck,
  ArrowRight,
  X,
} from 'lucide-react';
import { Room, BlockedSeat } from '../types';
import { calculateRoomCapacity } from '../utils/seatingAlgorithm';
import { SAMPLE_ROOMS } from '../utils/sampleData';

interface RoomManagerProps {
  rooms: Room[];
  setRooms: React.Dispatch<React.SetStateAction<Room[]>>;
  studentsCount: number;
  onProceedToAllotment: () => void;
  onSaveRoom?: (room: Room, isNew: boolean) => Promise<void>;
  onDeleteRoom?: (id: string) => Promise<void>;
  onLoadPresetRooms?: () => Promise<void>;
  isSaving?: boolean;
}

function sanitizeBlockedSeats(
  blocked: BlockedSeat[],
  rows: number,
  cols: number,
  seatsPerDesk: number
): BlockedSeat[] {
  const seen = new Set<string>();
  return blocked.filter((b) => {
    if (
      b.row < 0 ||
      b.row >= rows ||
      b.col < 0 ||
      b.col >= cols ||
      b.seatIndex < 0 ||
      b.seatIndex >= seatsPerDesk
    ) {
      return false;
    }
    const key = `${b.row}_${b.col}_${b.seatIndex}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export const RoomManager: React.FC<RoomManagerProps> = ({
  rooms,
  setRooms,
  studentsCount,
  onProceedToAllotment,
  onSaveRoom,
  onDeleteRoom,
  onLoadPresetRooms,
  isSaving = false,
}) => {
  const [editingRoom, setEditingRoom] = useState<Room | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Form State for Adding / Editing Room
  const [roomName, setRoomName] = useState('Lecture Hall 101');
  const [building, setBuilding] = useState('Main Academic Block');
  const [floor, setFloor] = useState('1st Floor');
  const [rows, setRows] = useState(5);
  const [cols, setCols] = useState(5);
  const [seatsPerDesk, setSeatsPerDesk] = useState<number>(2);
  const [blockedSeats, setBlockedSeats] = useState<BlockedSeat[]>([]);
  const [invigilatorName, setInvigilatorName] = useState('');
  const [invigilatorPhone, setInvigilatorPhone] = useState('');

  useEffect(() => {
    if (!isModalOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsModalOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isModalOpen]);

  // Total capacity calculations
  let totalUsableSeats = 0;
  rooms.forEach((r) => {
    totalUsableSeats += calculateRoomCapacity(r).usableSeats;
  });

  const capacityDiff = totalUsableSeats - studentsCount;
  const isCapacitySufficient = totalUsableSeats >= studentsCount && totalUsableSeats > 0;
  const activeBlockedInBounds = sanitizeBlockedSeats(blockedSeats, rows, cols, seatsPerDesk);
  const modalUsableSeats = Math.max(0, rows * cols * seatsPerDesk - activeBlockedInBounds.length);

  const openAddModal = () => {
    setEditingRoom(null);
    setFormError(null);
    setRoomName(`Exam Hall ${rooms.length + 101}`);
    setBuilding('Science Block');
    setFloor('2nd Floor');
    setRows(5);
    setCols(5);
    setSeatsPerDesk(2);
    setBlockedSeats([]);
    setInvigilatorName('');
    setInvigilatorPhone('');
    setIsModalOpen(true);
  };

  const openEditModal = (room: Room) => {
    setEditingRoom(room);
    setFormError(null);
    setRoomName(room.name);
    setBuilding(room.building || '');
    setFloor(room.floor || '');
    const safeRows = Math.max(1, Math.min(20, room.rows));
    const safeCols = Math.max(1, Math.min(20, room.cols));
    const safeSeats = Math.max(1, Math.min(3, room.seatsPerDesk));
    setRows(safeRows);
    setCols(safeCols);
    setSeatsPerDesk(safeSeats);
    setBlockedSeats(sanitizeBlockedSeats(room.blockedSeats, safeRows, safeCols, safeSeats));
    setInvigilatorName(room.invigilatorName || '');
    setInvigilatorPhone(room.invigilatorPhone || '');
    setIsModalOpen(true);
  };

  const handleToggleBlockSeat = (r: number, c: number, s: number) => {
    setBlockedSeats((prev) => {
      const exists = prev.some((b) => b.row === r && b.col === c && b.seatIndex === s);
      if (exists) {
        return prev.filter((b) => !(b.row === r && b.col === c && b.seatIndex === s));
      }
      return [...prev, { row: r, col: c, seatIndex: s, reason: 'Marked unavailable' }];
    });
  };

  const handleDimensionChange = (dimension: 'rows' | 'cols', rawValue: string) => {
    const parsed = Number.parseInt(rawValue, 10);
    const clamped = Number.isFinite(parsed) ? Math.max(1, Math.min(20, parsed)) : 1;
    if (dimension === 'rows') {
      setRows(clamped);
    } else {
      setCols(clamped);
    }
  };

  const handleSaveRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const trimmedName = roomName.trim();
    if (!trimmedName) {
      setFormError('Room name is required.');
      return;
    }

    const safeRows = Math.max(1, Math.min(20, rows));
    const safeCols = Math.max(1, Math.min(20, cols));
    const safeSeats = Math.max(1, Math.min(3, seatsPerDesk));
    const cleanedBlocked = sanitizeBlockedSeats(blockedSeats, safeRows, safeCols, safeSeats);

    const newRoomObj: Room = {
      id: editingRoom ? editingRoom.id : `room_${Date.now()}`,
      name: trimmedName,
      building: building.trim(),
      floor: floor.trim(),
      rows: safeRows,
      cols: safeCols,
      seatsPerDesk: safeSeats,
      blockedSeats: cleanedBlocked,
      invigilatorName: invigilatorName.trim(),
      invigilatorPhone: invigilatorPhone.trim(),
    };

    try {
      if (onSaveRoom) {
        await onSaveRoom(newRoomObj, !editingRoom);
      } else if (editingRoom) {
        setRooms((prev) => prev.map((r) => (r.id === editingRoom.id ? newRoomObj : r)));
      } else {
        setRooms((prev) => [...prev, newRoomObj]);
      }
      setIsModalOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save exam room.');
    }
  };

  const handleDeleteRoom = async (id: string) => {
    if (onDeleteRoom) {
      await onDeleteRoom(id);
    } else {
      setRooms((prev) => prev.filter((r) => r.id !== id));
    }
  };

  const handleLoadSampleRooms = async () => {
    if (onLoadPresetRooms) {
      await onLoadPresetRooms();
    } else {
      setRooms(SAMPLE_ROOMS);
    }
  };

  return (
    <div className="space-y-6">
      {/* Capacity & Readiness Overview Card */}
      <div className="bg-white rounded-xl border border-slate-200 p-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-slate-900 flex items-center gap-2 tracking-tight">
              <Building2 className="w-5 h-5 text-indigo-600 shrink-0" />
              <span>Exam Rooms &amp; Hall Configuration</span>
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
              Define classroom dimensions, bench capacity, and mark unavailable seats.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={openAddModal}
              id="btn-add-room"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 active:bg-indigo-800 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>Add Exam Room</span>
            </button>

            <button
              type="button"
              onClick={handleLoadSampleRooms}
              disabled={isSaving}
              id="btn-load-sample-rooms"
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 disabled:opacity-60 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5 text-amber-600" />
              <span>Load 3 Preset Halls</span>
            </button>
          </div>
        </div>

        {/* Live Capacity Meter */}
        <div className="mt-5 p-4 rounded-lg bg-slate-50 border border-slate-200">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-2">
            <div className="flex items-center gap-2.5 flex-wrap">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Capacity Check
              </span>
              {isCapacitySufficient ? (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                  <CheckCircle2 className="w-3.5 h-3.5" /> Sufficient
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-rose-700">
                  <AlertTriangle className="w-3.5 h-3.5" /> Deficit
                </span>
              )}
            </div>

            <div className="text-xs text-slate-600 tabular-nums">
              <strong className="text-slate-900">{totalUsableSeats}</strong> usable seats across{' '}
              <strong className="text-slate-900">{rooms.length}</strong>{' '}
              {rooms.length === 1 ? 'room' : 'rooms'} ·{' '}
              <strong className="text-slate-900">{studentsCount}</strong> candidates
            </div>
          </div>

          {/* Progress Bar */}
          <div className="w-full h-2.5 bg-slate-200 rounded-full overflow-hidden">
            <div
              className={`h-full transition-all duration-300 ${
                isCapacitySufficient ? 'bg-emerald-500' : 'bg-rose-500'
              }`}
              style={{
                width: `${Math.min(
                  100,
                  totalUsableSeats > 0 ? (studentsCount / totalUsableSeats) * 100 : 0
                )}%`,
              }}
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 mt-2 text-xs text-slate-500 tabular-nums">
            <span>
              {isCapacitySufficient ? (
                <span className="text-emerald-700 font-medium">
                  +{capacityDiff} buffer seats ({Math.round((studentsCount / Math.max(1, totalUsableSeats)) * 100)}% occupancy)
                </span>
              ) : (
                <span className="text-rose-700 font-medium">
                  Need {Math.abs(capacityDiff)} more seats to accommodate all candidates
                </span>
              )}
            </span>
            {rooms.length > 0 && studentsCount > 0 && isCapacitySufficient && (
              <button
                type="button"
                onClick={onProceedToAllotment}
                id="btn-proceed-from-rooms"
                className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-700 hover:text-indigo-900 cursor-pointer whitespace-nowrap"
              >
                <span>Generate Seating Plan</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Room Cards Grid */}
      {rooms.length === 0 ? (
        <div className="bg-white rounded-xl border border-slate-200 p-12 text-center">
          <div className="w-12 h-12 bg-indigo-50 border border-indigo-100 rounded-xl flex items-center justify-center mx-auto mb-3 text-indigo-600">
            <Building2 className="w-6 h-6" />
          </div>
          <h3 className="text-base font-semibold text-slate-900">No Exam Rooms Configured</h3>
          <p className="text-xs sm:text-sm text-slate-500 max-w-sm mx-auto mt-1 mb-5">
            Add exam halls with custom row and column dimensions or load the standard 3-hall preset.
          </p>
          <button
            type="button"
            onClick={handleLoadSampleRooms}
            disabled={isSaving}
            id="btn-load-sample-rooms-empty"
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 rounded-lg cursor-pointer transition-colors"
          >
            <Sparkles className="w-4 h-4" />
            <span>Load 3 Preset Exam Rooms</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 items-stretch">
          {rooms.map((room, index) => {
            const { totalSeats, usableSeats } = calculateRoomCapacity(room);
            const blockedCount = Math.max(0, totalSeats - usableSeats);
            const deskCount = room.rows * room.cols;

            return (
              <div
                key={room.id}
                className="bg-white rounded-xl border border-slate-200 hover:border-slate-300 transition-colors flex flex-col justify-between p-5"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-mono font-semibold text-indigo-700 tabular-nums">
                          {String(index + 1).padStart(2, '0')}
                        </span>
                        <h3 className="text-sm sm:text-base font-bold text-slate-900 truncate">
                          {room.name}
                        </h3>
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5 truncate">
                        {room.building || 'Main Campus'} · {room.floor || 'Ground Floor'}
                      </p>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEditModal(room)}
                        id={`btn-edit-room-${room.id}`}
                        className="p-1.5 text-slate-500 hover:text-indigo-600 hover:bg-slate-100 rounded-md transition-colors cursor-pointer"
                        title="Edit room layout"
                        aria-label={`Edit ${room.name}`}
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteRoom(room.id)}
                        disabled={isSaving}
                        id={`btn-delete-room-${room.id}`}
                        className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 disabled:opacity-50 rounded-md transition-colors cursor-pointer"
                        title="Delete room"
                        aria-label={`Delete ${room.name}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Room Stats */}
                  <div className="grid grid-cols-3 divide-x divide-slate-200 mt-4 py-2.5 bg-slate-50 rounded-lg text-center border border-slate-200/80 tabular-nums">
                    <div className="px-2">
                      <div className="text-[11px] text-slate-500 font-medium">Layout</div>
                      <div className="text-xs sm:text-sm font-bold text-slate-900 mt-0.5">
                        {room.rows}×{room.cols}
                      </div>
                      <div className="text-[10px] text-slate-500">{deskCount} desks</div>
                    </div>
                    <div className="px-2">
                      <div className="text-[11px] text-slate-500 font-medium">Desk</div>
                      <div className="text-xs sm:text-sm font-bold text-slate-900 mt-0.5">
                        {room.seatsPerDesk === 1
                          ? 'Single'
                          : room.seatsPerDesk === 2
                          ? 'Double'
                          : 'Triple'}
                      </div>
                      <div className="text-[10px] text-slate-500">{room.seatsPerDesk}/desk</div>
                    </div>
                    <div className="px-2">
                      <div className="text-[11px] text-slate-500 font-medium">Usable</div>
                      <div className="text-xs sm:text-sm font-bold text-indigo-700 mt-0.5">
                        {usableSeats}
                      </div>
                      <div className="text-[10px] text-slate-500">
                        {blockedCount > 0 ? `${blockedCount} blocked` : 'all open'}
                      </div>
                    </div>
                  </div>

                  {/* Invigilator Info */}
                  {room.invigilatorName && (
                    <div className="mt-3 flex items-center gap-1.5 text-xs text-slate-600">
                      <UserCheck className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span className="truncate">
                        Invigilator: <strong className="text-slate-800">{room.invigilatorName}</strong>
                      </span>
                    </div>
                  )}
                </div>

                {/* Mini visual preview */}
                <div className="mt-4 pt-3 border-t border-slate-100">
                  <div className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider mb-1.5">
                    Front · Podium / Board
                  </div>
                  <div
                    className="grid gap-1 bg-slate-50 p-2 rounded-lg border border-slate-200/80"
                    style={{ gridTemplateColumns: `repeat(${Math.max(1, room.cols)}, minmax(0, 1fr))` }}
                  >
                    {Array.from({ length: room.rows * room.cols }).map((_, idx) => {
                      const r = Math.floor(idx / room.cols);
                      const c = idx % room.cols;
                      const isBlocked = room.blockedSeats.some(
                        (b) => b.row === r && b.col === c && b.seatIndex < room.seatsPerDesk
                      );
                      return (
                        <div
                          key={idx}
                          className={`h-3.5 rounded-[2px] text-[8px] flex items-center justify-center font-mono ${
                            isBlocked
                              ? 'bg-rose-100 text-rose-700 border border-rose-200'
                              : 'bg-white border border-slate-200'
                          }`}
                          title={`Row ${r + 1}, Col ${c + 1} (${isBlocked ? 'Has blocked seat' : 'Available'})`}
                        >
                          {isBlocked ? '×' : ''}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Room Builder & Edit Modal */}
      {isModalOpen && (
        <div
          className="fixed inset-0 bg-slate-900/50 z-50 flex items-center justify-center p-4 overflow-y-auto"
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsModalOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="room-modal-title"
            className="bg-white rounded-xl max-w-2xl w-full p-6 shadow-xl border border-slate-200 my-8"
          >
            <div className="flex items-start justify-between gap-3 mb-4">
              <div>
                <h3 id="room-modal-title" className="text-base sm:text-lg font-bold text-slate-900">
                  {editingRoom ? 'Edit Room Configuration' : 'Configure New Exam Room'}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Set hall dimensions, bench capacity, and click seats below to block or unblock.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                aria-label="Close modal"
                className="p-1.5 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {formError && (
              <div className="mb-4 p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            <form onSubmit={handleSaveRoom} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Room / Hall Name *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Hall 101 or Auditorium B"
                    value={roomName}
                    onChange={(e) => setRoomName(e.target.value)}
                    className="w-full px-3 py-1.5 text-xs sm:text-sm border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Floor</label>
                  <input
                    type="text"
                    placeholder="e.g. 1st Floor"
                    value={floor}
                    onChange={(e) => setFloor(e.target.value)}
                    className="w-full px-3 py-1.5 text-xs sm:text-sm border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Building / Wing
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Science Block"
                    value={building}
                    onChange={(e) => setBuilding(e.target.value)}
                    className="w-full px-3 py-1.5 text-xs sm:text-sm border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Seats Per Desk / Bench
                  </label>
                  <select
                    value={seatsPerDesk}
                    onChange={(e) => setSeatsPerDesk(Number(e.target.value))}
                    className="w-full px-3 py-1.5 text-xs sm:text-sm border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:outline-none bg-white"
                  >
                    <option value={1}>Single Desk (1 Student)</option>
                    <option value={2}>Double Bench (2 Students: Left &amp; Right)</option>
                    <option value={3}>Triple Bench (3 Students)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 p-3 rounded-lg border border-slate-200 tabular-nums">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Rows (1–20)
                  </label>
                  <input
                    id="input-room-rows"
                    type="number"
                    min={1}
                    max={20}
                    required
                    value={rows}
                    onChange={(e) => handleDimensionChange('rows', e.target.value)}
                    className="w-full px-3 py-1.5 text-xs sm:text-sm border border-slate-200 rounded-lg bg-white focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Columns (1–20)
                  </label>
                  <input
                    id="input-room-cols"
                    type="number"
                    min={1}
                    max={20}
                    required
                    value={cols}
                    onChange={(e) => handleDimensionChange('cols', e.target.value)}
                    className="w-full px-3 py-1.5 text-xs sm:text-sm border border-slate-200 rounded-lg bg-white focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Total Desks
                  </label>
                  <div className="px-3 py-1.5 text-xs sm:text-sm font-bold text-slate-800 bg-white border border-slate-200 rounded-lg">
                    {rows * cols} desks
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Usable Seats
                  </label>
                  <div className="px-3 py-1.5 text-xs sm:text-sm font-bold text-indigo-700 bg-white border border-slate-200 rounded-lg">
                    {modalUsableSeats} seats
                  </div>
                </div>
              </div>

              {/* Interactive Visual Seat Clicker */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-semibold text-slate-700">
                    Interactive Desk Layout (click seat to block / unblock)
                  </label>
                  <span className="text-[11px] text-slate-500 tabular-nums">
                    {activeBlockedInBounds.length} blocked
                  </span>
                </div>

                <div className="border border-slate-200 rounded-lg p-3 bg-slate-900 text-white">
                  <div className="text-center py-1 mb-3 bg-slate-800 rounded text-[11px] font-semibold text-slate-300 tracking-wider uppercase">
                    Front · Blackboard / Teacher Podium
                  </div>

                  <div
                    className="grid gap-2 overflow-x-auto max-h-64 overflow-y-auto p-1"
                    style={{
                      gridTemplateColumns: `repeat(${Math.max(1, cols)}, minmax(48px, 1fr))`,
                    }}
                  >
                    {Array.from({ length: rows }).map((_, r) =>
                      Array.from({ length: cols }).map((_, c) => (
                        <div
                          key={`${r}_${c}`}
                          className="bg-slate-800 border border-slate-700 p-1.5 rounded-md text-center flex flex-col gap-1"
                        >
                          <div className="text-[9px] text-slate-400 font-mono tabular-nums">
                            R{r + 1}C{c + 1}
                          </div>
                          <div className="flex gap-1 justify-center">
                            {Array.from({ length: seatsPerDesk }).map((_, s) => {
                              const isBlocked = activeBlockedInBounds.some(
                                (b) => b.row === r && b.col === c && b.seatIndex === s
                              );
                              const seatNum = c * rows * seatsPerDesk + s * rows + r + 1;
                              return (
                                <button
                                  type="button"
                                  key={s}
                                  onClick={() => handleToggleBlockSeat(r, c, s)}
                                  className={`min-w-[22px] px-1 h-6 rounded-[3px] text-[9px] font-bold font-mono tabular-nums transition-colors cursor-pointer flex items-center justify-center ${
                                    isBlocked
                                      ? 'bg-rose-600 text-white ring-1 ring-rose-400'
                                      : 'bg-indigo-600 text-white hover:bg-indigo-500'
                                  }`}
                                  title={`Row ${r + 1} Col ${c + 1} Seat ${seatNum} (${
                                    isBlocked ? 'Blocked' : 'Available'
                                  })`}
                                  aria-label={`Row ${r + 1} Column ${c + 1} Seat ${seatNum}, ${
                                    isBlocked ? 'blocked' : 'available'
                                  }`}
                                >
                                  {isBlocked ? '×' : seatNum}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>

              {/* Invigilator Assignment */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Invigilator / Proctor Name
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Dr. Sarah Jenkins"
                    value={invigilatorName}
                    onChange={(e) => setInvigilatorName(e.target.value)}
                    className="w-full px-3 py-1.5 text-xs sm:text-sm border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Invigilator Phone / Extension
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. +1 555 234-5678"
                    value={invigilatorPhone}
                    onChange={(e) => setInvigilatorPhone(e.target.value)}
                    className="w-full px-3 py-1.5 text-xs sm:text-sm border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-3.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  id="btn-save-room-modal"
                  disabled={isSaving}
                  className="px-4 py-1.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
                >
                  {isSaving ? 'Saving...' : 'Save Exam Room'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
