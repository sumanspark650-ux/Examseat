import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { Header } from './components/Header';
import { StudentManager } from './components/StudentManager';
import { RoomManager } from './components/RoomManager';
import { AllotmentControls } from './components/AllotmentControls';
import { RoomVisualizer } from './components/RoomVisualizer';
import { AnalyticsPanel } from './components/AnalyticsPanel';
import { StudentLookup } from './components/StudentLookup';
import { PrintExportModal } from './components/PrintExportModal';
import { LoginPortal } from './components/LoginPortal';
import { StudentPortalView } from './components/StudentPortalView';
import { AnimatedBackground } from './components/AnimatedBackground';
import { useFirebase } from './contexts/FirebaseContext';
import {
  bulkCreateStudents,
  bulkSaveRooms,
  createStudent,
  deleteAllStudents,
  deleteRoom,
  deleteStudent,
  fetchExamSettings,
  fetchRoomsAdmin,
  fetchStudentsAdmin,
  publishAllocations,
  PublicSeatRecord,
  saveExamSettings,
  updateStudent,
  upsertRoom,
} from './services/firestoreService';
import { AllotmentResult, AllotmentSettings, Room, Student } from './types';
import { generateSampleStudents, SAMPLE_ROOMS } from './utils/sampleData';
import { calculateRoomCapacity, generateSeatingAllotment } from './utils/seatingAlgorithm';
import { AlertCircle, AlertTriangle, CheckCircle2, Grid3X3, RefreshCw, Sparkles, X } from 'lucide-react';

const DEFAULT_SETTINGS: AllotmentSettings = {
  strategy: 'interleaved_departments',
  disallowSameDeptAdjacentHorizontal: true,
  disallowSameDeptAdjacentVertical: true,
  disallowSameDeptOnSameDesk: true,
  disallowSameSubjectAdjacent: true,
  emptySeatGapColumns: false,
  prioritizeFullRoomUsage: true,
  examTitle: 'University End-Semester Examinations',
  examDate: '2026-05-18',
  examTime: '09:30 AM - 12:30 PM',
  academicSession: 'Spring 2026 Final Session',
};

