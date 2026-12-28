import { AllotmentSettings, AllotmentStrategy, BlockedSeat, Room, Student } from '../types';

// Constants synchronized verbatim with firebase-blueprint.json
export const BLUEPRINT_LIMITS = {
  id: { minLength: 1, maxLength: 128, pattern: /^[a-zA-Z0-9_-]+$/ },
  rollKey: { minLength: 1, maxLength: 64, pattern: /^[a-z0-9_-]+$/ },
  displayName: { maxLength: 120 },
  email: { maxLength: 160, pattern: /^[^@\s]+@[^@\s]+\.[^@\s]+$/ },
  student: {
    rollNo: { minLength: 1, maxLength: 64, pattern: /^[a-zA-Z0-9._/\- ]+$/ },
    name: { minLength: 1, maxLength: 120 },
    department: { minLength: 1, maxLength: 100 },
    subjectCode: { minLength: 1, maxLength: 40 },
    subjectName: { maxLength: 150 },
    semester: { min: 1, max: 12 },
    year: { min: 1, max: 8 },
  },
  room: {
    name: { minLength: 1, maxLength: 120 },
    building: { maxLength: 100 },
    floor: { maxLength: 50 },
    rows: { min: 0, max: 20 },
    cols: { min: 0, max: 20 },
    seatsPerDesk: { min: 1, max: 6 },
    blockedSeatsMax: 200,
    invigilatorName: { maxLength: 120 },
    invigilatorPhone: { maxLength: 40 },
  },
  settings: {
    examTitle: { maxLength: 200 },
    examDate: { maxLength: 32 },
    examTime: { maxLength: 80 },
    academicSession: { maxLength: 120 },
  },
} as const;

export const ALLOWED_STRATEGIES: ReadonlyArray<AllotmentStrategy> = [
  'interleaved_departments',
  'snake_zigzag',
  'cross_subject_bench',
  'randomized_fair',
  'same_dept_rows',
  'same_dept_cols',
  'same_dept_rows_split_sides',
  'desk_side_by_side_dept',
  'zigzag_two_dept_desk_col',
  'same_dept_one_by_one_col',
  'sequential_roll',
];

function clampInt(val: unknown, min: number, max: number): number | undefined {
  if (val === undefined || val === null || val === '') return undefined;
  const num = Number(val);
  if (!Number.isFinite(num)) return undefined;
  const rounded = Math.round(num);
  return Math.max(min, Math.min(max, rounded));
}

export function parseStudyYear(raw: unknown): number | undefined {
  if (raw === undefined || raw === null || raw === '') return undefined;
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw)) return undefined;
    const rounded = Math.round(raw);
    return rounded >= BLUEPRINT_LIMITS.student.year.min && rounded <= BLUEPRINT_LIMITS.student.year.max
      ? rounded
      : undefined;
  }
  const str = String(raw).trim();
  const match = str.match(/(\d+)/);
  if (!match) return undefined;
  const num = Number.parseInt(match[1], 10);
  if (!Number.isFinite(num)) return undefined;
  return num >= BLUEPRINT_LIMITS.student.year.min && num <= BLUEPRINT_LIMITS.student.year.max
    ? num
    : undefined;
}

export function formatStudyYear(year?: number | string | null): string {
  const num = parseStudyYear(year);
  if (!num) return '';
  if (num === 1) return '1st Year';
  if (num === 2) return '2nd Year';
  if (num === 3) return '3rd Year';
  return `${num}th Year`;
}

function truncate(val: string, max: number): string {
  return val.trim().slice(0, max);
}

export function sanitizeId(raw: string, prefix = 'rec'): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, BLUEPRINT_LIMITS.id.maxLength);
  if (cleaned.length >= BLUEPRINT_LIMITS.id.minLength && BLUEPRINT_LIMITS.id.pattern.test(cleaned)) {
    return cleaned;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export function sanitizeRollNo(raw: string): string {
  const trimmed = raw.trim().replace(/[^a-zA-Z0-9._/\- ]/g, '-').slice(0, BLUEPRINT_LIMITS.student.rollNo.maxLength);
  return trimmed;
}

export function toRollKey(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, BLUEPRINT_LIMITS.rollKey.maxLength);
}

