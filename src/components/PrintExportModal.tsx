import React, { useState, useEffect } from 'react';
import {
  Download,
  Printer,
  FileSpreadsheet,
  FileText,
  X,
  Copy,
  Check,
  ClipboardList,
  UserCheck,
  Tag,
  LayoutGrid,
  Image,
} from 'lucide-react';
import { AllotmentResult, Room } from '../types';
import {
  downloadSeatingMapPNG,
  exportToCSV,
  exportToExcel,
  generateInvigilatorSheetPDF,
  generateNoticeBoardPDF,
  generateSeatingMapPDF,
} from '../utils/exportUtils';
import { getDepartmentColor } from '../utils/seatingAlgorithm';

interface PrintExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  result: AllotmentResult;
  rooms: Room[];
}

export const PrintExportModal: React.FC<PrintExportModalProps> = ({
  isOpen,
  onClose,
  result,
  rooms,
}) => {
  const [activeExportTab, setActiveExportTab] = useState<
    'visual_map' | 'notice_board' | 'invigilator_sheet' | 'desk_slips' | 'raw_data'
  >('visual_map');
  const [copiedNotification, setCopiedNotification] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleCopyTextRoster = async () => {
    const text = result.allocations
      .map(
        (a) =>
          `${a.roomName}\t${a.deskCode}\t${a.seatLabel}\t${a.student.rollNo}\t${a.student.name}\t${a.student.department}\t${a.student.subjectCode}`
      )
      .join('\n');
    try {
      await navigator.clipboard.writeText(
        `Room\tDesk\tSeat\tRollNo\tName\tDepartment\tSubject\n${text}`
      );
      setCopiedNotification(true);
      setTimeout(() => setCopiedNotification(false), 2500);
    } catch {
      setCopiedNotification(false);
    }
  };

  const tabs = [
    { id: 'visual_map' as const, label: 'Seating Map', icon: LayoutGrid },
    { id: 'notice_board' as const, label: 'Notice Board PDF', icon: ClipboardList },
    { id: 'invigilator_sheet' as const, label: 'Attendance Sheets', icon: UserCheck },
    { id: 'desk_slips' as const, label: 'Desk Slips', icon: Tag },
    { id: 'raw_data' as const, label: 'Excel & CSV', icon: FileSpreadsheet },
  ];

  return (
    <div
      className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl max-w-4xl w-full p-6 border border-slate-200 shadow-xl my-8 flex flex-col max-h-[90vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-slate-200">
          <div>
            <h3 className="text-lg font-bold text-slate-900">
              Export &amp; Print Seating Plan
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Download notice boards, attendance rosters, printable desk tags, or spreadsheets.
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 cursor-pointer"
            aria-label="Close export modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex items-center gap-1 pt-3 border-b border-slate-200 overflow-x-auto scrollbar-none">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeExportTab === tab.id;
            return (
              <button
                type="button"
                key={tab.id}
                onClick={() => setActiveExportTab(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-semibold transition-colors cursor-pointer border-b-2 whitespace-nowrap shrink-0 ${
                  isActive
                    ? 'border-blue-600 text-blue-700'
                    : 'border-transparent text-slate-500 hover:text-slate-900'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto py-5 space-y-4">
          {activeExportTab === 'visual_map' && (
            <div className="space-y-4">
              <div className="p-4 bg-slate-900 text-white rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h4 className="text-sm font-bold">
                    Visual Seating Map PDF (All Halls)
                  </h4>
                  <p className="text-xs text-slate-300 mt-0.5">
                    Landscape print-ready layout matching the exact desk grid, seat numbers, colors, roll numbers, and podium orientation shown on the seating map.
                  </p>
                </div>
                <button
                  type="button"
                  id="btn-download-all-maps-pdf"
                  disabled={rooms.length === 0}
                  onClick={() => generateSeatingMapPDF(result, rooms)}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white font-semibold text-xs rounded-lg transition-colors cursor-pointer inline-flex items-center gap-1.5 shrink-0 whitespace-nowrap"
                >
                  <Download className="w-4 h-4" />
                  <span>Download All Halls PDF</span>
                </button>
              </div>

              <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl overflow-hidden">
                {rooms.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-500">
                    No exam halls configured yet.
                  </div>
                ) : (
                  rooms.map((room) => {
                    const count = result.allocations.filter((a) => a.roomId === room.id).length;
                    return (
                      <div
                        key={room.id}
                        className="p-4 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div>
                          <div className="text-sm font-bold text-slate-900">{room.name}</div>
                          <div className="text-xs text-slate-500 mt-0.5 tabular-nums">
                            {room.rows} rows × {room.cols} columns · {room.seatsPerDesk} seats/desk · {count} allotted
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => generateSeatingMapPDF(result, rooms, room.id)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>Map PDF</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => downloadSeatingMapPNG(result, room)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                          >
                            <Image className="w-3.5 h-3.5 text-emerald-600" />
                            <span>Map PNG</span>
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {activeExportTab === 'notice_board' && (
            <div className="space-y-4">
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h4 className="text-sm font-bold text-slate-900">
                    Notice Board Seating Arrangement PDF
                  </h4>
                  <p className="text-xs text-slate-600 mt-0.5">
                    Multi-page PDF grouped by exam hall with roll numbers, names, and seat labels.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => generateNoticeBoardPDF(result)}
                  id="btn-download-notice-pdf"
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs rounded-lg transition-colors cursor-pointer inline-flex items-center gap-1.5 shrink-0"
                >
                  <Download className="w-4 h-4" />
                  <span>Download PDF</span>
                </button>
              </div>

              <div className="border border-slate-200 rounded-xl overflow-hidden text-xs">
                <div className="px-3 py-2.5 bg-slate-50 font-semibold text-slate-700 border-b border-slate-200 flex justify-between tabular-nums">
                  <span>Preview (first 15 rows)</span>
                  <span>{result.allocations.length} total candidates</span>
                </div>
                <div className="max-h-60 overflow-y-auto">
                  <table className="w-full text-left border-collapse">
                    <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                      <tr>
                        <th className="p-2.5 font-medium">Exam Hall</th>
                        <th className="p-2.5 font-medium">Seat No.</th>
                        <th className="p-2.5 font-medium">Roll Number</th>
                        <th className="p-2.5 font-medium">Candidate Name</th>
                        <th className="p-2.5 font-medium">Department</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-slate-800">
                      {result.allocations.slice(0, 15).map((a) => (
                        <tr key={a.id}>
                          <td className="p-2.5 font-semibold text-slate-900">{a.roomName}</td>
                          <td className="p-2.5 font-mono font-semibold text-blue-700 tabular-nums">{a.seatLabel}</td>
                          <td className="p-2.5 font-mono tabular-nums">{a.student.rollNo}</td>
                          <td className="p-2.5">{a.student.name}</td>
                          <td className="p-2.5 text-slate-500">{a.student.department}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {activeExportTab === 'invigilator_sheet' && (
            <div className="space-y-4">
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h4 className="text-sm font-bold text-slate-900">
                    Invigilator Attendance &amp; Signature Rosters
                  </h4>
                  <p className="text-xs text-slate-600 mt-0.5">
                    Each exam hall starts on its own page with present/absent checkboxes and signature lines.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => generateInvigilatorSheetPDF(result)}
                  id="btn-download-invigilator-pdf"
                  className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs rounded-lg transition-colors cursor-pointer inline-flex items-center gap-1.5 shrink-0"
                >
                  <Download className="w-4 h-4" />
                  <span>Download Rosters</span>
                </button>
              </div>
            </div>
          )}

          {activeExportTab === 'desk_slips' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h4 className="text-sm font-bold text-slate-900">Printable Desk Labels</h4>
                  <p className="text-xs text-slate-500">
                    Cut-out tags showing hall, seat label, roll number, and candidate name.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => window.print()}
                  id="btn-print-desk-tags"
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs rounded-lg transition-colors cursor-pointer inline-flex items-center gap-1.5 shrink-0"
                >
                  <Printer className="w-4 h-4" />
                  <span>Print Slips</span>
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 max-h-72 overflow-y-auto p-1">
                {result.allocations.slice(0, 12).map((alloc) => {
                  const colors = getDepartmentColor(alloc.student.department);
                  return (
                    <div
                      key={alloc.id}
                      className="p-3 bg-white border border-dashed border-slate-300 rounded-xl flex flex-col justify-between text-xs space-y-2"
                    >
                      <div className="flex items-center justify-between border-b border-slate-100 pb-1.5">
                        <span className="text-[10px] font-semibold text-slate-500 truncate">
                          {alloc.roomName}
                        </span>
                        <span className="text-xs font-mono font-bold text-blue-700 tabular-nums">
                          Seat {alloc.seatLabel}
                        </span>
                      </div>
                      <div>
                        <div className="text-[10px] text-slate-400">Roll Number</div>
                        <div className="font-mono font-bold text-sm text-slate-900 tabular-nums">
                          {alloc.student.rollNo}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] text-slate-400">Candidate</div>
                        <div className="font-semibold text-slate-800 truncate">
                          {alloc.student.name}
                        </div>
                      </div>
                      <div className="flex items-center justify-between pt-1.5 border-t border-slate-100 text-[10px]">
                        <span className={`font-semibold ${colors.text}`}>
                          {alloc.student.department.split(' ')[0]}
                        </span>
                        <span className="font-mono text-slate-500">{alloc.student.subjectCode}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {activeExportTab === 'raw_data' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="p-5 bg-slate-50 border border-slate-200 rounded-xl flex flex-col justify-between">
                  <div>
                    <div className="flex items-center gap-2 text-slate-900 font-bold text-sm mb-1">
                      <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
                      Excel Workbook (.xlsx)
                    </div>
                    <p className="text-xs text-slate-600">
                      Master allotment sheet, per-room sheets, and capacity summary.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => exportToExcel(result)}
                    id="btn-export-excel-file"
                    className="mt-4 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs rounded-lg transition-colors cursor-pointer inline-flex items-center justify-center gap-1.5"
                  >
                    <Download className="w-4 h-4" />
                    <span>Download Excel</span>
                  </button>
                </div>

                <div className="p-5 bg-slate-50 border border-slate-200 rounded-xl flex flex-col justify-between">
                  <div>
                    <div className="flex items-center gap-2 text-slate-900 font-bold text-sm mb-1">
                      <FileText className="w-4 h-4 text-slate-600" />
                      CSV Spreadsheet (.csv)
                    </div>
                    <p className="text-xs text-slate-600">
                      Universal format compatible with student information systems.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => exportToCSV(result)}
                    id="btn-export-csv-file"
                    className="mt-4 px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs rounded-lg transition-colors cursor-pointer inline-flex items-center justify-center gap-1.5"
                  >
                    <Download className="w-4 h-4" />
                    <span>Download CSV</span>
                  </button>
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleCopyTextRoster}
                  id="btn-copy-roster-clipboard"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
                >
                  {copiedNotification ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="w-3.5 h-3.5 text-slate-500" />
                  )}
                  <span>{copiedNotification ? 'Copied' : 'Copy TSV Table'}</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="pt-4 border-t border-slate-200 flex items-center justify-between text-xs text-slate-500 tabular-nums">
          <span>
            {result.allocations.length} seated · {result.unallocatedStudents.length} unallocated
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold rounded-lg transition-colors cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
