import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';

/**
 * Branded report exporters — every PDF/Excel document carries the
 * GSFC SmartPark identity: product name, GSFC University and the
 * official tagline "Intelligent Parking. Smarter Campus."
 */

const NAVY: [number, number, number] = [13, 34, 66];
const ACCENT: [number, number, number] = [47, 128, 237];

function pdfHeader(doc: jsPDF, title: string, subtitle?: string): number {
  const pageWidth = doc.internal.pageSize.getWidth();

  // Brand bar
  doc.setFillColor(...NAVY);
  doc.rect(0, 0, pageWidth, 26, 'F');

  // Logo badge
  doc.setFillColor(255, 255, 255);
  doc.roundedRect(12, 5, 16, 16, 3, 3, 'F');
  doc.setTextColor(...NAVY);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text('P', 17.2, 15.5);

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(13);
  doc.text('GSFC SmartPark', 33, 12);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.text('Intelligent Parking. Smarter Campus.', 33, 17.5);
  doc.text('GSFC University', 33, 21.5);

  // Title block
  doc.setTextColor(...NAVY);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text(title, 14, 38);
  if (subtitle) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(90, 100, 120);
    doc.text(subtitle, 14, 44);
  }

  // Accent rule
  doc.setDrawColor(...ACCENT);
  doc.setLineWidth(0.8);
  doc.line(14, 47, pageWidth - 14, 47);

  return 53;
}

function pdfFooter(doc: jsPDF) {
  const pages = doc.getNumberOfPages();
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    doc.setFontSize(7.5);
    doc.setTextColor(140, 150, 165);
    doc.text(
      `GSFC SmartPark | GSFC University — Intelligent Parking. Smarter Campus. · Generated ${new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}`,
      14,
      pageHeight - 8
    );
    doc.text(`Page ${i} of ${pages}`, pageWidth - 28, pageHeight - 8);
  }
}

export function exportPdf(
  title: string,
  subtitle: string,
  columns: string[],
  rows: (string | number)[][],
  fileName: string
) {
  const doc = new jsPDF({ orientation: columns.length > 6 ? 'landscape' : 'portrait', unit: 'mm', format: 'a4' });
  const startY = pdfHeader(doc, title, subtitle);

  autoTable(doc, {
    head: [columns],
    body: rows.map((r) => r.map((c) => String(c))),
    startY,
    styles: { fontSize: 8, cellPadding: 2.2, textColor: [40, 50, 70] },
    headStyles: { fillColor: NAVY, textColor: [255, 255, 255], fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [244, 247, 252] },
    margin: { left: 14, right: 14 },
  });

  pdfFooter(doc);
  doc.save(fileName);
}

export interface ReportRow {
  [key: string]: string | number | null | undefined;
}

export function exportTablePdf(
  title: string,
  subtitle: string,
  rows: ReportRow[],
  fileName: string
) {
  if (rows.length === 0) {
    exportPdf(title, subtitle, ['—'], [['No records']], fileName);
    return;
  }
  const columns = Object.keys(rows[0]);
  exportPdf(
    title,
    subtitle,
    columns,
    rows.map((r) => columns.map((c) => r[c] ?? '')),
    fileName
  );
}

export function exportXlsx(
  title: string,
  subtitle: string,
  rows: ReportRow[],
  fileName: string
) {
  const wb = XLSX.utils.book_new();

  const meta = [
    ['GSFC SmartPark | GSFC University'],
    ['Intelligent Parking. Smarter Campus.'],
    [title],
    [subtitle],
    [`Generated: ${new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}`],
    [],
  ];

  const body =
    rows.length > 0
      ? [Object.keys(rows[0]), ...rows.map((r) => Object.keys(rows[0]).map((k) => r[k] ?? ''))]
      : [['No records']];

  const ws = XLSX.utils.aoa_to_sheet([...meta, ...body]);
  ws['!cols'] = (body[0] ?? []).map(() => ({ wch: 22 }));
  XLSX.utils.book_append_sheet(wb, ws, 'Report');
  XLSX.writeFile(wb, fileName);
}