export function sanitizeEmail(raw?: string): string | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim().toLowerCase().slice(0, BLUEPRINT_LIMITS.email.maxLength);
  if (!trimmed) return undefined;
  return BLUEPRINT_LIMITS.email.pattern.test(trimmed) ? trimmed : undefined;
}

export interface StudentPayload {
  id: string;
  ownerId: string;
  rollNo: string;
  name: string;
  department: string;
  subjectCode: string;
  subjectName?: string;
  semester?: number;
  year?: number;
  email?: string;
}

export function validateAndSanitizeStudent(
  student: Student,
  ownerId: string
): { valid: true; data: StudentPayload } | { valid: false; error: string } {
  const id = sanitizeId(student.id, 'std');
  const rollNo = sanitizeRollNo(student.rollNo || '');
  const name = truncate(student.name || '', BLUEPRINT_LIMITS.student.name.maxLength);
  const department = truncate(student.department || '', BLUEPRINT_LIMITS.student.department.maxLength);
  const subjectCode = truncate(student.subjectCode || '', BLUEPRINT_LIMITS.student.subjectCode.maxLength);

  if (!rollNo || !BLUEPRINT_LIMITS.student.rollNo.pattern.test(rollNo)) {
    return { valid: false, error: 'Roll number is required and may only contain letters, numbers, spaces, ., _, /, or -.' };
  }
  if (!name) {
    return { valid: false, error: 'Student name is required.' };
  }
  if (!department) {
    return { valid: false, error: 'Department is required.' };
  }
  if (!subjectCode) {
    return { valid: false, error: 'Subject code is required.' };
  }

  const data: StudentPayload = {
    id,
    ownerId,
    rollNo,
    name,
    department,
    subjectCode,
  };

  if (student.subjectName !== undefined) {
    const subjName = truncate(student.subjectName, BLUEPRINT_LIMITS.student.subjectName.maxLength);
    if (subjName) data.subjectName = subjName;
  }

  const semester = clampInt(student.semester, BLUEPRINT_LIMITS.student.semester.min, BLUEPRINT_LIMITS.student.semester.max);
  if (semester !== undefined) {
    data.semester = semester;
  }

  const year = clampInt(student.year, BLUEPRINT_LIMITS.student.year.min, BLUEPRINT_LIMITS.student.year.max);
  if (year !== undefined) {
    data.year = year;
  }

  const email = sanitizeEmail(student.email);
  if (email) {
    data.email = email;
  }

  return { valid: true, data };
}

export interface RoomPayload {
  id: string;
  ownerId: string;
  name: string;
  building?: string;
  floor?: string;
  rows: number;
  cols: number;
  seatsPerDesk: number;
  blockedSeats: BlockedSeat[];
  invigilatorName?: string;
  invigilatorPhone?: string;
}

