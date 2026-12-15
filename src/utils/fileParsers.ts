import * as XLSX from 'xlsx';
import { XMLParser } from 'fast-xml-parser';
import mammoth from 'mammoth';
import * as pdfjsLib from 'pdfjs-dist';
import { FileDataInfo, FileFormat } from '../types';
import { parseFinancialNumber } from './dataNormalizer';

pdfjsLib.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).toString();

/**
 * Parses uploaded files based on their extension / format
 */
export async function parseUploadedFile(file: File): Promise<FileDataInfo> {
  const fileName = file.name;
  const ext = fileName.split('.').pop()?.toLowerCase() || '';

  if (['xlsx', 'xls', 'csv'].includes(ext)) {
    return parseExcelFile(file);
  } else if (ext === 'xml') {
    return parseXmlInvoiceFile(file);
  } else if (ext === 'pdf') {
    return parsePdfFile(file);
  } else if (ext === 'docx') {
    return parseWordFile(file);
  } else if (['txt'].includes(ext)) {
    return parseTextFile(file);
  }
  throw new Error(`Định dạng .${ext || 'không xác định'} chưa được hỗ trợ. Hãy dùng XLSX, XLS, CSV, XML, PDF, DOCX hoặc TXT.`);
}

/**
 * Excel Parser (.xlsx, .xls, .csv)
 */
export async function parseExcelFile(file: File, sheetName?: string): Promise<FileDataInfo> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array', cellDates: true });
  const sheetNames = workbook.SheetNames;
  if (sheetNames.length === 0) throw new Error('Tệp Excel không có trang tính để đọc.');
  const activeSheetName = sheetName && sheetNames.includes(sheetName) ? sheetName : sheetNames[0];

  const worksheet = workbook.Sheets[activeSheetName];
  const rawRowsJson: Record<string, any>[] = XLSX.utils.sheet_to_json(worksheet, { defval: '' });

  // Filter out keys starting with __EMPTY and remove blank rows
  const cleanedRows: Record<string, any>[] = [];
  for (const row of rawRowsJson) {
    const cleanRow: Record<string, any> = {};
    let hasData = false;
    for (const key of Object.keys(row)) {
      if (!key.startsWith('__EMPTY')) {
        cleanRow[key] = row[key];
        if (row[key] !== '' && row[key] !== null && row[key] !== undefined) {
          hasData = true;
        }
      }
    }
    if (hasData) {
      cleanedRows.push(cleanRow);
    }
  }

  let headers: string[] = [];
  if (cleanedRows.length > 0) {
    headers = Object.keys(cleanedRows[0]).filter((k) => !k.startsWith('__EMPTY'));
  }

  return {
    name: file.name,
    size: file.size,
    format: 'excel',
    sheets: sheetNames,
    selectedSheet: activeSheetName,
    headers,
    rawRows: cleanedRows,
    sourceFile: file,
  };
}

/**
 * XML E-Invoice Parser (Vietnam General Dept of Taxation HĐĐT format: HDon -> DLHDon -> NDHDon)
 */
export async function parseXmlInvoiceFile(file: File): Promise<FileDataInfo> {
  const text = await file.text();
  const parser = new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: '@_',
  });

  const parsedXml = parser.parse(text);

  // Flatten electronic invoice XML or generic XML into tabular rows
  const extractedRows = extractRowsFromXml(parsedXml);
  const headers = extractedRows.length > 0 ? Object.keys(extractedRows[0]) : [];

  return {
    name: file.name,
    size: file.size,
    format: 'xml',
    rawText: text,
    xmlParsedData: parsedXml,
    headers,
    rawRows: extractedRows,
  };
}

/**
 * Flattens General Dept of Taxation (TCT) E-Invoice XML structure into tabular array
 */
