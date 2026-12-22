import React, { useState, useRef, useEffect } from 'react';
import Papa from 'papaparse';
import * as XLSX from 'xlsx';
import {
  Upload,
  Plus,
  Trash2,
  Search,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  Users,
  Edit2,
  RefreshCw,
  Mail,
  Download,
  X,
} from 'lucide-react';
import { Student } from '../types';
import { getDepartmentColor } from '../utils/seatingAlgorithm';
import { generateSampleStudents } from '../utils/sampleData';

interface StudentManagerProps {
  students: Student[];
  setStudents: React.Dispatch<React.SetStateAction<Student[]>>;
  onProceedToRooms: () => void;
  onAddStudent?: (student: Student) => Promise<void>;
  onUpdateStudent?: (student: Student) => Promise<void>;
  onDeleteStudent?: (id: string) => Promise<void>;
  onBulkImportStudents?: (imported: Student[]) => Promise<{ saved: number; skipped: number }>;
  onClearAllStudents?: () => Promise<void>;
  onLoadDemoStudents?: () => Promise<void>;
  onRefreshStudents?: () => Promise<void>;
  isLoading?: boolean;
  isSaving?: boolean;
}

export const StudentManager: React.FC<StudentManagerProps> = ({
  students,
  setStudents,
  onProceedToRooms,
  onAddStudent,
  onUpdateStudent,
  onDeleteStudent,
  onBulkImportStudents,
  onClearAllStudents,
  onLoadDemoStudents,
  onRefreshStudents,
  isLoading = false,
  isSaving = false,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedDeptFilter, setSelectedDeptFilter] = useState<string>('ALL');
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [editingStudentId, setEditingStudentId] = useState<string | null>(null);
  const [isClearConfirmOpen, setIsClearConfirmOpen] = useState(false);
  const [uploadStatus, setUploadStatus] = useState<{
    type: 'info' | 'success' | 'error';
    text: string;
  } | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Reset selectedDeptFilter if set to General
  useEffect(() => {
    if (selectedDeptFilter.trim().toLowerCase() === 'general') {
      setSelectedDeptFilter('ALL');
    }
  }, [selectedDeptFilter]);

  // Escape key closes active modal
  useEffect(() => {
    if (!isAddModalOpen && !isClearConfirmOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsAddModalOpen(false);
        setIsClearConfirmOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isAddModalOpen, isClearConfirmOpen]);

  // New / Edit Student Form State
  const [formStudent, setFormStudent] = useState<Partial<Student>>({
    rollNo: '',
    name: '',
    department: 'Computer Science',
    subjectCode: 'CS401',
    subjectName: '',
    semester: 6,
    email: '',
  });

  // Calculate unique departments and counts (excluding General)
  const departmentCounts: Record<string, number> = {};
  students.forEach((s) => {
    if (s.department && s.department.trim().toLowerCase() !== 'general') {
      departmentCounts[s.department] = (departmentCounts[s.department] || 0) + 1;
    }
  });
  const departments = Object.keys(departmentCounts)
    .filter((d) => d.trim().toLowerCase() !== 'general')
    .sort();

  // Filtered student list (excluding General)
  const filteredStudents = students.filter((s) => {
    if (s.department && s.department.trim().toLowerCase() === 'general') {
      return false;
    }
    const term = searchTerm.toLowerCase();
    const matchesSearch =
      s.rollNo.toLowerCase().includes(term) ||
      s.name.toLowerCase().includes(term) ||
      s.subjectCode.toLowerCase().includes(term) ||
      (s.email && s.email.toLowerCase().includes(term));

    const matchesDept = selectedDeptFilter === 'ALL' || s.department === selectedDeptFilter;
    return matchesSearch && matchesDept;
  });

  const openAddModal = () => {
    setEditingStudentId(null);
    setFormError(null);
    setFormStudent({
      rollNo: '',
      name: '',
      department: 'Computer Science',
      subjectCode: 'CS401',
      subjectName: '',
      semester: 6,
      email: '',
    });
    setIsAddModalOpen(true);
  };

  const openEditModal = (student: Student) => {
    setEditingStudentId(student.id);
    setFormError(null);
    setFormStudent({
      rollNo: student.rollNo,
      name: student.name,
      department: student.department,
      subjectCode: student.subjectCode,
      subjectName: student.subjectName || '',
      semester: student.semester ?? 6,
      email: student.email || '',
    });
    setIsAddModalOpen(true);
  };

  // File Upload Handler (CSV & Excel)
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadStatus({ type: 'info', text: 'Parsing file...' });
    const fileName = file.name.toLowerCase();

    if (fileName.endsWith('.csv')) {
      Papa.parse(file, {
        header: true,
        skipEmptyLines: true,
        complete: (results) => {
          void processRawImportData(results.data as Record<string, any>[]);
        },
        error: (err) => {
          setUploadStatus({ type: 'error', text: `Error parsing CSV: ${err.message}` });
        },
      });
    } else if (fileName.endsWith('.xlsx') || fileName.endsWith('.xls')) {
      const reader = new FileReader();
      reader.onload = (evt) => {
        try {
          const bstr = evt.target?.result;
          const wb = XLSX.read(bstr, { type: 'binary' });
          const wsname = wb.SheetNames[0];
          const ws = wb.Sheets[wsname];
          const data = XLSX.utils.sheet_to_json(ws);
          void processRawImportData(data as Record<string, any>[]);
        } catch (err: any) {
          setUploadStatus({ type: 'error', text: `Error reading Excel: ${err.message}` });
        }
      };
      reader.readAsBinaryString(file);
    } else {
      setUploadStatus({ type: 'error', text: 'Please upload a valid .csv, .xlsx, or .xls file.' });
    }

    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const clampInt = (val: unknown, min: number, max: number, fallback: number): number => {
    const num = Number.parseInt(String(val ?? ''), 10);
    if (!Number.isFinite(num)) return fallback;
    return Math.max(min, Math.min(max, num));
  };

  const processRawImportData = async (rows: Record<string, any>[]) => {
    if (!rows || rows.length === 0) {
      setUploadStatus({ type: 'error', text: 'The uploaded file was empty or could not be parsed.' });
      return;
    }

    const batchStamp = Date.now();
    const imported: Student[] = [];
    rows.forEach((row, index) => {
      const rollKey =
        Object.keys(row).find((k) => /roll|reg|id|enrollment/i.test(k)) ||
        Object.keys(row)[0];

      const rawRoll = rollKey && row[rollKey] ? String(row[rollKey]).trim() : '';
      if (!rawRoll || rawRoll.toLowerCase() === 'undefined' || rawRoll.toLowerCase() === 'null') {
        return;
      }

      const nameKey = Object.keys(row).find((k) => /name|student/i.test(k));
      const deptKey = Object.keys(row).find((k) =>
        /dept|department|branch|stream|course|program/i.test(k)
      );
      const subjKey = Object.keys(row).find((k) => /subj|paper|code/i.test(k));
      const emailKey = Object.keys(row).find((k) => /email|mail/i.test(k));

      const nameVal =
        nameKey && row[nameKey] ? String(row[nameKey]).trim() : `Student ${index + 1}`;
      const rawDept = deptKey && row[deptKey] ? String(row[deptKey]).trim() : '';
      if (rawDept.toLowerCase() === 'general') {
        return;
      }
      const deptVal = rawDept || 'Computer Science';
      const subjVal =
        subjKey && row[subjKey]
          ? String(row[subjKey]).trim()
          : `${deptVal.substring(0, 2).toUpperCase()}101`;
      const emailVal = emailKey && row[emailKey] ? String(row[emailKey]).trim().toLowerCase() : '';
      const randSuffix = Math.random().toString(36).slice(2, 6);

      imported.push({
        id: `imp_${batchStamp}_${index}_${randSuffix}`,
        rollNo: rawRoll,
        name: nameVal,
        department: deptVal,
        subjectCode: subjVal,
        subjectName: String(row['Subject Name'] || row['subject_name'] || '').trim(),
        semester: clampInt(row['Semester'] ?? row['semester'], 1, 12, 1),
        year: clampInt(row['Year'] ?? row['year'], 1, 8, 1),
        ...(emailVal ? { email: emailVal } : {}),
      });
    });

    if (imported.length === 0) {
      setUploadStatus({ type: 'error', text: 'Could not extract valid student records from file.' });
      return;
    }

    if (onBulkImportStudents) {
      setUploadStatus({ type: 'info', text: `Saving ${imported.length} students to database...` });
      try {
        const res = await onBulkImportStudents(imported);
        setUploadStatus({
          type: res.saved > 0 ? 'success' : 'error',
          text:
            res.skipped > 0
              ? `Saved ${res.saved} student records (${res.skipped} skipped due to validation).`
              : `Saved ${res.saved} student records to the database.`,
        });
        window.setTimeout(() => setUploadStatus(null), 5000);
      } catch (err: any) {
        setUploadStatus({ type: 'error', text: `Error saving to database: ${err.message}` });
      }
    } else {
      setStudents((prev) => [...prev, ...imported]);
      setUploadStatus({ type: 'success', text: `Imported ${imported.length} student records.` });
      window.setTimeout(() => setUploadStatus(null), 4000);
    }
  };

  const handleSaveStudentForm = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!formStudent.rollNo || !formStudent.name || !formStudent.department) {
      setFormError('Roll number, name, and department are required.');
      return;
    }

    const studentPayload: Student = {
      id: editingStudentId || `std_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      rollNo: formStudent.rollNo.trim(),
      name: formStudent.name.trim(),
      department: formStudent.department.trim(),
      subjectCode: formStudent.subjectCode?.trim() || 'CS101',
      subjectName: formStudent.subjectName?.trim() || '',
      semester: clampInt(formStudent.semester, 1, 12, 1),
      ...(formStudent.email?.trim() ? { email: formStudent.email.trim().toLowerCase() } : {}),
    };

    try {
      if (editingStudentId) {
        if (onUpdateStudent) {
          await onUpdateStudent(studentPayload);
        } else {
          setStudents((prev) => prev.map((s) => (s.id === editingStudentId ? studentPayload : s)));
        }
      } else {
        if (onAddStudent) {
          await onAddStudent(studentPayload);
        } else {
          setStudents((prev) => [...prev, studentPayload]);
        }
      }
      setIsAddModalOpen(false);
      setEditingStudentId(null);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save student record.');
    }
  };

  const handleDelete = async (id: string) => {
    if (onDeleteStudent) {
      await onDeleteStudent(id);
    } else {
      setStudents((prev) => prev.filter((s) => s.id !== id));
    }
  };

  const handleConfirmClearAll = async () => {
    setIsClearConfirmOpen(false);
    if (onClearAllStudents) {
      await onClearAllStudents();
    } else {
      setStudents([]);
    }
  };

  const handleLoadDemo = async () => {
    if (onLoadDemoStudents) {
      setUploadStatus({ type: 'info', text: 'Saving demo students to database...' });
      try {
        await onLoadDemoStudents();
        setUploadStatus({ type: 'success', text: 'Loaded 100 demo students into the database.' });
        window.setTimeout(() => setUploadStatus(null), 4000);
      } catch (err: any) {
        setUploadStatus({ type: 'error', text: `Error loading demo students: ${err.message}` });
      }
    } else {
      setStudents(generateSampleStudents());
    }
  };

  const handleDownloadTemplate = () => {
    const templateCSV = `Roll Number,Student Name,Department,Subject Code,Subject Name,Semester,Email\n2026-CS-001,John Doe,Computer Science,CS401,Database Management Systems,6,john.doe@university.edu\n2026-EC-001,Jane Smith,Electronics & Comm,EC401,Digital Signal Processing,6,jane.smith@university.edu\n2026-ME-001,Alex Johnson,Mechanical Engg,ME401,Thermodynamics,6,alex.johnson@university.edu`;
    const blob = new Blob([templateCSV], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', 'student_database_template.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const linkedEmailCount = students.filter((s) => Boolean(s.email)).length;

  return (
    <div className="space-y-6">
      {/* Top Action & Upload Card */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <Users className="w-5 h-5 text-blue-600" />
              Student Database Management
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
              All records are stored securely in the database. Add a student&apos;s Google email to enable their Student Portal login.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <input
              type="file"
              ref={fileInputRef}
              onChange={handleFileUpload}
              accept=".csv, .xlsx, .xls"
              className="hidden"
              id="file-student-upload"
            />

            <button
              type="button"
              onClick={handleDownloadTemplate}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-600 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>CSV Template</span>
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={isSaving}
              id="btn-upload-file"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 active:bg-blue-800 disabled:opacity-60 rounded-lg shadow-xs transition-colors cursor-pointer"
            >
              <Upload className="w-4 h-4" />
              <span>Upload CSV / Excel</span>
            </button>

            <button
              type="button"
              onClick={openAddModal}
              disabled={isSaving}
              id="btn-add-single-student"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 active:bg-slate-300 disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4 text-slate-600" />
              <span>Add Candidate</span>
            </button>

            {onRefreshStudents && (
              <button
                type="button"
                onClick={onRefreshStudents}
                disabled={isLoading}
                id="btn-refresh-students"
                className="inline-flex items-center gap-1.5 px-2.5 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                title="Refresh from database"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
                <span>Sync</span>
              </button>
            )}

            {students.length > 0 && (
              <button
                type="button"
                onClick={() => setIsClearConfirmOpen(true)}
                disabled={isSaving}
                id="btn-clear-all-students"
                className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-medium text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                title="Clear all students"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Clear All</span>
              </button>
            )}
          </div>
        </div>

        {uploadStatus && (
          <div
            role="status"
            className={`mt-4 px-3 py-2.5 rounded-lg text-xs flex items-center justify-between gap-2 border ${
              uploadStatus.type === 'error'
                ? 'bg-rose-50 text-rose-800 border-rose-200'
                : uploadStatus.type === 'info'
                ? 'bg-blue-50 text-blue-800 border-blue-200'
                : 'bg-emerald-50 text-emerald-800 border-emerald-200'
            }`}
          >
            <div className="flex items-center gap-2">
              {uploadStatus.type === 'error' ? (
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              ) : uploadStatus.type === 'info' ? (
                <RefreshCw className="w-4 h-4 text-blue-600 animate-spin shrink-0" />
              ) : (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              )}
              <span>{uploadStatus.text}</span>
            </div>
            <button
              type="button"
              onClick={() => setUploadStatus(null)}
              aria-label="Dismiss status message"
              className="p-0.5 rounded hover:bg-black/5 opacity-70 hover:opacity-100 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Department Summary Chips */}
        {departments.length > 0 && (
          <div className="mt-4 pt-4 border-t border-slate-100">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2 text-xs text-slate-500 tabular-nums">
              <span className="font-medium">
                {students.length} candidates · {linkedEmailCount} with login email
              </span>
              <span className="text-slate-400">
                {departments.length} {departments.length === 1 ? 'branch' : 'branches'}
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setSelectedDeptFilter('ALL')}
                id="filter-dept-all"
                className={`px-2.5 py-1 text-xs rounded-md font-medium transition-colors cursor-pointer tabular-nums ${
                  selectedDeptFilter === 'ALL'
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                All ({students.length})
              </button>
              {departments.map((dept) => {
                const colors = getDepartmentColor(dept);
                const isSelected = selectedDeptFilter === dept;
                return (
                  <button
                    type="button"
                    key={dept}
                    id={`filter-dept-${dept.replace(/\s+/g, '-').toLowerCase()}`}
                    onClick={() => setSelectedDeptFilter(dept)}
                    className={`px-2.5 py-1 text-xs rounded-md font-medium flex items-center gap-1.5 transition-colors cursor-pointer border tabular-nums ${
                      isSelected
                        ? `${colors.bg} ${colors.text} border-current font-semibold`
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <span className={`w-2 h-2 rounded-full ${colors.badgeBg}`}></span>
                    <span>{dept}</span>
                    <span className="text-slate-400 font-semibold">{departmentCounts[dept]}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Database View / Table Section */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-3 bg-slate-50/60">
          <div className="relative w-full sm:w-80">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              id="input-search-students"
              placeholder="Search Roll No, Name, Subject, or Email..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-3 py-1.5 text-xs sm:text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            />
          </div>

          <div className="flex items-center gap-3 w-full sm:w-auto justify-between sm:justify-end">
            <span className="text-xs text-slate-500 font-medium tabular-nums">
              {filteredStudents.length} of {students.length} shown
            </span>
            {students.length > 0 && (
              <button
                type="button"
                onClick={onProceedToRooms}
                id="btn-proceed-to-rooms"
                className="px-3.5 py-1.5 text-xs sm:text-sm font-semibold bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white rounded-lg transition-colors cursor-pointer whitespace-nowrap"
              >
                Exam Rooms &rarr;
              </button>
            )}
          </div>
        </div>

        {isLoading ? (
          <div className="py-16 text-center">
            <RefreshCw className="w-6 h-6 text-blue-600 animate-spin mx-auto mb-3" />
            <p className="text-sm font-medium text-slate-600">Loading students from database...</p>
          </div>
        ) : students.length === 0 ? (
          <div className="py-14 px-4 text-center">
            <div className="w-12 h-12 bg-blue-50 rounded-xl flex items-center justify-center mx-auto mb-3 text-blue-600 border border-blue-100">
              <Users className="w-6 h-6" />
            </div>
            <h3 className="text-base font-semibold text-slate-900">No Students in Database</h3>
            <p className="text-xs sm:text-sm text-slate-500 max-w-md mx-auto mt-1 mb-5">
              Upload a CSV or Excel spreadsheet, add candidates manually, or load a 100-student sample dataset across 4 branches.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={handleLoadDemo}
                disabled={isSaving}
                id="btn-load-sample-students-empty"
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-60 rounded-lg cursor-pointer transition-colors"
              >
                <Sparkles className="w-4 h-4" />
                <span>Load 100 Demo Students</span>
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                id="btn-upload-empty"
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg cursor-pointer transition-colors"
              >
                <Upload className="w-4 h-4" />
                <span>Upload CSV / Excel</span>
              </button>
            </div>
          </div>
        ) : filteredStudents.length === 0 ? (
          <div className="py-12 px-4 text-center">
            <p className="text-sm font-medium text-slate-700">No matching students found</p>
            <p className="text-xs text-slate-500 mt-1">
              Try adjusting your search query or switching department filters.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto max-h-[520px] overflow-y-auto">
            <table className="w-full text-left text-xs sm:text-sm border-collapse">
              <thead className="bg-slate-50 sticky top-0 z-10 text-slate-600 text-[11px] font-semibold uppercase tracking-wider border-b border-slate-200">
                <tr>
                  <th className="py-2.5 px-3">#</th>
                  <th className="py-2.5 px-3">Roll Number</th>
                  <th className="py-2.5 px-3">Candidate Name</th>
                  <th className="py-2.5 px-3">Department</th>
                  <th className="py-2.5 px-3">Subject</th>
                  <th className="py-2.5 px-3 text-center">Sem</th>
                  <th className="py-2.5 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-800">
                {filteredStudents.map((student, idx) => {
                  const colors = getDepartmentColor(student.department);
                  return (
                    <tr key={student.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-2.5 px-3 text-slate-400 font-mono text-xs tabular-nums">
                        {idx + 1}
                      </td>
                      <td className="py-2.5 px-3 font-semibold font-mono text-slate-900 tabular-nums whitespace-nowrap">
                        {student.rollNo}
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="font-medium text-slate-900">{student.name}</div>
                        {student.email ? (
                          <div className="text-[11px] text-slate-500 flex items-center gap-1 mt-0.5">
                            <Mail className="w-3 h-3 text-slate-400 shrink-0" />
                            <span>{student.email}</span>
                          </div>
                        ) : (
                          <div className="text-[11px] text-amber-700/80 mt-0.5">No login email</div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700">
                          <span className={`w-2 h-2 rounded-full shrink-0 ${colors.badgeBg}`}></span>
                          <span>{student.department}</span>
                        </span>
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="font-mono text-xs font-semibold text-slate-700">
                          {student.subjectCode}
                        </div>
                        {student.subjectName && (
                          <div className="text-[11px] text-slate-500 truncate max-w-xs">
                            {student.subjectName}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-center font-medium text-slate-600 tabular-nums whitespace-nowrap">
                        {student.semester ? `Sem ${student.semester}` : '—'}
                      </td>
                      <td className="py-2.5 px-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => openEditModal(student)}
                          id={`btn-edit-student-${student.id}`}
                          className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-md transition-colors cursor-pointer mr-1"
                          title="Edit student"
                          aria-label={`Edit ${student.name}`}
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(student.id)}
                          disabled={isSaving}
                          id={`btn-delete-student-${student.id}`}
                          className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 disabled:opacity-50 rounded-md transition-colors cursor-pointer"
                          title="Delete student"
                          aria-label={`Delete ${student.name}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add / Edit Candidate Modal */}
      {isAddModalOpen && (
        <div
          className="fixed inset-0 bg-slate-900/50 z-50 flex items-center justify-center p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsAddModalOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="student-modal-title"
            className="bg-white rounded-xl max-w-md w-full p-6 shadow-xl border border-slate-200"
          >
            <div className="flex items-start justify-between gap-3 mb-4">
              <div>
                <h3 id="student-modal-title" className="text-base font-bold text-slate-900">
                  {editingStudentId ? 'Edit Candidate Record' : 'Add Individual Candidate'}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {editingStudentId
                    ? 'Changes are saved directly to the database.'
                    : 'Enter candidate details for the examination roll list.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsAddModalOpen(false)}
                aria-label="Close modal"
                className="p-1.5 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {formError && (
              <div className="mb-3 p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            <form onSubmit={handleSaveStudentForm} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Roll Number / Registration ID *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. 2026-CS-045"
                  value={formStudent.rollNo || ''}
                  onChange={(e) => setFormStudent({ ...formStudent, rollNo: e.target.value })}
                  className="w-full px-3 py-1.5 text-xs sm:text-sm border border-slate-200 rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Candidate Full Name *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Alexander Hamilton"
                  value={formStudent.name || ''}
                  onChange={(e) => setFormStudent({ ...formStudent, name: e.target.value })}
                  className="w-full px-3 py-1.5 text-xs sm:text-sm border border-slate-200 rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Student Email (for Student Portal Login)
                </label>
                <input
                  type="email"
                  placeholder="e.g. student@university.edu"
                  value={formStudent.email || ''}
                  onChange={(e) => setFormStudent({ ...formStudent, email: e.target.value })}
                  className="w-full px-3 py-1.5 text-xs sm:text-sm border border-slate-200 rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Department / Branch *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Computer Science"
                    value={formStudent.department || ''}
                    onChange={(e) => setFormStudent({ ...formStudent, department: e.target.value })}
                    className="w-full px-3 py-1.5 text-xs sm:text-sm border border-slate-200 rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Subject Code *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. CS401"
                    value={formStudent.subjectCode || ''}
                    onChange={(e) => setFormStudent({ ...formStudent, subjectCode: e.target.value })}
                    className="w-full px-3 py-1.5 text-xs sm:text-sm border border-slate-200 rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Subject Name
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Database Systems"
                    value={formStudent.subjectName || ''}
                    onChange={(e) => setFormStudent({ ...formStudent, subjectName: e.target.value })}
                    className="w-full px-3 py-1.5 text-xs sm:text-sm border border-slate-200 rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Semester
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="12"
                    value={formStudent.semester ?? 1}
                    onChange={(e) =>
                      setFormStudent({ ...formStudent, semester: Number(e.target.value) })
                    }
                    className="w-full px-3 py-1.5 text-xs sm:text-sm border border-slate-200 rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  id="btn-save-student-modal"
                  className="px-4 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-60 rounded-lg shadow-xs transition-colors cursor-pointer"
                >
                  {isSaving ? 'Saving...' : editingStudentId ? 'Update Candidate' : 'Save Candidate'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Clear All Confirmation Modal */}
      {isClearConfirmOpen && (
        <div
          className="fixed inset-0 bg-slate-900/50 z-50 flex items-center justify-center p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsClearConfirmOpen(false);
          }}
        >
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="clear-students-title"
            className="bg-white rounded-xl max-w-sm w-full p-6 shadow-xl border border-slate-200 space-y-4"
          >
            <h3 id="clear-students-title" className="text-base font-bold text-slate-900">
              Clear All Student Records?
            </h3>
            <p className="text-xs sm:text-sm text-slate-500">
              This will permanently remove all <strong className="text-slate-800 tabular-nums">{students.length}</strong> students from the database. This action cannot be undone.
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setIsClearConfirmOpen(false)}
                className="px-3.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmClearAll}
                className="px-4 py-1.5 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-lg cursor-pointer"
              >
                Delete All Students
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