export function sanitizeRoomForFirestore(room: Room, ownerId: string): RoomPayload {
  const id = sanitizeId(room.id, 'room');
  const name = truncate(room.name || 'Exam Room', BLUEPRINT_LIMITS.room.name.maxLength) || 'Exam Room';
  const rows = clampInt(room.rows, BLUEPRINT_LIMITS.room.rows.min, BLUEPRINT_LIMITS.room.rows.max) ?? 0;
  const cols = clampInt(room.cols, BLUEPRINT_LIMITS.room.cols.min, BLUEPRINT_LIMITS.room.cols.max) ?? 0;
  const seatsPerDesk = clampInt(room.seatsPerDesk, BLUEPRINT_LIMITS.room.seatsPerDesk.min, BLUEPRINT_LIMITS.room.seatsPerDesk.max) ?? 2;

  const blockedSeats: BlockedSeat[] = (room.blockedSeats || [])
    .slice(0, BLUEPRINT_LIMITS.room.blockedSeatsMax)
    .map((b) => ({
      row: Math.max(0, Math.round(Number(b.row) || 0)),
      col: Math.max(0, Math.round(Number(b.col) || 0)),
      seatIndex: Math.max(0, Math.round(Number(b.seatIndex) || 0)),
      ...(b.reason ? { reason: truncate(String(b.reason), 100) } : {}),
    }));

  const payload: RoomPayload = {
    id,
    ownerId,
    name,
    rows,
    cols,
    seatsPerDesk,
    blockedSeats,
  };

  if (room.building) {
    payload.building = truncate(room.building, BLUEPRINT_LIMITS.room.building.maxLength);
  }
  if (room.floor) {
    payload.floor = truncate(room.floor, BLUEPRINT_LIMITS.room.floor.maxLength);
  }
  if (room.invigilatorName) {
    payload.invigilatorName = truncate(room.invigilatorName, BLUEPRINT_LIMITS.room.invigilatorName.maxLength);
  }
  if (room.invigilatorPhone) {
    payload.invigilatorPhone = truncate(room.invigilatorPhone, BLUEPRINT_LIMITS.room.invigilatorPhone.maxLength);
  }

  return payload;
}

export interface PublishedAllocationPayload {
  id: string;
  ownerId: string;
  studentId: string;
  studentEmail?: string;
  rollKey?: string;
  claimedByUid?: string;
  rollNo: string;
  studentName: string;
  department: string;
  year?: number;
  subjectCode: string;
  subjectName?: string;
  roomId: string;
  roomName: string;
  building?: string;
  floor?: string;
  row: number;
  col: number;
  seatIndex: number;
  benchNumber: number;
  seatLabel: string;
  deskCode: string;
  examTitle: string;
  examDate: string;
  examTime: string;
  academicSession: string;
}

export function sanitizeAllocationForFirestore(
  input: {
    id: string;
    studentId: string;
    studentEmail?: string;
    rollNo: string;
    studentName: string;
    department: string;
    year?: string | number;
    subjectCode: string;
    subjectName?: string;
    roomId: string;
    roomName: string;
    building?: string;
    floor?: string;
    row: number;
    col: number;
    seatIndex: number;
    benchNumber: number;
    seatLabel: string;
    deskCode: string;
  },
  settings: AllotmentSettings,
  ownerId: string
): PublishedAllocationPayload {
  const payload: PublishedAllocationPayload = {
    id: sanitizeId(input.id, 'alloc'),
    ownerId,
    studentId: sanitizeId(input.studentId, 'std'),
    rollNo: truncate(input.rollNo || 'N/A', BLUEPRINT_LIMITS.student.rollNo.maxLength) || 'N/A',
    studentName: truncate(input.studentName || 'Student', BLUEPRINT_LIMITS.student.name.maxLength) || 'Student',
    department: truncate(input.department || 'Dept', BLUEPRINT_LIMITS.student.department.maxLength) || 'Dept',
    subjectCode: truncate(input.subjectCode || 'SUBJ', BLUEPRINT_LIMITS.student.subjectCode.maxLength) || 'SUBJ',
    roomId: sanitizeId(input.roomId, 'room'),
    roomName: truncate(input.roomName || 'Room', BLUEPRINT_LIMITS.room.name.maxLength) || 'Room',
    row: clampInt(input.row, 0, 20) ?? 0,
    col: clampInt(input.col, 0, 20) ?? 0,
    seatIndex: clampInt(input.seatIndex, 0, 6) ?? 0,
    benchNumber: clampInt(input.benchNumber, 1, 500) ?? 1,
    seatLabel: truncate(input.seatLabel || 'R1-C1-A', 40) || 'R1-C1-A',
    deskCode: truncate(input.deskCode || 'D-101', 40) || 'D-101',
    examTitle: truncate(settings.examTitle || '', BLUEPRINT_LIMITS.settings.examTitle.maxLength),
    examDate: truncate(settings.examDate || '', BLUEPRINT_LIMITS.settings.examDate.maxLength),
    examTime: truncate(settings.examTime || '', BLUEPRINT_LIMITS.settings.examTime.maxLength),
    academicSession: truncate(settings.academicSession || '', BLUEPRINT_LIMITS.settings.academicSession.maxLength),
  };

  const email = sanitizeEmail(input.studentEmail);
  if (email) payload.studentEmail = email;
  const rollKey = toRollKey(payload.rollNo);
  if (rollKey && BLUEPRINT_LIMITS.rollKey.pattern.test(rollKey)) payload.rollKey = rollKey;
  if (input.subjectName) payload.subjectName = truncate(input.subjectName, BLUEPRINT_LIMITS.student.subjectName.maxLength);
  const year = parseStudyYear(input.year);
  if (year !== undefined) payload.year = year;
  if (input.building) payload.building = truncate(input.building, BLUEPRINT_LIMITS.room.building.maxLength);
  if (input.floor) payload.floor = truncate(input.floor, BLUEPRINT_LIMITS.room.floor.maxLength);

  return payload;
}