export default function App() {
  const { user, authReady, isAdmin, roleLoading, portalMode, switchPortalMode, signOutUser } =
    useFirebase();

  const [activeTab, setActiveTab] = useState<'students' | 'rooms' | 'allotment' | 'lookup'>(
    'students'
  );

  // Core Data States (loaded from Firestore when signed in as Admin)
  const [students, setStudents] = useState<Student[]>([]);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [settings, setSettings] = useState<AllotmentSettings>(DEFAULT_SETTINGS);

  const [isLoadingData, setIsLoadingData] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isPublishing, setIsPublishing] = useState(false);
  const [publishedCount, setPublishedCount] = useState<number | null>(null);
  const [planDirty, setPlanDirty] = useState(false);
  const [studentSessionSeat, setStudentSessionSeat] = useState<PublicSeatRecord | null>(null);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((type: 'success' | 'error', text: string) => {
    setToast({ type, text });
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 4500);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  // Seating result
  const [allotmentResult, setAllotmentResult] = useState<AllotmentResult>(() =>
    generateSeatingAllotment([], [], DEFAULT_SETTINGS)
  );

  const markPlanDirtyIfExists = useCallback(() => {
    setAllotmentResult((prev) => {
      if (prev.allocations.length > 0) {
        setPlanDirty(true);
      }
      return prev;
    });
    setPublishedCount(null);
  }, []);

  // Load Firestore data once authenticated as Admin
  const loadAdminData = useCallback(async () => {
    if (!user || !isAdmin) return;
    setIsLoadingData(true);
    try {
      const [dbStudents, dbRooms, dbSettings] = await Promise.all([
        fetchStudentsAdmin(),
        fetchRoomsAdmin(),
        fetchExamSettings(),
      ]);
      setStudents(dbStudents);
      setRooms(dbRooms);
      const effectiveSettings = dbSettings || DEFAULT_SETTINGS;
      setSettings(effectiveSettings);
      setAllotmentResult(generateSeatingAllotment(dbStudents, dbRooms, effectiveSettings));
      setPlanDirty(false);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Failed to load database records.');
    } finally {
      setIsLoadingData(false);
    }
  }, [user, isAdmin, showToast]);

  useEffect(() => {
    if (authReady && !roleLoading && user && isAdmin && portalMode === 'admin') {
      void loadAdminData();
    }
  }, [authReady, roleLoading, user, isAdmin, portalMode, loadAdminData]);

  // Calculate capacities
  const totalRoomCapacity = useMemo(() => {
    return rooms.reduce((acc, r) => acc + calculateRoomCapacity(r).usableSeats, 0);
  }, [rooms]);

  // --- Student Firestore CRUD Handlers ---
  const handleAddStudent = async (student: Student) => {
    if (!user) return;
    setIsSaving(true);
    try {
      const saved = await createStudent(user.uid, student);
      setStudents((prev) => [...prev, saved].sort((a, b) => a.rollNo.localeCompare(b.rollNo)));
      markPlanDirtyIfExists();
      showToast('success', `Saved ${saved.name} (${saved.rollNo}) to database.`);
    } finally {
      setIsSaving(false);
    }
  };

  const handleUpdateStudent = async (student: Student) => {
    if (!user) return;
    setIsSaving(true);
    try {
      const saved = await updateStudent(user.uid, student);
      setStudents((prev) =>
        prev.map((s) => (s.id === saved.id ? saved : s)).sort((a, b) => a.rollNo.localeCompare(b.rollNo))
      );
      markPlanDirtyIfExists();
      showToast('success', `Updated ${saved.name}.`);
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteStudent = async (id: string) => {
    setIsSaving(true);
    try {
      await deleteStudent(id);
      setStudents((prev) => prev.filter((s) => s.id !== id));
      markPlanDirtyIfExists();
      showToast('success', 'Student removed from database.');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Failed to delete student.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleBulkImportStudents = async (imported: Student[]) => {
    if (!user) return { saved: 0, skipped: imported.length };
    setIsSaving(true);
    try {
      const res = await bulkCreateStudents(user.uid, imported);
      setStudents((prev) =>
        [...prev, ...res.saved].sort((a, b) => a.rollNo.localeCompare(b.rollNo))
      );
      if (res.saved.length > 0) {
        markPlanDirtyIfExists();
      }
      return { saved: res.saved.length, skipped: res.skipped };
    } finally {
      setIsSaving(false);
    }
  };

  const handleClearAllStudents = async () => {
    setIsSaving(true);
    try {
      await deleteAllStudents(students.map((s) => s.id));
      setStudents([]);
      setAllotmentResult(generateSeatingAllotment([], rooms, settings));
      setPublishedCount(null);
      setPlanDirty(false);
      showToast('success', 'All student records cleared from database.');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Failed to clear student records.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleLoadDemoStudents = async () => {
    if (!user) return;
    setIsSaving(true);
    try {
      const sampleStds = generateSampleStudents();
      const res = await bulkCreateStudents(user.uid, sampleStds);
      const sorted = [...res.saved].sort((a, b) => a.rollNo.localeCompare(b.rollNo));
      setStudents(sorted);
      if (rooms.length > 0) {
        setAllotmentResult(generateSeatingAllotment(sorted, rooms, settings));
        setPlanDirty(false);
      } else {
        setPlanDirty(false);
      }
      setPublishedCount(null);
      showToast('success', `Saved ${res.saved.length} demo students to the database.`);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to load demo students.';
      showToast('error', message);
      throw err;
    } finally {
      setIsSaving(false);
    }
  };

  // --- Room Firestore CRUD Handlers ---
  const handleSaveRoom = async (room: Room, isNew: boolean) => {
    if (!user) return;
    setIsSaving(true);
    try {
      const saved = await upsertRoom(user.uid, room, isNew);
      setRooms((prev) =>
        isNew ? [...prev, saved] : prev.map((r) => (r.id === saved.id ? saved : r))
      );
      markPlanDirtyIfExists();
      showToast('success', `${isNew ? 'Added' : 'Updated'} ${saved.name}.`);
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteRoom = async (id: string) => {
    setIsSaving(true);
    try {
      await deleteRoom(id);
      setRooms((prev) => prev.filter((r) => r.id !== id));
      markPlanDirtyIfExists();
      showToast('success', 'Exam room deleted.');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Failed to delete exam room.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleLoadPresetRooms = async () => {
    if (!user) return;
    setIsSaving(true);
    try {
      const saved = await bulkSaveRooms(user.uid, SAMPLE_ROOMS);
      setRooms(saved);
      if (students.length > 0) {
        setAllotmentResult(generateSeatingAllotment(students, saved, settings));
        setPlanDirty(false);
      }
      setPublishedCount(null);
      showToast('success', `Saved ${saved.length} preset exam halls to database.`);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Failed to load preset exam rooms.');
    } finally {
      setIsSaving(false);
    }
  };

  // Run seating algorithm & save settings
  const handleGenerateAllotment = (customSettings?: AllotmentSettings) => {
    const activeSettings = customSettings || settings;
    setIsGenerating(true);
    window.setTimeout(() => {
      const result = generateSeatingAllotment(students, rooms, activeSettings);
      setAllotmentResult(result);
      setPublishedCount(null);
      setPlanDirty(false);
      setIsGenerating(false);
      setActiveTab('allotment');
      if (user && isAdmin) {
        void saveExamSettings(user.uid, activeSettings).catch((err) => {
          showToast(
            'error',
            err instanceof Error ? `Plan generated, but settings failed to save: ${err.message}` : 'Plan generated, but exam settings failed to save.'
          );
        });
      }
    }, 180);
  };

  // Publish seating plan to Firestore so Students can see their seats
  const handlePublishAllotment = async () => {
    if (!user || !isAdmin || allotmentResult.allocations.length === 0) return;
    setIsPublishing(true);
    try {
      await saveExamSettings(user.uid, allotmentResult.settings);
      const count = await publishAllocations(user.uid, allotmentResult, rooms);
      setPublishedCount(count);
      showToast('success', `Published ${count} seat allotments to the Student Portal.`);
      switchPortalMode('student');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Failed to publish seating plan.');
    } finally {
      setIsPublishing(false);
    }
  };

  // Manual seat swap handler (immutable update)
  const handleManualSwap = (seatAId: string, seatBId: string) => {
    if (seatAId === seatBId) return;
    setAllotmentResult((prev) => {
      const idxA = prev.allocations.findIndex((a) => a.id === seatAId);
      const idxB = prev.allocations.findIndex((a) => a.id === seatBId);

      if (idxA === -1 || idxB === -1) return prev;

      const allocs = [...prev.allocations];
      const allocA = allocs[idxA];
      const allocB = allocs[idxB];

      allocs[idxA] = {
        ...allocA,
        student: allocB.student,
        studentId: allocB.student.id,
      };
      allocs[idxB] = {
        ...allocB,
        student: allocA.student,
        studentId: allocA.student.id,
      };

      return {
        ...prev,
        allocations: allocs,
      };
    });
    setPublishedCount(null);
  };

  // --- Auth & Portal Routing ---
  if (!authReady || roleLoading) {
    return (
      <div className="relative isolate min-h-screen flex flex-col items-center justify-center gap-3 text-slate-200">
        <AnimatedBackground variant="portal" />
        <RefreshCw className="w-6 h-6 text-cyan-400 animate-spin" />
        <p className="text-sm font-medium">Loading ExamSeat...</p>
      </div>
    );
  }

  if (!user || (portalMode === 'admin' && !isAdmin)) {
    if (studentSessionSeat) {
      return (
        <StudentPortalView
          initialSelectedSeatId={studentSessionSeat.id}
          restrictedDepartment={studentSessionSeat.department}
          restrictedYear={studentSessionSeat.year ?? null}
          onGuestSignOut={() => setStudentSessionSeat(null)}
        />
      );
    }
    return <LoginPortal onStudentLoginSuccess={(seat) => setStudentSessionSeat(seat)} />;
  }

  if (portalMode === 'student' || !isAdmin) {
    return <StudentPortalView justPublishedCount={isAdmin ? publishedCount : null} />;
  }

  return (
    <div className="relative isolate min-h-screen text-slate-900 flex flex-col font-sans">
      <AnimatedBackground variant="workspace" />
      {/* Top App Header & Tabs */}
      <Header
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        studentsCount={students.length}
        roomsCount={rooms.length}
        totalRoomCapacity={totalRoomCapacity}
        allocatedCount={allotmentResult.allocations.length}
        settings={settings}
        setSettings={setSettings}
        onOpenExportModal={() => setIsExportModalOpen(true)}
        onLoadSampleData={handleLoadDemoStudents}
        userEmail={user.email}
        onSwitchToStudentPortal={() => switchPortalMode('student')}
        onSignOut={signOutUser}
        onPublishAllotment={handlePublishAllotment}
        isPublishing={isPublishing}
        publishedCount={publishedCount}
      />

      {/* Notification Toast */}
      {toast && (
        <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 pt-4 print:hidden">
          <div
            role="status"
            className={`px-3.5 py-2.5 rounded-lg border text-xs sm:text-sm flex items-center justify-between gap-2 ${
              toast.type === 'error'
                ? 'bg-rose-50 border-rose-200 text-rose-800'
                : 'bg-emerald-50 border-emerald-200 text-emerald-800'
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              {toast.type === 'error' ? (
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              ) : (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              )}
              <span className="truncate sm:whitespace-normal">{toast.text}</span>
            </div>
            <button
              type="button"
              onClick={() => setToast(null)}
              aria-label="Dismiss notification"
              className="p-1 rounded hover:bg-black/5 text-current opacity-70 hover:opacity-100 shrink-0 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
        {/* TAB 1: Student Database */}
        {activeTab === 'students' && (
          <StudentManager
            students={students}
            setStudents={setStudents}
            onProceedToRooms={() => setActiveTab('rooms')}
            onAddStudent={handleAddStudent}
            onUpdateStudent={handleUpdateStudent}
            onDeleteStudent={handleDeleteStudent}
            onBulkImportStudents={handleBulkImportStudents}
            onClearAllStudents={handleClearAllStudents}
            onLoadDemoStudents={handleLoadDemoStudents}
            onRefreshStudents={loadAdminData}
            isLoading={isLoadingData}
            isSaving={isSaving}
          />
        )}

        {/* TAB 2: Room Configurations */}
        {activeTab === 'rooms' && (
          <RoomManager
            rooms={rooms}
            setRooms={setRooms}
            studentsCount={students.length}
            onProceedToAllotment={() => {
              handleGenerateAllotment();
            }}
            onSaveRoom={handleSaveRoom}
            onDeleteRoom={handleDeleteRoom}
            onLoadPresetRooms={handleLoadPresetRooms}
            isSaving={isSaving}
          />
        )}

        {/* TAB 3: Seating Engine, 2D Map Visualizer & Analytics */}
        {activeTab === 'allotment' && (
          <div className="space-y-6">
            {planDirty && allotmentResult.allocations.length > 0 && (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-900">
                <div className="flex items-start sm:items-center gap-2.5 text-xs sm:text-sm">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5 sm:mt-0" />
                  <span>
                    Students or rooms changed since this seating plan was generated. Regenerate to sync the map before publishing.
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => handleGenerateAllotment()}
                  disabled={isGenerating || students.length === 0 || rooms.length === 0}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-amber-950 bg-amber-200/80 hover:bg-amber-300/80 disabled:opacity-50 rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 self-start sm:self-auto"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isGenerating ? 'animate-spin' : ''}`} />
                  <span>Regenerate Plan</span>
                </button>
              </div>
            )}

            <AllotmentControls
              settings={settings}
              setSettings={setSettings}
              onGenerate={handleGenerateAllotment}
              isGenerating={isGenerating}
              canGenerate={students.length > 0 && rooms.length > 0}
              totalStudents={students.length}
              totalCapacity={totalRoomCapacity}
            />

            {allotmentResult.allocations.length > 0 ? (
              <>
                <RoomVisualizer
                  result={allotmentResult}
                  rooms={rooms}
                  onManualSwap={handleManualSwap}
                />

                <AnalyticsPanel result={allotmentResult} />
              </>
            ) : (
              <div className="bg-white rounded-xl border border-slate-200 p-12 text-center">
                <div className="w-12 h-12 bg-blue-50 border border-blue-100 rounded-xl flex items-center justify-center mx-auto mb-3 text-blue-600">
                  <Grid3X3 className="w-6 h-6" />
                </div>
                <h3 className="text-base font-bold text-slate-900">Ready to Generate Seating Plan</h3>
                <p className="text-xs sm:text-sm text-slate-500 max-w-md mx-auto mt-1 mb-5">
                  {students.length === 0 || rooms.length === 0
                    ? 'Add students in Students and configure exam halls in Exam Rooms, then generate and publish the seating plan.'
                    : `Run the seating distribution algorithm across all ${rooms.length} configured exam halls.`}
                </p>
                {students.length > 0 && rooms.length > 0 && (
                  <button
                    type="button"
                    onClick={() => handleGenerateAllotment()}
                    id="btn-generate-seating-empty-view"
                    className="inline-flex items-center gap-2 px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-semibold text-sm rounded-lg cursor-pointer transition-colors"
                  >
                    <Sparkles className="w-4 h-4" />
                    <span>Generate Fair Seating Plan</span>
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {/* TAB 4: Candidate Search & Hall Slips */}
        {activeTab === 'lookup' && <StudentLookup result={allotmentResult} rooms={rooms} />}
      </main>

      {/* Export / Print Hub Modal */}
      <PrintExportModal
        isOpen={isExportModalOpen}
        onClose={() => setIsExportModalOpen(false)}
        result={allotmentResult}
        rooms={rooms}
      />
    </div>
  );
}