function extractRowsFromXml(xmlObj: any): Record<string, any>[] {
  const rows: Record<string, any>[] = [];

  // Look for TCT invoice root <HDon> or <DLHDon> or <Invoice>
  const hdon = xmlObj?.HDon || xmlObj?.Invoice || xmlObj;
  const dlHdon = hdon?.DLHDon || hdon;
  const ttinChung = dlHdon?.NDHDon?.TTinChung || dlHdon?.TTinChung || {};
  const nban = dlHdon?.NDHDon?.NBan || dlHdon?.NBan || {};
  const nmua = dlHdon?.NDHDon?.NMua || dlHdon?.NMua || {};
  const tttToan = dlHdon?.NDHDon?.TToan || dlHdon?.TToan || {};
  const dshhDVu = dlHdon?.NDHDon?.DSHHDVu?.HHDVu || dlHdon?.DSHHDVu?.HHDVu || [];

  const invoiceHeaderMeta = {
    'Số hóa đơn': ttinChung?.SHDon || ttinChung?.InvoiceNo || '',
    'Ký hiệu HĐ': ttinChung?.KHHDon || ttinChung?.SerialNo || '',
    'Mẫu số HĐ': ttinChung?.MS || ttinChung?.FormNo || '',
    'Ngày lập': ttinChung?.NLap || ttinChung?.InvoiceDate || '',
    'MST Người Bán': nban?.MST || nban?.SellerTaxCode || '',
    'Tên Người Bán': nban?.Ten || nban?.SellerName || '',
    'MST Người Mua': nmua?.MST || nmua?.BuyerTaxCode || '',
    'Tên Người Mua': nmua?.Ten || nmua?.BuyerName || '',
    'Tổng chưa thuế': tttToan?.TgTCThue || tttToan?.TotalBeforeTax || 0,
    'Tiền thuế VAT': tttToan?.TgTThue || tttToan?.TotalTaxAmount || 0,
    'Thành tiền': tttToan?.TgTTToan || tttToan?.TotalAmount || 0,
  };

  if (Array.isArray(dshhDVu) && dshhDVu.length > 0) {
    dshhDVu.forEach((item: any, idx: number) => {
      rows.push({
        'STT Line': idx + 1,
        ...invoiceHeaderMeta,
        'Tên hàng hóa/dịch vụ': item?.THHDVu || item?.ItemName || '',
        'Đơn vị tính': item?.DVTinh || item?.Unit || '',
        'Số lượng': parseXmlNumber(item?.SLuong ?? item?.Quantity),
        'Đơn giá': parseXmlNumber(item?.DGia ?? item?.UnitPrice),
        'Thành tiền trước thuế': parseXmlNumber(item?.ThTien ?? item?.Amount),
        'Thuế suất VAT': item?.TSuat || item?.TaxRate || '',
        'Tiền thuế Line': parseXmlNumber(item?.TThue ?? item?.TaxAmount),
      });
    });
  } else if (typeof dshhDVu === 'object' && dshhDVu !== null) {
    rows.push({
      'STT Line': 1,
      ...invoiceHeaderMeta,
      'Tên hàng hóa/dịch vụ': dshhDVu?.THHDVu || dshhDVu?.ItemName || '',
      'Đơn vị tính': dshhDVu?.DVTinh || dshhDVu?.Unit || '',
      'Số lượng': parseXmlNumber(dshhDVu?.SLuong),
      'Đơn giá': parseXmlNumber(dshhDVu?.DGia),
      'Thành tiền trước thuế': parseXmlNumber(dshhDVu?.ThTien),
      'Thuế suất VAT': dshhDVu?.TSuat || '',
      'Tiền thuế Line': parseXmlNumber(dshhDVu?.TThue),
    });
  } else {
    // Single header summary row
    rows.push(invoiceHeaderMeta);
  }

  return rows.length > 0 ? rows : [flattenObject(xmlObj)];
}

function parseXmlNumber(value: unknown): number | string {
  if (value === undefined || value === null || value === '') return 0;
  if (typeof value === 'number') return value;
  const parsed = parseFinancialNumber(String(value));
  return Number.isFinite(parsed) ? parsed : String(value);
}

/**
 * Helper to flatten nested object for arbitrary XML
 */
function flattenObject(obj: any, prefix = ''): Record<string, any> {
  const result: Record<string, any> = {};
  for (const key in obj) {
    if (typeof obj[key] === 'object' && obj[key] !== null && !Array.isArray(obj[key])) {
      const flat = flattenObject(obj[key], `${prefix}${key}_`);
      Object.assign(result, flat);
    } else {
      result[`${prefix}${key}`] = obj[key];
    }
  }
  return result;
}