export interface PublicAllocationPayload {
  id: string;
  ownerId: string;
  rollNo: string;
  studentName: string;
  department: string;
  year?: number;
  subjectCode: string;
  subjectName?: string;
  roomId: string;
  roomName: string;
  building?: string;
  floor?: string;
  row: number;
  col: number;
  seatIndex: number;
  benchNumber: number;
  seatLabel: string;
  deskCode: string;
  examTitle: string;
  examDate: string;
  examTime: string;
  academicSession: string;
}

export function sanitizePublicAllocationForFirestore(
  source: PublishedAllocationPayload
): PublicAllocationPayload {
  const payload: PublicAllocationPayload = {
    id: source.id,
    ownerId: source.ownerId,
    rollNo: source.rollNo,
    studentName: source.studentName,
    department: source.department,
    subjectCode: source.subjectCode,
    roomId: source.roomId,
    roomName: source.roomName,
    row: source.row,
    col: source.col,
    seatIndex: source.seatIndex,
    benchNumber: source.benchNumber,
    seatLabel: source.seatLabel,
    deskCode: source.deskCode,
    examTitle: source.examTitle,
    examDate: source.examDate,
    examTime: source.examTime,
    academicSession: source.academicSession,
  };
  if (source.year !== undefined) payload.year = source.year;
  if (source.subjectName) payload.subjectName = source.subjectName;
  if (source.building) payload.building = source.building;
  if (source.floor) payload.floor = source.floor;
  return payload;
}

export function sanitizeSettingsForFirestore(settings: AllotmentSettings, ownerId: string) {
  const strategy: AllotmentStrategy = ALLOWED_STRATEGIES.includes(settings.strategy)
    ? settings.strategy
    : 'interleaved_departments';

  return {
    ownerId,
    strategy,
    disallowSameDeptAdjacentHorizontal: Boolean(settings.disallowSameDeptAdjacentHorizontal),
    disallowSameDeptAdjacentVertical: Boolean(settings.disallowSameDeptAdjacentVertical),
    disallowSameDeptOnSameDesk: Boolean(settings.disallowSameDeptOnSameDesk),
    disallowSameSubjectAdjacent: Boolean(settings.disallowSameSubjectAdjacent),
    emptySeatGapColumns: Boolean(settings.emptySeatGapColumns),
    prioritizeFullRoomUsage: Boolean(settings.prioritizeFullRoomUsage),
    examTitle: truncate(settings.examTitle || '', BLUEPRINT_LIMITS.settings.examTitle.maxLength),
    examDate: truncate(settings.examDate || '', BLUEPRINT_LIMITS.settings.examDate.maxLength),
    examTime: truncate(settings.examTime || '', BLUEPRINT_LIMITS.settings.examTime.maxLength),
    academicSession: truncate(settings.academicSession || '', BLUEPRINT_LIMITS.settings.academicSession.maxLength),
  };
}
