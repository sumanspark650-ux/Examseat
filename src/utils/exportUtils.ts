import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import { AllotmentResult, Room } from '../types';
import { getDeskNumber, getSeatNumber } from './seatingAlgorithm';

export function exportToCSV(result: AllotmentResult, filename = 'exam_seating_allotment.csv') {
  if (!result.allocations.length) return;

  const headers = ['Room Name', 'Desk/Bench', 'Seat No.', 'Roll Number', 'Student Name', 'Department', 'Subject Code', 'Subject Name', 'Semester'];
  const rows = result.allocations.map(a => [
    `"${a.roomName}"`,
    `"${a.deskCode}"`,
    `"${a.seatLabel}"`,
    `"${a.student.rollNo}"`,
    `"${a.student.name}"`,
    `"${a.student.department}"`,
    `"${a.student.subjectCode}"`,
    `"${a.student.subjectName || ''}"`,
    `"${a.student.semester || ''}"`
  ]);

  const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
  const encodedUri = encodeURI(csvContent);
  const link = document.createElement('a');
  link.setAttribute('href', encodedUri);
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export function exportToExcel(result: AllotmentResult, filename = 'exam_seating_allotment.xlsx') {
  if (!result.allocations.length) return;

  const wb = XLSX.utils.book_new();

  // 1. Master Sheet
  const masterData = result.allocations.map(a => ({
    'Room Name': a.roomName,
    'Desk': a.deskCode,
    'Seat No.': a.seatLabel,
    'Roll Number': a.student.rollNo,
    'Student Name': a.student.name,
    'Department': a.student.department,
    'Subject Code': a.student.subjectCode,
    'Subject Name': a.student.subjectName || '',
    'Semester': a.student.semester || ''
  }));
  const wsMaster = XLSX.utils.json_to_sheet(masterData);
  XLSX.utils.book_append_sheet(wb, wsMaster, 'All Allotments');

  // 2. Room-wise Sheets
  const rooms = Array.from(new Set(result.allocations.map(a => a.roomName)));
  rooms.forEach(roomName => {
    const roomAllocs = result.allocations
      .filter(a => a.roomName === roomName)
      .map(a => ({
        'Desk': a.deskCode,
        'Seat No.': a.seatLabel,
        'Roll Number': a.student.rollNo,
        'Student Name': a.student.name,
        'Department': a.student.department,
        'Subject Code': a.student.subjectCode
      }));
    const cleanSheetName = roomName.replace(/[:\\/?*\[\]]/g, '').substring(0, 31);
    const wsRoom = XLSX.utils.json_to_sheet(roomAllocs);
    XLSX.utils.book_append_sheet(wb, wsRoom, cleanSheetName);
  });

  // 3. Summary Sheet
  const summaryData = result.roomSummaries.map(r => ({
    'Room Name': r.roomName,
    'Total Seats': r.totalSeats,
    'Usable Seats': r.usableSeats,
    'Students Allocated': r.allocatedCount,
    'Occupancy Rate': `${r.occupancyPercentage}%`
  }));
  const wsSummary = XLSX.utils.json_to_sheet(summaryData);
  XLSX.utils.book_append_sheet(wb, wsSummary, 'Room Summaries');

  XLSX.writeFile(wb, filename);
}

export function generateNoticeBoardPDF(result: AllotmentResult) {
  const doc = new jsPDF();
  const settings = result.settings;

  // Title
  doc.setFontSize(16);
  doc.text(settings.examTitle || 'EXAMINATION SEATING ARRANGEMENT', 105, 15, { align: 'center' });
  doc.setFontSize(10);
  doc.text(`Academic Session: ${settings.academicSession || '2026 Session'} | Date: ${settings.examDate} | Time: ${settings.examTime}`, 105, 22, { align: 'center' });
  doc.text(`Notice Board Master Seating Plan - Total Students Allocated: ${result.allocations.length}`, 105, 27, { align: 'center' });
  doc.line(14, 30, 196, 30);

  let currentY = 35;

  // Group by room
  const rooms = Array.from(new Set(result.allocations.map(a => a.roomName)));

  rooms.forEach((roomName, idx) => {
    if (idx > 0) {
      doc.addPage();
      currentY = 20;
    }

    const roomAllocs = result.allocations.filter(a => a.roomName === roomName);
    
    doc.setFontSize(13);
    doc.text(`Room: ${roomName} (${roomAllocs.length} Students)`, 14, currentY);
    currentY += 4;

    const tableData = roomAllocs.map((a, i) => [
      (i + 1).toString(),
      a.seatLabel,
      a.student.rollNo,
      a.student.name,
      a.student.department,
      a.student.subjectCode
    ]);

    autoTable(doc, {
      startY: currentY,
      head: [['#', 'Seat No.', 'Roll Number', 'Student Name', 'Department', 'Subject']],
      body: tableData,
      theme: 'grid',
      headStyles: { fillColor: [41, 72, 152], textColor: 255 },
      styles: { fontSize: 8.5, cellPadding: 2 },
      margin: { left: 14, right: 14 }
    });
  });

  doc.save(`Notice_Board_Seating_${settings.examDate || 'Arrangement'}.pdf`);
}

export function generateInvigilatorSheetPDF(result: AllotmentResult) {
  const doc = new jsPDF();
  const settings = result.settings;

  const rooms = Array.from(new Set(result.allocations.map(a => a.roomName)));

  rooms.forEach((roomName, idx) => {
    if (idx > 0) {
      doc.addPage();
    }

    const roomAllocs = result.allocations.filter(a => a.roomName === roomName);

    doc.setFontSize(14);
    doc.text('EXAMINATION ATTENDANCE & VERIFICATION ROSTER', 105, 14, { align: 'center' });
    doc.setFontSize(9);
    doc.text(`${settings.examTitle} | Date: ${settings.examDate} | Session: ${settings.examTime}`, 105, 20, { align: 'center' });
    doc.text(`Room: ${roomName} | Total Candidates: ${roomAllocs.length}`, 14, 27);
    doc.text(`Invigilator Signature: _______________________`, 130, 27);
    doc.line(14, 30, 196, 30);

    const tableData = roomAllocs.map((a, i) => [
      (i + 1).toString(),
      a.seatLabel,
      a.student.rollNo,
      a.student.name,
      a.student.subjectCode,
      '[  ] Present  [  ] Absent',
      '________________'
    ]);

    autoTable(doc, {
      startY: 33,
      head: [['#', 'Seat No.', 'Roll No', 'Candidate Name', 'Subject', 'Attendance Status', 'Candidate Signature']],
      body: tableData,
      theme: 'grid',
      headStyles: { fillColor: [50, 50, 50], textColor: 255 },
      styles: { fontSize: 8, cellPadding: 2.5 },
      columnStyles: {
        5: { cellWidth: 36 },
        6: { cellWidth: 36 }
      },
      margin: { left: 14, right: 14 }
    });
  });

  doc.save(`Invigilator_Attendance_Rosters.pdf`);
}

interface DeptRgbPalette {
  badge: [number, number, number];
  softBg: [number, number, number];
  border: [number, number, number];
  text: [number, number, number];
  hexBadge: string;
}

const DEPT_RGB_PALETTE: DeptRgbPalette[] = [
  { badge: [37, 99, 235], softBg: [239, 246, 255], border: [147, 197, 253], text: [29, 78, 216], hexBadge: '#2563eb' },
  { badge: [5, 150, 105], softBg: [236, 253, 245], border: [110, 231, 183], text: [4, 120, 87], hexBadge: '#059669' },
  { badge: [217, 119, 6], softBg: [255, 251, 235], border: [252, 211, 77], text: [180, 83, 9], hexBadge: '#d97706' },
  { badge: [147, 51, 234], softBg: [250, 245, 255], border: [216, 180, 254], text: [126, 34, 206], hexBadge: '#9333ea' },
  { badge: [225, 29, 72], softBg: [255, 241, 242], border: [253, 164, 175], text: [190, 18, 60], hexBadge: '#e11d48' },
  { badge: [8, 145, 178], softBg: [236, 254, 255], border: [103, 232, 249], text: [14, 116, 144], hexBadge: '#0891b2' },
  { badge: [79, 70, 229], softBg: [238, 242, 255], border: [165, 180, 252], text: [67, 56, 202], hexBadge: '#4f46e5' },
  { badge: [13, 148, 136], softBg: [240, 253, 250], border: [94, 234, 212], text: [15, 118, 110], hexBadge: '#0d9488' },
  { badge: [234, 88, 12], softBg: [255, 247, 237], border: [253, 186, 116], text: [194, 65, 12], hexBadge: '#ea580c' },
];

function getDeptRgb(department: string): DeptRgbPalette {
  const hash = (department || 'General').split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  return DEPT_RGB_PALETTE[hash % DEPT_RGB_PALETTE.length];
}

function safeFileSlug(name: string): string {
  return name.replace(/[^a-zA-Z0-9_-]+/g, '_').replace(/^_+|_+$/g, '') || 'Seating_Map';
}

function truncatePdfText(doc: jsPDF, text: string, maxWidth: number): string {
  if (!text) return '';
  if (doc.getTextWidth(text) <= maxWidth) return text;
  let trimmed = text;
  while (trimmed.length > 1 && doc.getTextWidth(`${trimmed}…`) > maxWidth) {
    trimmed = trimmed.slice(0, -1);
  }
  return trimmed.length > 1 ? `${trimmed}…` : trimmed;
}

function truncateCanvasText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (!text) return '';
  if (ctx.measureText(text).width <= maxWidth) return text;
  let trimmed = text;
  while (trimmed.length > 1 && ctx.measureText(`${trimmed}…`).width > maxWidth) {
    trimmed = trimmed.slice(0, -1);
  }
  return trimmed.length > 1 ? `${trimmed}…` : trimmed;
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

export function generateSeatingMapPDF(
  result: AllotmentResult,
  rooms: Room[],
  roomIdFilter?: string
) {
  const targetRooms = roomIdFilter
    ? rooms.filter((r) => r.id === roomIdFilter)
    : rooms.filter((r) => result.allocations.some((a) => a.roomId === r.id) || rooms.length === 1);

  const renderRooms = targetRooms.length > 0 ? targetRooms : rooms;
  if (renderRooms.length === 0) return;

  const settings = result.settings;
  const maxCols = Math.max(...renderRooms.map((r) => Math.max(1, r.cols)));
  const maxTotalSeatCols = Math.max(
    ...renderRooms.map((r) => Math.max(1, r.cols) * Math.max(1, r.seatsPerDesk))
  );
  const useA3 = maxCols >= 6 || maxTotalSeatCols >= 15;
  const pageFormat: 'a3' | 'a4' = useA3 ? 'a3' : 'a4';

  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: pageFormat,
  });

  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const marginX = 10;
  const headerH = 19;

  renderRooms.forEach((room, roomIdx) => {
    if (roomIdx > 0) {
      doc.addPage(pageFormat, 'landscape');
    }

    const roomAllocs = result.allocations.filter((a) => a.roomId === room.id);
    const allocMap = new Map(roomAllocs.map((a) => [`${a.row}_${a.col}_${a.seatIndex}`, a]));
    const blockedSet = new Set(room.blockedSeats.map((b) => `${b.row}_${b.col}_${b.seatIndex}`));
    const summary = result.roomSummaries.find((s) => s.roomId === room.id);
    const totalUsable =
      summary?.usableSeats ??
      Math.max(0, room.rows * room.cols * room.seatsPerDesk - room.blockedSeats.length);

    // Subtle page backdrop tint
    doc.setFillColor(248, 250, 252);
    doc.rect(0, 0, pageW, pageH, 'F');

    // Top dark header strip
    doc.setFillColor(15, 23, 42);
    doc.roundedRect(marginX, 8, pageW - marginX * 2, headerH, 2.5, 2.5, 'F');

    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(useA3 ? 13 : 11.5);
    doc.text(
      truncatePdfText(doc, settings.examTitle || 'Exam Seat Allotment Map', pageW * 0.56),
      marginX + 5,
      15.5
    );

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(useA3 ? 8.5 : 7.5);
    doc.setTextColor(203, 213, 225);
    const subParts = [
      room.name,
      room.building,
      room.floor,
      `${room.rows} rows x ${room.cols} cols`,
      room.invigilatorName ? `Invigilator: ${room.invigilatorName}` : null,
    ].filter(Boolean);
    doc.text(
      truncatePdfText(doc, subParts.join('  |  '), pageW * 0.65),
      marginX + 5,
      22
    );

    // Right side stats inside header
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(useA3 ? 10 : 9);
    doc.setTextColor(110, 231, 183);
    doc.text(
      `${roomAllocs.length} / ${totalUsable} Seats Allotted`,
      pageW - marginX - 5,
      15.5,
      { align: 'right' }
    );
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(useA3 ? 8 : 7.2);
    doc.setTextColor(203, 213, 225);
    doc.text(
      [settings.examDate, settings.examTime].filter(Boolean).join('  |  '),
      pageW - marginX - 5,
      22,
      { align: 'right' }
    );

    // Front Blackboard / Invigilator Podium banner
    const podiumW = Math.min(pageW * 0.44, 150);
    const podiumX = (pageW - podiumW) / 2;
    const podiumY = 30.5;
    doc.setFillColor(30, 41, 59);
    doc.setDrawColor(51, 65, 85);
    doc.setLineWidth(0.35);
    doc.roundedRect(podiumX, podiumY, podiumW, 8.5, 2, 2, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.8);
    doc.setTextColor(52, 211, 153);
    doc.text('FRONT - BLACKBOARD / INVIGILATOR PODIUM', pageW / 2, podiumY + 5.5, {
      align: 'center',
    });

    // Grid container geometry
    const gridTop = 43;
    const footerReserve = 19;
    const gridW = pageW - marginX * 2;
    const gridH = pageH - gridTop - footerReserve;

    const cols = Math.max(1, room.cols);
    const rows = Math.max(1, room.rows);
    const seatsPerDesk = Math.max(1, room.seatsPerDesk);

    const deskGapX = cols >= 6 ? 2.2 : 3.2;
    const deskGapY = rows >= 7 ? 2.0 : 2.8;
    const deskW = (gridW - deskGapX * (cols - 1)) / cols;
    const deskH = (gridH - deskGapY * (rows - 1)) / rows;
    const deskHeaderH = Math.min(5.2, Math.max(3.8, deskH * 0.18));
    const deskPad = 1.2;
    const seatGap = 1.0;
    const innerW = deskW - deskPad * 2;
    const seatW = (innerW - seatGap * (seatsPerDesk - 1)) / seatsPerDesk;
    const seatH = Math.max(6, deskH - deskHeaderH - deskPad * 1.4);

    // Dynamic font sizing scaled cleanly to cell width/height
    const seatNumFs = Math.max(5.0, Math.min(8.0, seatW * 0.34, seatH * 0.25));
    const rollFs = Math.max(4.6, Math.min(7.5, seatW * 0.26, seatH * 0.24));
    const nameFs = Math.max(4.0, Math.min(6.4, seatW * 0.22, seatH * 0.19));
    const subFs = Math.max(3.8, Math.min(5.6, seatW * 0.2, seatH * 0.16));

    const deptCounts: Record<string, number> = {};

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const dx = marginX + c * (deskW + deskGapX);
        const dy = gridTop + r * (deskH + deskGapY);
        const deskNum = getDeskNumber(room, r, c);

        // Desk frame
        doc.setFillColor(241, 245, 249);
        doc.setDrawColor(148, 163, 184);
        doc.setLineWidth(0.32);
        doc.roundedRect(dx, dy, deskW, deskH, 1.6, 1.6, 'FD');

        // Desk header
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(Math.max(4.6, Math.min(6.8, deskHeaderH * 1.25)));
        doc.setTextColor(30, 41, 59);
        doc.text(`Desk ${deskNum}`, dx + 1.6, dy + deskHeaderH - 1.1);

        doc.setFont('helvetica', 'normal');
        doc.setTextColor(100, 116, 139);
        doc.text(`R${r + 1}C${c + 1}`, dx + deskW - 1.6, dy + deskHeaderH - 1.1, {
          align: 'right',
        });

        doc.setDrawColor(203, 213, 225);
        doc.setLineWidth(0.2);
        doc.line(dx + 1.2, dy + deskHeaderH, dx + deskW - 1.2, dy + deskHeaderH);

        for (let s = 0; s < seatsPerDesk; s++) {
          const sx = dx + deskPad + s * (seatW + seatGap);
          const sy = dy + deskHeaderH + 0.7;
          const seatNum = getSeatNumber(room, r, c, s);
          const key = `${r}_${c}_${s}`;
          const isBlocked = blockedSet.has(key);
          const alloc = allocMap.get(key);

          if (isBlocked) {
            doc.setFillColor(255, 228, 230);
            doc.setDrawColor(244, 63, 94);
            doc.setLineWidth(0.25);
            doc.roundedRect(sx, sy, seatW, seatH, 1.0, 1.0, 'FD');
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(seatNumFs);
            doc.setTextColor(190, 18, 60);
            doc.text(`#${seatNum}`, sx + seatW / 2, sy + seatH * 0.45, { align: 'center' });
            doc.setFont('helvetica', 'normal');
            doc.setFontSize(Math.max(3.6, nameFs));
            doc.text('Blocked', sx + seatW / 2, sy + seatH * 0.72, { align: 'center' });
            continue;
          }

          if (!alloc) {
            doc.setFillColor(255, 255, 255);
            doc.setDrawColor(203, 213, 225);
            doc.setLineWidth(0.22);
            doc.roundedRect(sx, sy, seatW, seatH, 1.0, 1.0, 'FD');
            doc.setFont('helvetica', 'normal');
            doc.setFontSize(seatNumFs);
            doc.setTextColor(148, 163, 184);
            doc.text(`#${seatNum}`, sx + seatW / 2, sy + seatH * 0.45, { align: 'center' });
            doc.setFontSize(Math.max(3.6, nameFs));
            doc.text('Empty', sx + seatW / 2, sy + seatH * 0.72, { align: 'center' });
            continue;
          }

          deptCounts[alloc.student.department] =
            (deptCounts[alloc.student.department] || 0) + 1;
          const colors = getDeptRgb(alloc.student.department);

          doc.setFillColor(colors.softBg[0], colors.softBg[1], colors.softBg[2]);
          doc.setDrawColor(colors.border[0], colors.border[1], colors.border[2]);
          doc.setLineWidth(0.28);
          doc.roundedRect(sx, sy, seatW, seatH, 1.0, 1.0, 'FD');

          // Top thin dept accent bar
          doc.setFillColor(colors.badge[0], colors.badge[1], colors.badge[2]);
          doc.rect(sx + 0.3, sy + 0.25, Math.max(1, seatW - 0.6), Math.min(1.1, seatH * 0.08), 'F');

          const textPadX = 1.0;
          const textMaxW = Math.max(4, seatW - textPadX * 2);

          // Row 1: Seat # (left) + Dept short tag (right when wide enough)
          const row1Y = sy + Math.max(2.9, seatH * 0.28);
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(seatNumFs);
          doc.setTextColor(5, 120, 85);
          doc.text(`#${seatNum}`, sx + textPadX, row1Y);

          if (seatW >= 18) {
            const deptShort = alloc.student.department.split(/[\s(]/)[0] || alloc.student.department;
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(Math.max(3.4, subFs * 0.92));
            doc.setTextColor(colors.text[0], colors.text[1], colors.text[2]);
            doc.text(
              truncatePdfText(doc, deptShort, textMaxW * 0.58),
              sx + seatW - textPadX,
              row1Y,
              { align: 'right' }
            );
          }

          // Row 2: Roll Number
          const row2Y = sy + Math.max(5.5, seatH * 0.52);
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(rollFs);
          doc.setTextColor(15, 23, 42);
          doc.text(truncatePdfText(doc, alloc.student.rollNo, textMaxW), sx + textPadX, row2Y);

          // Row 3: Student Name
          if (seatH >= 13) {
            const row3Y = sy + seatH * 0.72;
            doc.setFont('helvetica', 'normal');
            doc.setFontSize(nameFs);
            doc.setTextColor(51, 65, 85);
            doc.text(truncatePdfText(doc, alloc.student.name, textMaxW), sx + textPadX, row3Y);
          }

          // Row 4: Subject Code
          if (seatH >= 17) {
            const row4Y = sy + seatH * 0.89;
            doc.setFont('helvetica', 'normal');
            doc.setFontSize(subFs);
            doc.setTextColor(100, 116, 139);
            doc.text(truncatePdfText(doc, alloc.student.subjectCode, textMaxW), sx + textPadX, row4Y);
          }
        }
      }
    }

    // Bottom Legend + Signature Strip
    const footerY = pageH - 13.5;
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.25);
    doc.line(marginX, footerY - 3, pageW - marginX, footerY - 3);

    let lx = marginX;
    const maxLegendX = pageW - 95;
    doc.setFontSize(6.6);
    Object.entries(deptCounts).forEach(([dept, count]) => {
      const label = `${dept} (${count})`;
      const itemW = doc.getTextWidth(label) + 7.5;
      if (lx + itemW > maxLegendX) return;
      const c = getDeptRgb(dept);
      doc.setFillColor(c.badge[0], c.badge[1], c.badge[2]);
      doc.roundedRect(lx, footerY - 1.2, 2.8, 2.8, 0.5, 0.5, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(51, 65, 85);
      doc.text(label, lx + 3.8, footerY + 1.1);
      lx += itemW;
    });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.8);
    doc.setTextColor(71, 85, 105);
    doc.text(
      `Invigilator Sign: _____________________   Page ${roomIdx + 1} of ${renderRooms.length}`,
      pageW - marginX,
      footerY + 1.1,
      { align: 'right' }
    );
  });

  const fileLabel =
    renderRooms.length === 1
      ? `${safeFileSlug(renderRooms[0].name)}_Seating_Map.pdf`
      : `All_Halls_Seating_Map_${settings.examDate || 'Plan'}.pdf`;

  doc.save(fileLabel);
}

