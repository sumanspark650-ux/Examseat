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
  sanitizeEmail,
  sanitizeId,
  sanitizePublicAllocationForFirestore,
  sanitizeRoomForFirestore,
  sanitizeSettingsForFirestore,
  toRollKey,
  validateAndSanitizeStudent,
} from '../utils/validation';

export const BOOTSTRAPPED_ADMIN_EMAIL = 'sumanspark650@gmail.com';
const MAX_STUDENT_FETCH = 500;
const MAX_ROOM_FETCH = 100;
const MAX_ALLOC_FETCH = 500;
const BATCH_CHUNK_SIZE = 400;

export interface PublicSeatRecord {
  id: string;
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

export interface PublishedSeatRecord extends PublicSeatRecord {
  studentId: string;
  studentEmail?: string;
  rollKey?: string;
}

export async function checkIsAdmin(user: User): Promise<boolean> {
  if (!user.emailVerified) return false;
  return (user.email || '').toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL;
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

    // Keep any already-published allocation and seatClaim entry in sync with the new email
    const allocId = sanitizeId(`alloc_${payload.id}`, 'alloc');
    const allocRef = doc(db, 'allocations', allocId);
    const allocSnap = await getDoc(allocRef);
    if (allocSnap.exists()) {
      const allocData = allocSnap.data();
      const batch = writeBatch(db);
      const claimKey = typeof allocData.rollKey === 'string' && BLUEPRINT_LIMITS.rollKey.pattern.test(allocData.rollKey)
        ? allocData.rollKey
        : toRollKey(String(allocData.rollNo ?? payload.rollNo));
      const hasValidClaimKey = Boolean(claimKey && BLUEPRINT_LIMITS.rollKey.pattern.test(claimKey));

      batch.update(allocRef, {
        studentEmail: payload.email !== undefined ? payload.email : deleteField(),
        claimedByUid: deleteField(),
        ...(hasValidClaimKey ? { rollKey: claimKey } : {}),
        publishedAt: serverTimestamp(),
      });
      if (hasValidClaimKey) {
        const claimRef = doc(db, 'seatClaims', claimKey);
        const claimSnap = await getDoc(claimRef);
        if (claimSnap.exists()) {
          batch.update(claimRef, {
            allocationId: allocId,
            studentId: payload.id,
            isClaimed: Boolean(payload.email),
            claimedByUid: deleteField(),
            updatedAt: serverTimestamp(),
          });
        } else {
          batch.set(claimRef, {
            rollKey: claimKey,
            ownerId: uid,
            allocationId: allocId,
            studentId: payload.id,
            isClaimed: Boolean(payload.email),
            updatedAt: serverTimestamp(),
          });
        }
      }
      await batch.commit();
    }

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
    // Delete previous published allocations so stale seats do not persist,
    // while preserving any student-linked email/UID already claimed on active records.
    const existingSnap = await getDocs(query(collection(db, 'allocations'), limit(MAX_ALLOC_FETCH)));
    const existingLinksById = new Map<string, { studentEmail?: string; claimedByUid?: string }>();
    for (const d of existingSnap.docs) {
      const data = d.data();
      const email = typeof data.studentEmail === 'string' ? sanitizeEmail(data.studentEmail) : undefined;
      const claimedByUid = typeof data.claimedByUid === 'string' ? data.claimedByUid : undefined;
      if (email) {
        existingLinksById.set(d.id, { studentEmail: email, claimedByUid });
      }
    }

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
      const existingLink = existingLinksById.get(docId);
      const rosterEmail = sanitizeEmail(a.student.email);
      const effectiveEmail = rosterEmail || existingLink?.studentEmail;
      const payload = sanitizeAllocationForFirestore(
        {
          id: docId,
          studentId: a.studentId,
          studentEmail: effectiveEmail,
          rollNo: a.student.rollNo,
          studentName: a.student.name,
          department: a.student.department,
          year: a.student.year,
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
      if (existingLink?.claimedByUid && effectiveEmail === existingLink.studentEmail) {
        payload.claimedByUid = existingLink.claimedByUid;
      }
      return payload;
    });

    // Clean up stale publicAllotments entries
    const existingPublicSnap = await getDocs(
      query(collection(db, 'publicAllotments'), limit(MAX_ALLOC_FETCH))
    );
    const stalePublic = existingPublicSnap.docs.filter((d) => !newIds.has(d.id));
    for (let i = 0; i < stalePublic.length; i += BATCH_CHUNK_SIZE) {
      const chunk = stalePublic.slice(i, i + BATCH_CHUNK_SIZE);
      const batch = writeBatch(db);
      for (const d of chunk) {
        batch.delete(d.ref);
      }
      await batch.commit();
    }

    // Clean up stale seatClaims entries that are no longer part of the published plan
    const activeRollKeys = new Set(
      payloads
        .map((p) => p.rollKey)
        .filter((k): k is string => Boolean(k && BLUEPRINT_LIMITS.rollKey.pattern.test(k)))
    );
    const existingClaimsSnap = await getDocs(
      query(collection(db, 'seatClaims'), limit(MAX_ALLOC_FETCH))
    );
    const staleClaims = existingClaimsSnap.docs.filter((d) => !activeRollKeys.has(d.id));
    for (let i = 0; i < staleClaims.length; i += BATCH_CHUNK_SIZE) {
      const chunk = staleClaims.slice(i, i + BATCH_CHUNK_SIZE);
      const batch = writeBatch(db);
      for (const d of chunk) {
        batch.delete(d.ref);
      }
      await batch.commit();
    }

    // Write allocations + non-PII publicAllotments + seatClaims (150 triples = max 450 writes/batch)
    const TRIPLE_CHUNK_SIZE = 150;
    const writtenRollKeys = new Set<string>();
    for (let i = 0; i < payloads.length; i += TRIPLE_CHUNK_SIZE) {
      const chunk = payloads.slice(i, i + TRIPLE_CHUNK_SIZE);
      const batch = writeBatch(db);
      for (const payload of chunk) {
        const ref = doc(db, 'allocations', payload.id);
        batch.set(ref, {
          ...payload,
          publishedAt: serverTimestamp(),
        });

        const publicPayload = sanitizePublicAllocationForFirestore(payload);
        const publicRef = doc(db, 'publicAllotments', payload.id);
        batch.set(publicRef, {
          ...publicPayload,
          publishedAt: serverTimestamp(),
        });

        if (
          payload.rollKey &&
          BLUEPRINT_LIMITS.rollKey.pattern.test(payload.rollKey) &&
          !writtenRollKeys.has(payload.rollKey)
        ) {
          writtenRollKeys.add(payload.rollKey);
          const claimRef = doc(db, 'seatClaims', payload.rollKey);
          batch.set(claimRef, {
            rollKey: payload.rollKey,
            ownerId: uid,
            allocationId: payload.id,
            studentId: payload.studentId,
            isClaimed: Boolean(payload.studentEmail),
            ...(payload.claimedByUid ? { claimedByUid: payload.claimedByUid } : {}),
            updatedAt: serverTimestamp(),
          });
        }
      }
      await batch.commit();
    }

    return payloads.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

function mapPublicAllocationDoc(id: string, data: Record<string, unknown>): PublicSeatRecord {
  return {
    id,
    rollNo: String(data.rollNo ?? ''),
    studentName: String(data.studentName ?? ''),
    department: String(data.department ?? ''),
    ...(data.year !== undefined && Number.isFinite(Number(data.year)) ? { year: Number(data.year) } : {}),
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

// PUBLIC: Fetch non-PII published seat allotments for the Student Login page and Student Portal
export async function fetchPublicAllotments(): Promise<PublicSeatRecord[]> {
  const path = 'publicAllotments';
  try {
    const q = query(
      collection(db, 'publicAllotments'),
      orderBy('rollNo', 'asc'),
      limit(MAX_ALLOC_FETCH)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => mapPublicAllocationDoc(d.id, d.data()));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

// ADMIN: Backfill missing publicAllotments mirror records for plans published earlier
export async function syncPublicAllotments(
  uid: string,
  allocations: PublishedSeatRecord[]
): Promise<number> {
  if (allocations.length === 0) return 0;
  try {
    const existingPublicSnap = await getDocs(
      query(collection(db, 'publicAllotments'), limit(MAX_ALLOC_FETCH))
    );
    const existingIds = new Set(existingPublicSnap.docs.map((d) => d.id));
    const missing = allocations.filter((a) => !existingIds.has(a.id));
    if (missing.length === 0) return 0;

    for (let i = 0; i < missing.length; i += BATCH_CHUNK_SIZE) {
      const chunk = missing.slice(i, i + BATCH_CHUNK_SIZE);
      const batch = writeBatch(db);
      for (const a of chunk) {
        const publicRef = doc(db, 'publicAllotments', a.id);
        batch.set(publicRef, {
          id: a.id,
          ownerId: uid,
          rollNo: a.rollNo,
          studentName: a.studentName,
          department: a.department,
          ...(a.year !== undefined ? { year: a.year } : {}),
          subjectCode: a.subjectCode,
          ...(a.subjectName ? { subjectName: a.subjectName } : {}),
          roomId: a.roomId,
          roomName: a.roomName,
          ...(a.building ? { building: a.building } : {}),
          ...(a.floor ? { floor: a.floor } : {}),
          row: a.row,
          col: a.col,
          seatIndex: a.seatIndex,
          benchNumber: a.benchNumber,
          seatLabel: a.seatLabel,
          deskCode: a.deskCode,
          examTitle: a.examTitle,
          examDate: a.examDate,
          examTime: a.examTime,
          academicSession: a.academicSession,
          publishedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    }
    return missing.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'publicAllotments');
  }
}

function mapAllocationDoc(id: string, data: Record<string, unknown>): PublishedSeatRecord {
  return {
    id,
    studentId: String(data.studentId ?? ''),
    ...(data.studentEmail ? { studentEmail: String(data.studentEmail) } : {}),
    ...(data.rollKey ? { rollKey: String(data.rollKey) } : {}),
    rollNo: String(data.rollNo ?? ''),
    studentName: String(data.studentName ?? ''),
    department: String(data.department ?? ''),
    ...(data.year !== undefined && Number.isFinite(Number(data.year)) ? { year: Number(data.year) } : {}),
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

// STUDENT: Atomically link an unlinked published exam seat to the signed-in Google email by roll number
export async function claimSeatByRollNo(
  user: User,
  rawRollNo: string
): Promise<PublishedSeatRecord> {
  if (!user.emailVerified) {
    throw new Error('Your Google account email must be verified before linking an exam seat.');
  }
  const normalizedEmail = sanitizeEmail(user.email || '');
  if (!normalizedEmail) {
    throw new Error('Your account must have a verified email address to link an exam seat.');
  }
  const rollKey = toRollKey(rawRollNo);
  if (!rollKey || !BLUEPRINT_LIMITS.rollKey.pattern.test(rollKey)) {
    throw new Error('Please enter a valid roll number (letters, numbers, hyphens, or slashes).');
  }

  const claimPath = `seatClaims/${rollKey}`;
  const claimRef = doc(db, 'seatClaims', rollKey);
  let claimSnap;
  try {
    claimSnap = await getDoc(claimRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, claimPath);
  }

  if (!claimSnap.exists()) {
    throw new Error(
      `No published seat was found for "${rawRollNo.trim()}". Check your roll number or ask your Exam Administrator to publish the seating plan.`
    );
  }

  const claimData = claimSnap.data();
  const allocationId = String(claimData.allocationId ?? '');
  if (!allocationId) {
    throw new Error('This roll number does not have a valid seat assignment yet.');
  }

  const allocPath = `allocations/${allocationId}`;
  const allocRef = doc(db, 'allocations', allocationId);

  if (claimData.isClaimed === true) {
    if (claimData.claimedByUid === user.uid) {
      try {
        const ownSnap = await getDoc(allocRef);
        if (ownSnap.exists()) {
          return mapAllocationDoc(ownSnap.id, ownSnap.data());
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.GET, allocPath);
      }
    }
    throw new Error(
      'This roll number is already linked to another email account. Ask your Exam Administrator to update your linked email.'
    );
  }

  try {
    const batch = writeBatch(db);
    batch.update(allocRef, {
      studentEmail: normalizedEmail,
      claimedByUid: user.uid,
    });
    batch.update(claimRef, {
      isClaimed: true,
      claimedByUid: user.uid,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, allocPath);
  }

  try {
    const updatedSnap = await getDoc(allocRef);
    if (!updatedSnap.exists()) {
      throw new Error('Seat was linked, but the hall ticket could not be reloaded. Please refresh.');
    }
    return mapAllocationDoc(updatedSnap.id, updatedSnap.data());
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, allocPath);
  }
}

// ADMIN: Backfill missing rollKey / seatClaims index docs for allocations published earlier
export async function syncSeatClaimIndex(
  uid: string,
  allocations: PublishedSeatRecord[]
): Promise<{ syncedCount: number; updatedRollKeys: Map<string, string> }> {
  const updatedRollKeys = new Map<string, string>();
  if (allocations.length === 0) {
    return { syncedCount: 0, updatedRollKeys };
  }

  try {
    const existingClaimsSnap = await getDocs(
      query(collection(db, 'seatClaims'), limit(MAX_ALLOC_FETCH))
    );
    const existingClaimIds = new Set(existingClaimsSnap.docs.map((d) => d.id));

    const toSync: Array<{ alloc: PublishedSeatRecord; rollKey: string; needsAllocUpdate: boolean; needsClaimCreate: boolean }> = [];
    const seenKeys = new Set<string>();
    for (const alloc of allocations) {
      const rollKey =
        alloc.rollKey && BLUEPRINT_LIMITS.rollKey.pattern.test(alloc.rollKey)
          ? alloc.rollKey
          : toRollKey(alloc.rollNo);
      if (!rollKey || !BLUEPRINT_LIMITS.rollKey.pattern.test(rollKey)) continue;
      if (seenKeys.has(rollKey)) continue;
      seenKeys.add(rollKey);

      const needsAllocUpdate = alloc.rollKey !== rollKey;
      const needsClaimCreate = !existingClaimIds.has(rollKey);
      if (needsAllocUpdate || needsClaimCreate) {
        toSync.push({ alloc, rollKey, needsAllocUpdate, needsClaimCreate });
      }
    }

    if (toSync.length === 0) {
      return { syncedCount: 0, updatedRollKeys };
    }

    const CHUNK_SIZE = 200;
    for (let i = 0; i < toSync.length; i += CHUNK_SIZE) {
      const chunk = toSync.slice(i, i + CHUNK_SIZE);
      const batch = writeBatch(db);
      for (const item of chunk) {
        if (item.needsAllocUpdate) {
          batch.update(doc(db, 'allocations', item.alloc.id), {
            rollKey: item.rollKey,
            publishedAt: serverTimestamp(),
          });
          updatedRollKeys.set(item.alloc.id, item.rollKey);
        }
        if (item.needsClaimCreate) {
          batch.set(doc(db, 'seatClaims', item.rollKey), {
            rollKey: item.rollKey,
            ownerId: uid,
            allocationId: item.alloc.id,
            studentId: item.alloc.studentId,
            isClaimed: Boolean(item.alloc.studentEmail),
            updatedAt: serverTimestamp(),
          });
        }
      }
      await batch.commit();
    }

    return { syncedCount: toSync.length, updatedRollKeys };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'seatClaims');
  }
}

// ADMIN: Link, update, or clear a student's login email directly on a published allocation + student record
export async function linkAllocationEmail(
  adminUid: string,
  seat: PublishedSeatRecord,
  rawEmail: string
): Promise<{ email?: string; rollKey?: string }> {
  const trimmed = rawEmail.trim();
  let normalizedEmail: string | undefined;
  if (trimmed) {
    normalizedEmail = sanitizeEmail(trimmed);
    if (!normalizedEmail) {
      throw new Error('Please enter a valid email address (for example, student@gmail.com).');
    }
  }

  const allocRef = doc(db, 'allocations', seat.id);
  const studentRef = doc(db, 'students', sanitizeId(seat.studentId, 'std'));
  const rollKey =
    seat.rollKey && BLUEPRINT_LIMITS.rollKey.pattern.test(seat.rollKey)
      ? seat.rollKey
      : toRollKey(seat.rollNo);
  const hasValidRollKey = Boolean(rollKey && BLUEPRINT_LIMITS.rollKey.pattern.test(rollKey));

  try {
    const [studentSnap, claimSnap] = await Promise.all([
      getDoc(studentRef),
      hasValidRollKey ? getDoc(doc(db, 'seatClaims', rollKey)) : Promise.resolve(null),
    ]);

    const batch = writeBatch(db);
    batch.update(allocRef, {
      studentEmail: normalizedEmail !== undefined ? normalizedEmail : deleteField(),
      claimedByUid: deleteField(),
      ...(hasValidRollKey ? { rollKey } : {}),
      publishedAt: serverTimestamp(),
    });

    if (studentSnap.exists()) {
      batch.update(studentRef, {
        email: normalizedEmail !== undefined ? normalizedEmail : deleteField(),
        updatedAt: serverTimestamp(),
      });
    }

    if (hasValidRollKey) {
      const claimRef = doc(db, 'seatClaims', rollKey);
      if (claimSnap && claimSnap.exists()) {
        batch.update(claimRef, {
          allocationId: seat.id,
          studentId: seat.studentId,
          isClaimed: Boolean(normalizedEmail),
          claimedByUid: deleteField(),
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.set(claimRef, {
          rollKey,
          ownerId: adminUid,
          allocationId: seat.id,
          studentId: seat.studentId,
          isClaimed: Boolean(normalizedEmail),
          updatedAt: serverTimestamp(),
        });
      }
    }

    await batch.commit();
    return { email: normalizedEmail, rollKey: hasValidRollKey ? rollKey : undefined };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `allocations/${seat.id}`);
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
