import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { AllotmentResult, AllotmentSettings, Room, Student } from '../types';
import {
  BLUEPRINT_LIMITS,
  sanitizeAllocationForFirestore,
  sanitizeId,
  sanitizeRoomForFirestore,
  sanitizeSettingsForFirestore,
  validateAndSanitizeStudent,
} from '../utils/validation';

export const BOOTSTRAPPED_ADMIN_EMAIL = 'suman1123as@gmail.com';
const MAX_STUDENT_FETCH = 500;
const MAX_ROOM_FETCH = 100;
const MAX_ALLOC_FETCH = 500;
const BATCH_CHUNK_SIZE = 400;

export interface PublishedSeatRecord {
  id: string;
  studentId: string;
  studentEmail?: string;
  rollNo: string;
  studentName: string;
  department: string;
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

export async function checkIsAdmin(user: User): Promise<boolean> {
  if (!user.emailVerified) return false;
  if ((user.email || '').toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL) {
    return true;
  }
  const path = `admins/${user.uid}`;
  try {
    const snap = await getDoc(doc(db, 'admins', user.uid));
    return snap.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function upsertUserProfile(user: User): Promise<void> {
  const path = `users/${user.uid}/profile/info`;
  const ref = doc(db, 'users', user.uid, 'profile', 'info');
  const displayName = (user.displayName || '').trim().slice(0, BLUEPRINT_LIMITS.displayName.maxLength);
  const email = (user.email || '').trim().toLowerCase().slice(0, BLUEPRINT_LIMITS.email.maxLength);

  let snap;
  try {
    snap = await getDoc(ref);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }

  if (!snap.exists()) {
    try {
      await setDoc(ref, {
        uid: user.uid,
        displayName,
        email,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
    return;
  }

  const existing = snap.data();
  if (existing.displayName !== displayName || existing.email !== email) {
    try {
      await updateDoc(ref, {
        displayName,
        email,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  }
}

function mapStudentDoc(id: string, data: Record<string, unknown>): Student {
  return {
    id,
    rollNo: String(data.rollNo ?? ''),
    name: String(data.name ?? ''),
    department: String(data.department ?? ''),
    subjectCode: String(data.subjectCode ?? ''),
    ...(data.subjectName ? { subjectName: String(data.subjectName) } : {}),
    ...(data.semester !== undefined ? { semester: data.semester as number } : {}),
    ...(data.year !== undefined ? { year: data.year as number } : {}),
    ...(data.email ? { email: String(data.email) } : {}),
  };
}

// ADMIN: Fetch all students (bounded by limit)
export async function fetchStudentsAdmin(): Promise<Student[]> {
  const path = 'students';
  try {
    const q = query(
      collection(db, 'students'),
      orderBy('rollNo', 'asc'),
      limit(MAX_STUDENT_FETCH)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => mapStudentDoc(d.id, d.data()));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

// STUDENT: Fetch only student records matching their verified email
export async function fetchMyStudentRecords(email: string): Promise<Student[]> {
  const normalized = email.trim().toLowerCase();
  if (!normalized) return [];
  const path = 'students';
  try {
    const q = query(
      collection(db, 'students'),
      where('email', '==', normalized),
      limit(10)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => mapStudentDoc(d.id, d.data()));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createStudent(uid: string, student: Student): Promise<Student> {
  const validation = validateAndSanitizeStudent(student, uid);
  if ('error' in validation) {
    throw new Error(validation.error);
  }
  const payload = validation.data;
  const path = `students/${payload.id}`;
  const ref = doc(db, 'students', payload.id);

  try {
    await setDoc(ref, {
      ...payload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return {
      id: payload.id,
      rollNo: payload.rollNo,
      name: payload.name,
      department: payload.department,
      subjectCode: payload.subjectCode,
      ...(payload.subjectName !== undefined ? { subjectName: payload.subjectName } : {}),
      ...(payload.semester !== undefined ? { semester: payload.semester } : {}),
      ...(payload.year !== undefined ? { year: payload.year } : {}),
      ...(payload.email !== undefined ? { email: payload.email } : {}),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateStudent(uid: string, student: Student): Promise<Student> {
  const validation = validateAndSanitizeStudent(student, uid);
  if ('error' in validation) {
    throw new Error(validation.error);
  }
  const payload = validation.data;
  const path = `students/${payload.id}`;
  const ref = doc(db, 'students', payload.id);

  try {
    await updateDoc(ref, {
      rollNo: payload.rollNo,
      name: payload.name,
      department: payload.department,
      subjectCode: payload.subjectCode,
      subjectName: payload.subjectName !== undefined ? payload.subjectName : deleteField(),
      semester: payload.semester !== undefined ? payload.semester : deleteField(),
      year: payload.year !== undefined ? payload.year : deleteField(),
      email: payload.email !== undefined ? payload.email : deleteField(),
      updatedAt: serverTimestamp(),
    });
    return {
      id: payload.id,
      rollNo: payload.rollNo,
      name: payload.name,
      department: payload.department,
      subjectCode: payload.subjectCode,
      ...(payload.subjectName !== undefined ? { subjectName: payload.subjectName } : {}),
      ...(payload.semester !== undefined ? { semester: payload.semester } : {}),
      ...(payload.year !== undefined ? { year: payload.year } : {}),
      ...(payload.email !== undefined ? { email: payload.email } : {}),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteStudent(studentId: string): Promise<void> {
  const safeId = sanitizeId(studentId, 'std');
  const path = `students/${safeId}`;
  try {
    await deleteDoc(doc(db, 'students', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function bulkCreateStudents(
  uid: string,
  students: Student[]
): Promise<{ saved: Student[]; skipped: number }> {
  const path = 'students';
  const validPayloads = [];
  let skipped = 0;

  for (const s of students) {
    const result = validateAndSanitizeStudent(s, uid);
    if (result.valid) {
      validPayloads.push(result.data);
    } else {
      skipped++;
    }
  }

  try {
    for (let i = 0; i < validPayloads.length; i += BATCH_CHUNK_SIZE) {
      const chunk = validPayloads.slice(i, i + BATCH_CHUNK_SIZE);
      const batch = writeBatch(db);
      for (const payload of chunk) {
        const ref = doc(db, 'students', payload.id);
        batch.set(ref, {
          ...payload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    }

    const saved: Student[] = validPayloads.map((p) => ({
      id: p.id,
      rollNo: p.rollNo,
      name: p.name,
      department: p.department,
      subjectCode: p.subjectCode,
      ...(p.subjectName !== undefined ? { subjectName: p.subjectName } : {}),
      ...(p.semester !== undefined ? { semester: p.semester } : {}),
      ...(p.year !== undefined ? { year: p.year } : {}),
      ...(p.email !== undefined ? { email: p.email } : {}),
    }));

    return { saved, skipped };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteAllStudents(studentIds: string[]): Promise<void> {
  const path = 'students';
  try {
    for (let i = 0; i < studentIds.length; i += BATCH_CHUNK_SIZE) {
      const chunk = studentIds.slice(i, i + BATCH_CHUNK_SIZE);
      const batch = writeBatch(db);
      for (const rawId of chunk) {
        const safeId = sanitizeId(rawId, 'std');
        batch.delete(doc(db, 'students', safeId));
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ADMIN: Exam Rooms
export async function fetchRoomsAdmin(): Promise<Room[]> {
  const path = 'rooms';
  try {
    const q = query(collection(db, 'rooms'), orderBy('name', 'asc'), limit(MAX_ROOM_FETCH));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        name: String(data.name ?? ''),
        ...(data.building ? { building: String(data.building) } : {}),
        ...(data.floor ? { floor: String(data.floor) } : {}),
        rows: Number(data.rows ?? 0),
        cols: Number(data.cols ?? 0),
        seatsPerDesk: Number(data.seatsPerDesk ?? 2),
        blockedSeats: Array.isArray(data.blockedSeats) ? data.blockedSeats : [],
        ...(data.invigilatorName ? { invigilatorName: String(data.invigilatorName) } : {}),
        ...(data.invigilatorPhone ? { invigilatorPhone: String(data.invigilatorPhone) } : {}),
      } satisfies Room;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function upsertRoom(uid: string, room: Room, isNew: boolean): Promise<Room> {
  const payload = sanitizeRoomForFirestore(room, uid);
  const path = `rooms/${payload.id}`;
  const ref = doc(db, 'rooms', payload.id);

  try {
    if (isNew) {
      await setDoc(ref, {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        name: payload.name,
        building: payload.building !== undefined ? payload.building : deleteField(),
        floor: payload.floor !== undefined ? payload.floor : deleteField(),
        rows: payload.rows,
        cols: payload.cols,
        seatsPerDesk: payload.seatsPerDesk,
        blockedSeats: payload.blockedSeats,
        invigilatorName: payload.invigilatorName !== undefined ? payload.invigilatorName : deleteField(),
        invigilatorPhone: payload.invigilatorPhone !== undefined ? payload.invigilatorPhone : deleteField(),
        updatedAt: serverTimestamp(),
      });
    }
    return {
      id: payload.id,
      name: payload.name,
      ...(payload.building !== undefined ? { building: payload.building } : {}),
      ...(payload.floor !== undefined ? { floor: payload.floor } : {}),
      rows: payload.rows,
      cols: payload.cols,
      seatsPerDesk: payload.seatsPerDesk,
      blockedSeats: payload.blockedSeats,
      ...(payload.invigilatorName !== undefined ? { invigilatorName: payload.invigilatorName } : {}),
      ...(payload.invigilatorPhone !== undefined ? { invigilatorPhone: payload.invigilatorPhone } : {}),
    };
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function deleteRoom(roomId: string): Promise<void> {
  const safeId = sanitizeId(roomId, 'room');
  const path = `rooms/${safeId}`;
  try {
    await deleteDoc(doc(db, 'rooms', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function bulkSaveRooms(uid: string, rooms: Room[]): Promise<Room[]> {
  const path = 'rooms';
  const payloads = rooms.map((r) => sanitizeRoomForFirestore(r, uid));
  try {
    const batch = writeBatch(db);
    for (const payload of payloads) {
      const ref = doc(db, 'rooms', payload.id);
      batch.set(ref, {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
    return payloads.map((p) => ({
      id: p.id,
      name: p.name,
      ...(p.building !== undefined ? { building: p.building } : {}),
      ...(p.floor !== undefined ? { floor: p.floor } : {}),
      rows: p.rows,
      cols: p.cols,
      seatsPerDesk: p.seatsPerDesk,
      blockedSeats: p.blockedSeats,
      ...(p.invigilatorName !== undefined ? { invigilatorName: p.invigilatorName } : {}),
      ...(p.invigilatorPhone !== undefined ? { invigilatorPhone: p.invigilatorPhone } : {}),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// ADMIN: Publish seat allocations so students can view their assigned seats
export async function publishAllocations(
  uid: string,
  result: AllotmentResult,
  rooms: Room[]
): Promise<number> {
  const path = 'allocations';
  const roomMap = new Map(rooms.map((r) => [r.id, r]));

  try {
    // Delete previous published allocations so stale seats do not persist
    const existingSnap = await getDocs(query(collection(db, 'allocations'), limit(MAX_ALLOC_FETCH)));
    const newIds = new Set(result.allocations.map((a) => sanitizeId(`alloc_${a.studentId}`, 'alloc')));
    const toDelete = existingSnap.docs.filter((d) => !newIds.has(d.id));

    for (let i = 0; i < toDelete.length; i += BATCH_CHUNK_SIZE) {
      const chunk = toDelete.slice(i, i + BATCH_CHUNK_SIZE);
      const batch = writeBatch(db);
      for (const d of chunk) {
        batch.delete(d.ref);
      }
      await batch.commit();
    }

    const payloads = result.allocations.map((a) => {
      const room = roomMap.get(a.roomId);
      const docId = sanitizeId(`alloc_${a.studentId}`, 'alloc');
      return sanitizeAllocationForFirestore(
        {
          id: docId,
          studentId: a.studentId,
          studentEmail: a.student.email,
          rollNo: a.student.rollNo,
          studentName: a.student.name,
          department: a.student.department,
          subjectCode: a.student.subjectCode,
          subjectName: a.student.subjectName,
          roomId: a.roomId,
          roomName: a.roomName,
          building: room?.building,
          floor: room?.floor,
          row: a.row,
          col: a.col,
          seatIndex: a.seatIndex,
          benchNumber: a.benchNumber,
          seatLabel: a.seatLabel,
          deskCode: a.deskCode,
        },
        result.settings,
        uid
      );
    });

    for (let i = 0; i < payloads.length; i += BATCH_CHUNK_SIZE) {
      const chunk = payloads.slice(i, i + BATCH_CHUNK_SIZE);
      const batch = writeBatch(db);
      for (const payload of chunk) {
        const ref = doc(db, 'allocations', payload.id);
        batch.set(ref, {
          ...payload,
          publishedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    }

    return payloads.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

function mapAllocationDoc(id: string, data: Record<string, unknown>): PublishedSeatRecord {
  return {
    id,
    studentId: String(data.studentId ?? ''),
    ...(data.studentEmail ? { studentEmail: String(data.studentEmail) } : {}),
    rollNo: String(data.rollNo ?? ''),
    studentName: String(data.studentName ?? ''),
    department: String(data.department ?? ''),
    subjectCode: String(data.subjectCode ?? ''),
    ...(data.subjectName ? { subjectName: String(data.subjectName) } : {}),
    roomId: String(data.roomId ?? ''),
    roomName: String(data.roomName ?? ''),
    ...(data.building ? { building: String(data.building) } : {}),
    ...(data.floor ? { floor: String(data.floor) } : {}),
    row: Number(data.row ?? 0),
    col: Number(data.col ?? 0),
    seatIndex: Number(data.seatIndex ?? 0),
    benchNumber: Number(data.benchNumber ?? 1),
    seatLabel: String(data.seatLabel ?? ''),
    deskCode: String(data.deskCode ?? ''),
    examTitle: String(data.examTitle ?? ''),
    examDate: String(data.examDate ?? ''),
    examTime: String(data.examTime ?? ''),
    academicSession: String(data.academicSession ?? ''),
  };
}

// ADMIN: Fetch all published seat allocations (bounded by limit) for Student Portal preview
export async function fetchAllPublishedAllocations(): Promise<PublishedSeatRecord[]> {
  const path = 'allocations';
  try {
    const q = query(
      collection(db, 'allocations'),
      orderBy('rollNo', 'asc'),
      limit(MAX_ALLOC_FETCH)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => mapAllocationDoc(d.id, d.data()));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

// STUDENT: Fetch only seat allocations assigned to their verified email
export async function fetchMyAllocations(email: string): Promise<PublishedSeatRecord[]> {
  const normalized = email.trim().toLowerCase();
  if (!normalized) return [];
  const path = 'allocations';
  try {
    const q = query(
      collection(db, 'allocations'),
      where('studentEmail', '==', normalized),
      limit(10)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => mapAllocationDoc(d.id, d.data()));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

// SHARED: Exam Settings
export async function fetchExamSettings(): Promise<AllotmentSettings | null> {
  const path = 'settings/examConfig';
  try {
    const snap = await getDoc(doc(db, 'settings', 'examConfig'));
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      strategy: data.strategy,
      disallowSameDeptAdjacentHorizontal: Boolean(data.disallowSameDeptAdjacentHorizontal),
      disallowSameDeptAdjacentVertical: Boolean(data.disallowSameDeptAdjacentVertical),
      disallowSameDeptOnSameDesk: Boolean(data.disallowSameDeptOnSameDesk),
      disallowSameSubjectAdjacent: Boolean(data.disallowSameSubjectAdjacent),
      emptySeatGapColumns: Boolean(data.emptySeatGapColumns),
      prioritizeFullRoomUsage: Boolean(data.prioritizeFullRoomUsage),
      examTitle: String(data.examTitle ?? ''),
      examDate: String(data.examDate ?? ''),
      examTime: String(data.examTime ?? ''),
      academicSession: String(data.academicSession ?? ''),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveExamSettings(uid: string, settings: AllotmentSettings): Promise<void> {
  const path = 'settings/examConfig';
  const payload = sanitizeSettingsForFirestore(settings, uid);
  const ref = doc(db, 'settings', 'examConfig');
  try {
    await setDoc(ref, {
      ...payload,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