export function downloadSeatingMapPNG(result: AllotmentResult, room: Room) {
  const cols = Math.max(1, room.cols);
  const rows = Math.max(1, room.rows);
  const seatsPerDesk = Math.max(1, room.seatsPerDesk);

  const seatW = seatsPerDesk === 1 ? 148 : seatsPerDesk === 2 ? 124 : 110;
  const seatH = 88;
  const seatGap = 8;
  const deskPad = 12;
  const deskHeaderH = 26;
  const deskW = deskPad * 2 + seatsPerDesk * seatW + (seatsPerDesk - 1) * seatGap;
  const deskH = deskHeaderH + deskPad + seatH + 8;
  const deskGapX = 16;
  const deskGapY = 16;
  const padX = 32;
  const headerH = 92;
  const podiumH = 56;
  const footerH = 60;

  const gridW = cols * deskW + (cols - 1) * deskGapX;
  const gridH = rows * deskH + (rows - 1) * deskGapY;
  const width = Math.max(960, gridW + padX * 2);
  const height = headerH + podiumH + gridH + footerH + 36;
  const gridStartX = (width - gridW) / 2;
  const gridStartY = headerH + podiumH + 10;

  const scale = 2;
  const canvas = document.createElement('canvas');
  canvas.width = Math.min(8192, Math.floor(width * scale));
  canvas.height = Math.min(8192, Math.floor(height * scale));
  const actualScale = Math.min(canvas.width / width, canvas.height / height);
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.setTransform(actualScale, 0, 0, actualScale, 0, 0);

  // Dark slate floor map backdrop (matches RoomVisualizer)
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, width, height);

  const roomAllocs = result.allocations.filter((a) => a.roomId === room.id);
  const allocMap = new Map(roomAllocs.map((a) => [`${a.row}_${a.col}_${a.seatIndex}`, a]));
  const blockedSet = new Set(room.blockedSeats.map((b) => `${b.row}_${b.col}_${b.seatIndex}`));
  const summary = result.roomSummaries.find((s) => s.roomId === room.id);
  const totalUsable =
    summary?.usableSeats ??
    Math.max(0, rows * cols * seatsPerDesk - room.blockedSeats.length);
  const settings = result.settings;

  // Header strip
  ctx.fillStyle = '#1e293b';
  drawRoundedRectPath(ctx, padX, 20, width - padX * 2, 60, 12);
  ctx.fill();
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 20px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(
    truncateCanvasText(ctx, settings.examTitle || 'Exam Seat Allotment Map', width * 0.6),
    padX + 20,
    47
  );

  ctx.fillStyle = '#94a3b8';
  ctx.font = '13px "Plus Jakarta Sans", system-ui, sans-serif';
  const metaParts = [
    room.name,
    room.building,
    room.floor,
    `${rows} rows × ${cols} columns`,
    room.invigilatorName ? `Invigilator: ${room.invigilatorName}` : null,
  ].filter(Boolean);
  ctx.fillText(
    truncateCanvasText(ctx, metaParts.join(' · '), width * 0.65),
    padX + 20,
    68
  );

  ctx.textAlign = 'right';
  ctx.fillStyle = '#34d399';
  ctx.font = 'bold 16px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(`${roomAllocs.length} / ${totalUsable} Seats Allotted`, width - padX - 20, 47);

  ctx.fillStyle = '#cbd5e1';
  ctx.font = '12px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(
    [settings.examDate, settings.examTime].filter(Boolean).join(' · '),
    width - padX - 20,
    68
  );
  ctx.textAlign = 'left';

  // Podium banner
  const podiumW = Math.min(540, width * 0.52);
  const podiumX = (width - podiumW) / 2;
  ctx.fillStyle = '#1e293b';
  drawRoundedRectPath(ctx, podiumX, headerH + 6, podiumW, 38, 10);
  ctx.fill();
  ctx.strokeStyle = '#334155';
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.fillStyle = '#34d399';
  ctx.font = 'bold 13px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('Front · Blackboard / Invigilator Podium', width / 2, headerH + 29);
  ctx.textAlign = 'left';

  const deptCounts: Record<string, number> = {};

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const dx = gridStartX + c * (deskW + deskGapX);
      const dy = gridStartY + r * (deskH + deskGapY);
      const deskNum = getDeskNumber(room, r, c);

      // Desk card
      ctx.fillStyle = '#1e293b';
      drawRoundedRectPath(ctx, dx, dy, deskW, deskH, 10);
      ctx.fill();
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.fillStyle = '#cbd5e1';
      ctx.font = 'bold 11px "JetBrains Mono", monospace';
      ctx.fillText(`Desk ${deskNum}`, dx + deskPad, dy + 17);

      ctx.textAlign = 'right';
      ctx.fillStyle = '#64748b';
      ctx.font = '10px "JetBrains Mono", monospace';
      ctx.fillText(`R${r + 1}C${c + 1}`, dx + deskW - deskPad, dy + 17);
      ctx.textAlign = 'left';

      ctx.strokeStyle = 'rgba(51, 65, 85, 0.8)';
      ctx.beginPath();
      ctx.moveTo(dx + deskPad, dy + deskHeaderH - 2);
      ctx.lineTo(dx + deskW - deskPad, dy + deskHeaderH - 2);
      ctx.stroke();

      for (let s = 0; s < seatsPerDesk; s++) {
        const sx = dx + deskPad + s * (seatW + seatGap);
        const sy = dy + deskHeaderH + 4;
        const seatNum = getSeatNumber(room, r, c, s);
        const key = `${r}_${c}_${s}`;
        const isBlocked = blockedSet.has(key);
        const alloc = allocMap.get(key);

        if (isBlocked) {
          ctx.fillStyle = 'rgba(136, 19, 55, 0.35)';
          drawRoundedRectPath(ctx, sx, sy, seatW, seatH, 8);
          ctx.fill();
          ctx.strokeStyle = 'rgba(225, 29, 72, 0.65)';
          ctx.stroke();
          ctx.textAlign = 'center';
          ctx.fillStyle = '#fda4af';
          ctx.font = 'bold 11px "JetBrains Mono", monospace';
          ctx.fillText(`Seat ${seatNum}`, sx + seatW / 2, sy + seatH / 2 - 4);
          ctx.fillStyle = '#fb7185';
          ctx.font = '10px "Plus Jakarta Sans", system-ui, sans-serif';
          ctx.fillText('Blocked', sx + seatW / 2, sy + seatH / 2 + 13);
          ctx.textAlign = 'left';
          continue;
        }

        if (!alloc) {
          ctx.fillStyle = 'rgba(15, 23, 42, 0.55)';
          drawRoundedRectPath(ctx, sx, sy, seatW, seatH, 8);
          ctx.fill();
          ctx.setLineDash([4, 3]);
          ctx.strokeStyle = '#334155';
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.textAlign = 'center';
          ctx.fillStyle = '#64748b';
          ctx.font = '11px "JetBrains Mono", monospace';
          ctx.fillText(`Seat ${seatNum}`, sx + seatW / 2, sy + seatH / 2 - 4);
          ctx.font = '10px "Plus Jakarta Sans", system-ui, sans-serif';
          ctx.fillText('Empty', sx + seatW / 2, sy + seatH / 2 + 13);
          ctx.textAlign = 'left';
          continue;
        }

        deptCounts[alloc.student.department] =
          (deptCounts[alloc.student.department] || 0) + 1;
        const colors = getDeptRgb(alloc.student.department);

        ctx.fillStyle = '#0f172a';
        drawRoundedRectPath(ctx, sx, sy, seatW, seatH, 8);
        ctx.fill();
        ctx.strokeStyle = '#334155';
        ctx.stroke();

        // Seat number
        ctx.fillStyle = '#34d399';
        ctx.font = 'bold 11px "JetBrains Mono", monospace';
        ctx.fillText(`#${seatNum}`, sx + 8, sy + 18);

        // Dept badge
        const deptShort = (alloc.student.department.split(/[\s(]/)[0] || alloc.student.department).slice(0, 8);
        ctx.font = 'bold 9px "Plus Jakarta Sans", system-ui, sans-serif';
        const pillW = Math.min(seatW - 44, ctx.measureText(deptShort).width + 10);
        const pillX = sx + seatW - 8 - pillW;
        ctx.fillStyle = colors.hexBadge;
        drawRoundedRectPath(ctx, pillX, sy + 7, pillW, 15, 4);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.textAlign = 'center';
        ctx.fillText(truncateCanvasText(ctx, deptShort, pillW - 6), pillX + pillW / 2, sy + 17.5);
        ctx.textAlign = 'left';

        // Roll number
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 12px "JetBrains Mono", monospace';
        ctx.fillText(truncateCanvasText(ctx, alloc.student.rollNo, seatW - 16), sx + 8, sy + 40);

        // Student name
        ctx.fillStyle = '#cbd5e1';
        ctx.font = '11px "Plus Jakarta Sans", system-ui, sans-serif';
        ctx.fillText(truncateCanvasText(ctx, alloc.student.name, seatW - 16), sx + 8, sy + 58);

        // Subject code
        ctx.fillStyle = '#64748b';
        ctx.font = '10px "JetBrains Mono", monospace';
        ctx.fillText(truncateCanvasText(ctx, alloc.student.subjectCode, seatW - 16), sx + 8, sy + 75);
      }
    }
  }

  // Footer department legend
  const footerY = gridStartY + gridH + 34;
  ctx.strokeStyle = '#1e293b';
  ctx.beginPath();
  ctx.moveTo(padX, footerY - 18);
  ctx.lineTo(width - padX, footerY - 18);
  ctx.stroke();

  let lx = padX;
  ctx.font = 'bold 12px "Plus Jakarta Sans", system-ui, sans-serif';
  Object.entries(deptCounts).forEach(([dept, count]) => {
    const label = `${dept} (${count})`;
    const itemW = ctx.measureText(label).width + 32;
    if (lx + itemW > width - padX) return;
    const c = getDeptRgb(dept);
    ctx.fillStyle = c.hexBadge;
    drawRoundedRectPath(ctx, lx, footerY - 9, 12, 12, 3);
    ctx.fill();
    ctx.fillStyle = '#cbd5e1';
    ctx.fillText(label, lx + 18, footerY + 1);
    lx += itemW;
  });

  const url = canvas.toDataURL('image/png');
  const link = document.createElement('a');
  link.href = url;
  link.download = `${safeFileSlug(room.name)}_Seating_Map.png`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}