/**
 * PDF Parser (.pdf): extracts selectable text locally in the browser.
 * Scanned/image-only PDFs need OCR and are reported clearly to the user.
 */
export async function parsePdfFile(file: File): Promise<FileDataInfo> {
  const data = new Uint8Array(await file.arrayBuffer());
  let pdf: Awaited<ReturnType<typeof pdfjsLib.getDocument>['promise']>;
  try {
    pdf = await pdfjsLib.getDocument({ data }).promise;
  } catch (error) {
    const message = error instanceof Error ? error.message : '';
    if (/password/i.test(message)) {
      throw new Error('PDF được bảo vệ bằng mật khẩu. Hãy mở khóa tệp rồi tải lại.');
    }
    throw new Error('Không thể mở tệp PDF. Hãy kiểm tra tệp có bị hỏng hoặc được xuất đúng định dạng PDF không.');
  }

  const rawTextPages: string[] = [];
  const rawRows: Record<string, any>[] = [];
  let lineNumber = 0;

  for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber++) {
    const page = await pdf.getPage(pageNumber);
    const content = await page.getTextContent();
    const items = content.items.filter(
      (item: any) => typeof item.str === 'string' && item.str.trim().length > 0
    ) as Array<{ str: string; transform: number[] }>;

    const lines: Array<{ y: number; parts: Array<{ x: number; text: string }> }> = [];
    for (const item of items) {
      const x = item.transform?.[4] ?? 0;
      const y = item.transform?.[5] ?? 0;
      let line = lines.find((candidate) => Math.abs(candidate.y - y) <= 2);
      if (!line) {
        line = { y, parts: [] };
        lines.push(line);
      }
      line.parts.push({ x, text: item.str.trim() });
    }

    lines.sort((a, b) => b.y - a.y);
    const pageLines = lines
      .map((line) => line.parts.sort((a, b) => a.x - b.x).map((part) => part.text).join(' ').trim())
      .filter(Boolean);
    rawTextPages.push(pageLines.join('\\n'));
    for (const text of pageLines) {
      lineNumber++;
      rawRows.push({ 'Dòng STT': lineNumber, 'Trang PDF': pageNumber, 'Nội dung Dòng': text });
    }
  }

  const rawText = rawTextPages.join('\\n');
  if (rawRows.length === 0) {
    throw new Error('PDF không có văn bản để đọc. Có thể đây là PDF scan/ảnh; hiện ứng dụng chưa hỗ trợ OCR. Hãy dùng PDF có thể chọn văn bản hoặc chuyển OCR sang PDF có lớp văn bản.');
  }

  return {
    name: file.name,
    size: file.size,
    format: 'pdf',
    rawText,
    headers: ['Dòng STT', 'Trang PDF', 'Nội dung Dòng'],
    rawRows,
  };
}

/**
 * Word Parser (.docx)
 */
export async function parseWordFile(file: File): Promise<FileDataInfo> {
  const arrayBuffer = await file.arrayBuffer();
  const result = await mammoth.extractRawText({ arrayBuffer });
  const rawText = result.value;

  const lines = rawText
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  const rawRows = lines.map((line, idx) => ({
    'Dòng STT': idx + 1,
    'Nội dung điều khoản / Đoạn văn': line,
  }));

  return {
    name: file.name,
    size: file.size,
    format: 'word',
    rawText,
    headers: ['Dòng STT', 'Nội dung điều khoản / Đoạn văn'],
    rawRows,
  };
}

/**
 * Plain Text / PDF Text Parser
 */
export async function parseTextFile(file: File): Promise<FileDataInfo> {
  const text = await file.text();
  const lines = text
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  const rawRows = lines.map((line, idx) => ({
    'Dòng STT': idx + 1,
    'Nội dung Dòng': line,
  }));

  return {
    name: file.name,
    size: file.size,
    format: 'text',
    rawText: text,
    headers: ['Dòng STT', 'Nội dung Dòng'],
    rawRows,
  };
}

