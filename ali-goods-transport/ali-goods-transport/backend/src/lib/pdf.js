import PDFDocument from 'pdfkit';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { formatPKR } from './accounting.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const NAVY = '#0f223d';
const SLATE = '#475569';
const LIGHT_BG = '#f8fafc';
const BORDER = '#cbd5e1';
const GREEN = '#15803d';
const RED = '#b91c1c';

function renderHeader(doc, company, title, metaRows = []) {
  // Navy top banner
  doc.rect(0, 0, doc.page.width, 95).fill(NAVY);

  // Optional logo
  let textX = 40;
  if (company?.logoPath) {
    const absLogo = path.resolve(__dirname, '../..', company.logoPath.replace(/^\//, ''));
    if (fs.existsSync(absLogo)) {
      try {
        doc.image(absLogo, 40, 18, { fit: [58, 58] });
        textX = 110;
      } catch {
        // Ignore invalid image format
      }
    }
  }

  doc
    .fillColor('#ffffff')
    .font('Helvetica-Bold')
    .fontSize(20)
    .text(company?.companyName || 'ALI GOODS TRANSPORT', textX, 22);

  doc
    .font('Helvetica')
    .fontSize(9.5)
    .fillColor('#cbd5e1')
    .text(company?.address || 'Truck Stand, Karachi, Pakistan', textX, 48)
    .text(`Phone: ${company?.phone || '+92-300-1234567'}${company?.email ? `  |  Email: ${company.email}` : ''}`, textX, 62);

  // Right title badge
  doc
    .font('Helvetica-Bold')
    .fontSize(13)
    .fillColor('#ffffff')
    .text(title.toUpperCase(), 350, 24, { width: 205, align: 'right' });

  let metaY = 44;
  doc.font('Helvetica').fontSize(9).fillColor('#e2e8f0');
  for (const row of metaRows) {
    doc.text(`${row.label}: ${row.value}`, 350, metaY, { width: 205, align: 'right' });
    metaY += 13;
  }

  doc.y = 112;
  doc.fillColor('#0f172a');
}

function renderKeyValueBox(doc, title, pairs, startY) {
  const boxHeight = Math.ceil(pairs.length / 2) * 20 + 32;
  doc.roundedRect(40, startY, 515, boxHeight, 4).fillAndStroke(LIGHT_BG, BORDER);

  doc
    .font('Helvetica-Bold')
    .fontSize(10)
    .fillColor(NAVY)
    .text(title, 52, startY + 10);

  let y = startY + 28;
  for (let i = 0; i < pairs.length; i += 2) {
    const left = pairs[i];
    const right = pairs[i + 1];

    if (left) {
      doc.font('Helvetica-Bold').fontSize(9).fillColor(SLATE).text(`${left.label}:`, 52, y);
      doc.font('Helvetica').fillColor('#0f172a').text(String(left.value ?? '-'), 145, y, { width: 145 });
    }
    if (right) {
      doc.font('Helvetica-Bold').fontSize(9).fillColor(SLATE).text(`${right.label}:`, 305, y);
      doc.font('Helvetica').fillColor('#0f172a').text(String(right.value ?? '-'), 395, y, { width: 150 });
    }
    y += 18;
  }

  return startY + boxHeight + 14;
}

function renderTable(doc, columns, rows, startY) {
  let y = startY;
  const tableWidth = 515;

  const drawHeader = (headerY) => {
    doc.rect(40, headerY, tableWidth, 24).fill(NAVY);
    let x = 46;
    doc.font('Helvetica-Bold').fontSize(9).fillColor('#ffffff');
    for (const col of columns) {
      doc.text(col.label, x, headerY + 7, {
        width: col.width - 8,
        align: col.align || 'left',
      });
      x += col.width;
    }
    return headerY + 24;
  };

  y = drawHeader(y);

  rows.forEach((row, idx) => {
    if (y > doc.page.height - 110) {
      doc.addPage();
      y = 40;
      y = drawHeader(y);
    }

    const rowHeight = 22;
    if (idx % 2 === 1) {
      doc.rect(40, y, tableWidth, rowHeight).fill('#f8fafc');
    }
    doc
      .moveTo(40, y + rowHeight)
      .lineTo(40 + tableWidth, y + rowHeight)
      .strokeColor('#e2e8f0')
      .lineWidth(0.5)
      .stroke();

    let x = 46;
    doc.font('Helvetica').fontSize(8.8).fillColor('#0f172a');
    for (const col of columns) {
      const val = row[col.key] ?? '';
      doc.text(String(val), x, y + 6, {
        width: col.width - 8,
        align: col.align || 'left',
        ellipsis: true,
      });
      x += col.width;
    }
    y += rowHeight;
  });

  return y + 12;
}

function renderSignatureFooter(doc, note = 'System Generated Official Document') {
  const y = Math.max(doc.y + 24, doc.page.height - 105);
  if (y > doc.page.height - 70) {
    doc.addPage();
  }
  const sigY = doc.page.height - 95;
  doc
    .moveTo(40, sigY)
    .lineTo(200, sigY)
    .strokeColor('#64748b')
    .lineWidth(0.8)
    .stroke();
  doc.font('Helvetica').fontSize(8.5).fillColor(SLATE).text('Prepared By (Accounts Dept)', 40, sigY + 6);

  doc
    .moveTo(395, sigY)
    .lineTo(555, sigY)
    .strokeColor('#64748b')
    .lineWidth(0.8)
    .stroke();
  doc.font('Helvetica-Bold').fontSize(8.5).fillColor(NAVY).text('Authorized Signature', 395, sigY + 6, {
    width: 160,
    align: 'center',
  });

  doc
    .font('Helvetica')
    .fontSize(7.5)
    .fillColor('#94a3b8')
    .text(`${note}  •  Generated on ${new Date().toLocaleString('en-PK')}`, 40, doc.page.height - 38, {
      width: 515,
      align: 'center',
    });
}

export function buildInvoicePDFBuffer({ invoice, company }) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 40 });
    const chunks = [];
    doc.on('data', (c) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const meta = invoice.metadataJson ? JSON.parse(invoice.metadataJson) : {};
    const typeTitles = {
      LABOUR: 'Labour Salary Invoice',
      VEHICLE: 'Vehicle Expense Invoice',
      COMPANY_MONTHLY: 'Company Expense Invoice',
      MONTHLY_REPORT: 'Monthly Transport Report',
    };

    renderHeader(doc, company, typeTitles[invoice.invoiceType] || 'Official Invoice', [
      { label: 'Invoice #', value: invoice.invoiceNumber },
      { label: 'Issue Date', value: invoice.issueDate },
      { label: 'Billing Period', value: invoice.billingPeriod },
    ]);

    let y = 112;

    if (invoice.invoiceType === 'LABOUR') {
      y = renderKeyValueBox(
        doc,
        'Labour Member Details',
        [
          { label: 'Labour Name', value: meta.labourName || invoice.entityName },
          { label: 'Labour ID', value: meta.labourCode || '-' },
          { label: 'Designation', value: meta.designation || '-' },
          { label: 'CNIC', value: meta.cnicNumber || '-' },
          { label: 'Present Days', value: `${meta.presentDays ?? 0} / ${meta.totalDaysInMonth ?? 30}` },
          { label: 'Absent / Leave', value: `${meta.absentDays ?? 0} Absent / ${meta.leaveDays ?? 0} Leave` },
        ],
        y
      );
    } else if (invoice.invoiceType === 'VEHICLE') {
      y = renderKeyValueBox(
        doc,
        'Vehicle Summary',
        [
          { label: 'Registration #', value: meta.registrationNumber || invoice.entityName },
          { label: 'Vehicle Name', value: meta.vehicleName || '-' },
          { label: 'Make / Model', value: `${meta.make || '-'} ${meta.model || ''}`.trim() },
          { label: 'Driver Name', value: meta.driverName || '-' },
          { label: 'Total KM', value: `${Number(meta.totalKm || 0).toLocaleString()} KM` },
          { label: 'Period', value: invoice.billingPeriod },
        ],
        y
      );
    } else {
      y = renderKeyValueBox(
        doc,
        'Billing Summary',
        [
          { label: 'Entity', value: invoice.entityName || company?.companyName || 'ALI GOODS TRANSPORT' },
          { label: 'Billing Period', value: invoice.billingPeriod },
          { label: 'Status', value: invoice.status },
          { label: 'Currency', value: company?.currency || 'PKR' },
        ],
        y
      );
    }

    const tableRows = (invoice.items || []).map((item, idx) => ({
      sn: idx + 1,
      description: item.description,
      category: item.category || '-',
      qty: item.quantity,
      unit: formatPKR(item.unitAmount),
      total: formatPKR(item.totalAmount),
    }));

    y = renderTable(
      doc,
      [
        { key: 'sn', label: '#', width: 28 },
        { key: 'description', label: 'Description', width: 207 },
        { key: 'category', label: 'Category', width: 95 },
        { key: 'qty', label: 'Qty', width: 35, align: 'right' },
        { key: 'unit', label: 'Rate', width: 75, align: 'right' },
        { key: 'total', label: 'Amount', width: 75, align: 'right' },
      ],
      tableRows,
      y
    );

    // Totals box
    const totalsY = Math.min(y + 6, doc.page.height - 190);
    doc.roundedRect(320, totalsY, 235, 76, 4).fillAndStroke(LIGHT_BG, BORDER);

    doc.font('Helvetica').fontSize(9.5).fillColor(SLATE);
    doc.text('Subtotal:', 332, totalsY + 12);
    doc.text(formatPKR(invoice.subtotal), 430, totalsY + 12, { width: 115, align: 'right' });

    doc.text('Deductions / Advances:', 332, totalsY + 30);
    doc.fillColor(RED).text(`- ${formatPKR(invoice.deductions)}`, 430, totalsY + 30, {
      width: 115,
      align: 'right',
    });

    doc
      .moveTo(332, totalsY + 48)
      .lineTo(543, totalsY + 48)
      .strokeColor(BORDER)
      .stroke();

    doc.font('Helvetica-Bold').fontSize(11).fillColor(NAVY);
    doc.text('Grand Total:', 332, totalsY + 54);
    doc
      .fillColor(invoice.grandTotal >= 0 ? GREEN : RED)
      .text(formatPKR(invoice.grandTotal), 430, totalsY + 54, { width: 115, align: 'right' });

    renderSignatureFooter(doc, 'ALI GOODS TRANSPORT — Official Accounting Invoice');
    doc.end();
  });
}

export function buildReportPDFBuffer({ title, subtitle, company, columns, rows, summaryPairs = [] }) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 40 });
    const chunks = [];
    doc.on('data', (c) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    renderHeader(doc, company, title, [
      { label: 'Report Date', value: new Date().toISOString().slice(0, 10) },
      { label: 'Filter', value: subtitle || 'All Records' },
      { label: 'Rows', value: String(rows.length) },
    ]);

    let y = 112;
    if (summaryPairs.length > 0) {
      y = renderKeyValueBox(doc, 'Report Summary', summaryPairs, y);
    }

    renderTable(doc, columns, rows, y);
    renderSignatureFooter(doc, 'ALI GOODS TRANSPORT — Financial & Fleet Report');
    doc.end();
  });
}
