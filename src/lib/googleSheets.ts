import { google } from 'googleapis';

export type CellValue = string | number | boolean | null | undefined;

const clientEmail = process.env.GOOGLE_CLIENT_EMAIL;
const privateKey = process.env.GOOGLE_PRIVATE_KEY?.replace(/\\n/g, '\n');

const auth = new google.auth.GoogleAuth({
  credentials: {
    client_email: clientEmail,
    private_key: privateKey,
  },
  scopes: [
    'https://www.googleapis.com/auth/spreadsheets',
    'https://www.googleapis.com/auth/drive',
  ],
});

export const sheets = google.sheets({ version: 'v4', auth });
export const drive = google.drive({ version: 'v3', auth });
export const SPREADSHEET_ID = process.env.SPREADSHEET_ID ?? '';

export const SHEET_NAMES = [
  'DANH_SACH',
  'CAU_HINH',
  'LICH',
  'LOG_TRUC',
  'THONG_KE',
  'TAI_KHOAN',
  'PHAN_HOI',
  'KY_LUAT',
  'KH_SINH_HOAT',
  'QUAN_LY_QUY',
  'THONG_BAO',
  'SYSTEM_CONFIG',
  'LEAVE_REQUESTS',
  'TRAINING_RECORDS',
  'AUDIT_LOGS',
  'ANNOUNCEMENTS',
  'TERM_ARCHIVES',
  'VAN_BAN_HANH_CHINH',
  'SO_THU_CHI',
] as const;

export type SheetName = (typeof SHEET_NAMES)[number];

export const SHEET_HEADERS: Record<SheetName, string[]> = {
  DANH_SACH: [
    'Họ tên',
    'Ngành',
    'Hoạt động',
    'Email',
    'Ngày bận cố định',
    'Ngày bận tháng này',
    'Trực được ngày thường (T2-T6)',
    'Vai trò Chi đoàn',
    'Mật khẩu (PIN)',
    'Tên Thánh',
    'Cấp bậc',
    'Trạng thái Dự trưởng',
    'Đánh giá Tuyên hứa',
    'Mã Tài khoản',
    'Avatar_URL',
    'Số điện thoại',
    'Diligence_Score',
    'Total_Dues_Paid',
    'Person_ID',
    'Feast_Day',
    'Birth_Date',
    'Promise_Date',
    'Catechism_Class',
    'Activity_Status',
    'Exempt_System_Account',
    'Manual_Split_Key',
    'Gioi_Tinh',
    'Dia_Chi',
    'SDT_Phu_Huynh_Khan_Cap',
    'Ten_Lien_He_Khan_Cap',
    'Cap_Bac_Huan_Luyen',
    'Nang_Khieu_Phung_Vu',
    'Ghi_Chu_Ca_Nhan',
  ],
  CAU_HINH: [
    'Thứ',
    'Công việc',
    'Số lượng',
    'Chỉ chọn bạn trực được T2-T6',
    'Kích hoạt',
    'Ghi chú',
    'Ngành trực Tuần 1',
  ],
  LICH: [
    'Tuần',
    'Ngành trực',
    'Ngày',
    'Thứ',
    'Công việc',
    'Suất',
    'Người được phân công',
    'Attendance_Status',
  ],
  LOG_TRUC: [
    'Mã Log',
    'Thời gian chốt',
    'Tháng/Năm',
    'Tuần',
    'Ngành',
    'Ngày trực',
    'Thứ',
    'Công việc',
    'Người được phân công',
  ],
  THONG_KE: [
    'Họ tên',
    'Ngành',
    'Số ca trong LOG_TRUC',
    'Số ca Lịch hiện tại',
    'Tổng cộng tích lũy',
    'Đánh giá cân bằng',
    'Diligence_Score',
    'Trạng thái Dự trưởng',
    'Đủ ĐK Tuyên hứa',
    'Ghi chú Xét duyệt',
    'Total_Dues_Paid',
    'Person_ID',
  ],
  TAI_KHOAN: [
    'Tài khoản / Email',
    'Mật khẩu (PIN)',
    'Họ tên hiển thị',
    'Quyền hạn',
    'Ngành phụ trách',
    'Kích hoạt',
    'Ghi chú',
    'Person_ID',
    'Exempt_System_Account',
    'Pham_Vi_Nganh',
    'Quyen_Bo_Sung',
    'Trang_Thai_TK',
    'Cap_Nhat_Boi',
    'Cap_Nhat_Luc',
  ],
  PHAN_HOI: [
    'Mã PH',
    'Thời gian gửi',
    'Họ tên nhân sự',
    'Ngành',
    'Ngày trực cần báo',
    'Công việc',
    'Nội dung phản hồi / Xin đổi',
    'Trạng thái xử lý',
  ],
  KY_LUAT: [
    'Mã KL',
    'Thời gian tạo',
    'Ngày ghi nhận',
    'Họ tên nhân sự',
    'Ngành',
    'Loại ghi nhận',
    'Lý do / Ghi chú',
    'Người ghi nhận',
    'Points_Delta',
    'Person_ID',
    'Event_Key',
    'Status',
    'Updated_By',
  ],
  KH_SINH_HOAT: [
    'Mã KH',
    'Tuần sinh hoạt',
    'Ngày Chúa Nhật',
    'Chi đoàn',
    'Ngành',
    'Nội dung (Phong trào, Kỹ năng, Sinh hoạt, Vị trí)',
    'Kế hoạch chi tiết (Thời lượng & Các bước)',
    'Phân công nhân sự chi tiết',
    'Vật dụng - Thiết bị',
    'Người lập báo cáo',
    'Cập nhật lúc',
    'Trạng thái duyệt',
    'Deadline',
    'Review_Comment',
    'On_Time_Flag',
  ],
  QUAN_LY_QUY: [
    'Transaction_ID',
    'Timestamp',
    'Billing_Cycle',
    'Member_Name',
    'Branch',
    'Amount_Paid',
    'Payment_Status',
    'Payment_Method',
    'Recorded_By',
    'Person_ID',
  ],
  THONG_BAO: [
    'Notification_ID',
    'Timestamp',
    'Recipient',
    'Title',
    'Content',
    'Status',
    'Person_ID',
  ],
  SYSTEM_CONFIG: [
    'Config_Key',
    'Config_Value',
    'Category',
    'Description',
    'Updated_At',
    'Updated_By',
  ],
  LEAVE_REQUESTS: [
    'Request_ID',
    'Created_At',
    'Person_ID',
    'Requester_Name',
    'Branch',
    'Request_Type',
    'Target_Date',
    'Session_Slot',
    'Reason',
    'Substitute_Person_ID',
    'Substitute_Name',
    'Substitute_Status',
    'Approver_Status',
    'Approver_Name',
    'Approver_Note',
    'Shift_Row_Index',
  ],
  TRAINING_RECORDS: [
    'Record_ID',
    'Person_ID',
    'Member_Name',
    'Branch',
    'Record_Type',
    'Course_Name',
    'Course_Date',
    'Location',
    'Result_Status',
    'Certificate_Code',
    'Notes',
    'Recorded_By',
    'Created_At',
  ],
  AUDIT_LOGS: [
    'Log_ID',
    'Timestamp',
    'Actor_Username',
    'Actor_Name',
    'Actor_Role',
    'Action_Type',
    'Target_Sheet',
    'Target_Ref',
    'Summary',
    'Details_JSON',
  ],
  ANNOUNCEMENTS: [
    'Ann_ID',
    'Created_At',
    'Title',
    'Content',
    'Category',
    'Target_Branch',
    'Author_Name',
    'Pinned',
    'Read_By_Person_IDs',
  ],
  TERM_ARCHIVES: [
    'Archive_ID',
    'Term_Name',
    'Archived_At',
    'Archived_By',
    'Person_ID',
    'Member_Name',
    'Branch',
    'Cap_Bac',
    'Final_Score',
    'Total_Shifts',
    'Total_Dues_Paid',
    'Evaluation_Rank',
    'Notes',
  ],
  VAN_BAN_HANH_CHINH: [
    'Doc_ID',
    'So_Hieu_VB',
    'Loai_VB',
    'Tieu_De',
    'Ngay_Lap',
    'Pham_Vi_Nganh',
    'Trang_Thai',
    'Du_Lieu_Form_JSON',
    'Noi_Dung_HTML',
    'Lien_Ket_Ref_ID',
    'Nguoi_Lap',
    'Nguoi_Duyet',
    'Created_At',
    'Updated_At',
  ],
  SO_THU_CHI: [
    'Tx_ID',
    'Ngay_GD',
    'Loai_GD',
    'Danh_Muc',
    'So_Tien',
    'Pham_Vi_Nganh',
    'Nguoi_Nop_Nhan',
    'Noi_Dung_Ly_Do',
    'Chung_Tu_Ghi_Chu',
    'Ma_Phieu_VB',
    'Nguoi_Tao',
    'Trang_Thai',
    'Created_At',
    'Updated_At',
  ],
};

export const DEFAULT_SYSTEM_CONFIG_ROWS: CellValue[][] = [
  ['CURRENT_TERM', 'Năm học Giáo lý 2026-2027 • Học kỳ I', 'TERM', 'Học kỳ Giáo lý hiện hành', '', 'SYSTEM'],
  ['BASE_DILIGENCE_SCORE', '90', 'DILIGENCE', 'Điểm Chuyên Cần khởi đầu mỗi Học kỳ', '', 'SYSTEM'],
  ['DUES_WEEKLY_RATE', '5000', 'TREASURY', 'Định mức Quỹ 5k mặc định mỗi tuần (VNĐ)', '', 'SYSTEM'],
  ['DUES_MODE', 'WEEKLY', 'TREASURY', 'Chế độ thu quỹ (WEEKLY / MONTHLY)', '', 'SYSTEM'],
  ['LEAVE_ADVANCE_HOURS', '12', 'LEAVE', 'Số giờ tối thiểu gửi đơn xin phép trước giờ sinh hoạt', '', 'SYSTEM'],
  ['AUTO_EMAIL_ENABLED', 'TRUE', 'NOTIF', 'Bật/Tắt gửi Auto Email qua Gmail', '', 'SYSTEM'],
  ['EMAIL_ON_DISCIPLINE', 'TRUE', 'NOTIF', 'Gửi Email khi ghi nhận Chuyên cần / Kỷ luật', '', 'SYSTEM'],
  ['EMAIL_ON_LEAVE', 'TRUE', 'NOTIF', 'Gửi Email khi có Đơn xin phép / Đổi trực', '', 'SYSTEM'],
  ['EMAIL_ON_DUES', 'TRUE', 'NOTIF', 'Gửi Email nhắc đóng / xác nhận Quỹ 5k', '', 'SYSTEM'],
  ['EMAIL_ON_SCHEDULE', 'TRUE', 'NOTIF', 'Gửi Email khi phân công / đổi ca trực', '', 'SYSTEM'],
  ['EMAIL_ON_ANNOUNCEMENT', 'TRUE', 'NOTIF', 'Gửi Email khi có Thông báo Xứ Đoàn mới', '', 'SYSTEM'],
  ['PTS_VANG_LE', '-10', 'POINTS', 'Vắng Thánh Lễ Thiếu Nhi không phép', '', 'SYSTEM'],
  ['PTS_VANG_GL', '-10', 'POINTS', 'Vắng dạy Giáo lý / Sinh hoạt không phép', '', 'SYSTEM'],
  ['PTS_TRE_CA', '-5', 'POINTS', 'Đi trễ / Trễ ca trực', '', 'SYSTEM'],
  ['PTS_TRE_KHSH', '-5', 'POINTS', 'Nộp trễ KHSH / Giáo án', '', 'SYSTEM'],
  ['PTS_VANG_HOP', '-8', 'POINTS', 'Vắng họp Ban Huynh Trưởng không phép', '', 'SYSTEM'],
  ['PTS_DONG_PHUC', '-5', 'POINTS', 'Thiếu khăn quàng / Không đồng phục', '', 'SYSTEM'],
  ['PTS_KHEN_THUONG', '5', 'POINTS', 'Thành tích / Hỗ trợ trại / Chiến dịch xuất sắc', '', 'SYSTEM'],
  ['PTS_TRUC_THAY', '5', 'POINTS', 'Dạy thay / Trực thay nhiệt thành', '', 'SYSTEM'],
];

// =====================================================================
// RESILIENCE LAYER: CACHE (SHORT-TTL) + SINGLEFLIGHT + RETRY BACKOFF
// =====================================================================

const DEFAULT_CACHE_TTL_MS = 12000;
const RETRY_DELAYS_MS = [300, 800, 1800] as const;

let cacheEpoch = 0;
const readCache = new Map<string, { value: unknown; expiresAt: number }>();
const inFlightReads = new Map<string, Promise<unknown>>();

function parseCacheTtlMs(): number {
  const raw = process.env.SHEETS_CACHE_TTL_MS;
  if (raw === undefined || raw === null || String(raw).trim() === '') {
    return DEFAULT_CACHE_TTL_MS;
  }
  const normalized = String(raw).trim().toLowerCase();
  if (normalized === '0' || normalized === 'false' || normalized === 'off') {
    return 0;
  }
  const parsed = Number(normalized);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return 0;
  }
  return Math.floor(parsed);
}

/**
 * Xóa toàn bộ cache đọc & danh sách in-flight reads ngay lập tức để chống stale data sau thao tác ghi.
 */
export function invalidateSheetsCache(): void {
  cacheEpoch += 1;
  readCache.clear();
  inFlightReads.clear();
}

function cloneAllSheetsData(
  data: Record<SheetName, CellValue[][]>
): Record<SheetName, CellValue[][]> {
  const cloned = {} as Record<SheetName, CellValue[][]>;
  for (const sheetName of SHEET_NAMES) {
    const rows = data[sheetName] || [];
    cloned[sheetName] = rows.map((row) => (Array.isArray(row) ? [...row] : []));
  }
  return cloned;
}

interface SheetMetaInfo {
  sheets: { properties?: { sheetId?: number | null; title?: string | null } | null }[];
}

function cloneSheetMeta(meta: SheetMetaInfo): SheetMetaInfo {
  return {
    sheets: (meta.sheets || []).map((s) => ({
      properties: s.properties ? { ...s.properties } : null,
    })),
  };
}

function isTransientGoogleError(err: unknown): boolean {
  const anyErr = err as {
    code?: unknown;
    status?: unknown;
    message?: unknown;
    response?: { status?: unknown };
    cause?: { code?: unknown };
  };
  const statusCodes = new Set([429, 500, 502, 503]);
  const numericCandidates = [
    Number(anyErr?.code),
    Number(anyErr?.status),
    Number(anyErr?.response?.status),
  ];
  if (numericCandidates.some((c) => Number.isFinite(c) && statusCodes.has(c))) {
    return true;
  }

  const netCodes = new Set([
    'ECONNRESET',
    'ETIMEDOUT',
    'EAI_AGAIN',
    'ENOTFOUND',
    'EPIPE',
    'UND_ERR_SOCKET',
  ]);
  const strCode = String(anyErr?.code || '').toUpperCase();
  const causeCode = String(anyErr?.cause?.code || '').toUpperCase();
  if (netCodes.has(strCode) || netCodes.has(causeCode)) {
    return true;
  }

  const msg = String(anyErr?.message || '');
  return /rateLimitExceeded|quotaExceeded|Too Many Requests|socket hang up|ETIMEDOUT|ECONNRESET/i.test(
    msg
  );
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function withRetry<T>(operation: () => Promise<T>): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= RETRY_DELAYS_MS.length; attempt++) {
    try {
      return await operation();
    } catch (err) {
      lastError = err;
      if (attempt >= RETRY_DELAYS_MS.length || !isTransientGoogleError(err)) {
        throw err;
      }
      const baseDelay = RETRY_DELAYS_MS[attempt];
      const jitter = Math.floor(Math.random() * 150);
      await sleep(baseDelay + jitter);
    }
  }
  throw lastError;
}

async function readWithCacheAndSingleflight<T>(
  cacheKey: string,
  fetcher: () => Promise<T>,
  cloneFn: (val: T) => T
): Promise<T> {
  const fullKey = `${SPREADSHEET_ID}:${cacheKey}`;
  const ttlMs = parseCacheTtlMs();
  const now = Date.now();

  if (ttlMs > 0) {
    const cached = readCache.get(fullKey);
    if (cached && now < cached.expiresAt) {
      return cloneFn(cached.value as T);
    }
  }

  const existingFlight = inFlightReads.get(fullKey) as Promise<T> | undefined;
  if (existingFlight) {
    const val = await existingFlight;
    return cloneFn(val);
  }

  const startEpoch = cacheEpoch;
  const promise = (async () => {
    const result = await withRetry(fetcher);
    const currentTtl = parseCacheTtlMs();
    if (currentTtl > 0 && cacheEpoch === startEpoch) {
      readCache.set(fullKey, {
        value: cloneFn(result),
        expiresAt: Date.now() + currentTtl,
      });
    }
    return result;
  })();

  inFlightReads.set(fullKey, promise);
  try {
    const result = await promise;
    return cloneFn(result);
  } finally {
    if (inFlightReads.get(fullKey) === promise) {
      inFlightReads.delete(fullKey);
    }
  }
}

async function getSpreadsheetMeta(): Promise<SheetMetaInfo> {
  return readWithCacheAndSingleflight<SheetMetaInfo>(
    'SPREADSHEET_META',
    async () => {
      const meta = await sheets.spreadsheets.get({
        spreadsheetId: SPREADSHEET_ID,
        fields: 'sheets(properties(sheetId,title))',
      });
      return {
        sheets: meta.data.sheets || [],
      };
    },
    cloneSheetMeta
  );
}

export function colIndexToLetter(col1Based: number): string {
  let temp = col1Based;
  let letter = '';
  while (temp > 0) {
    const rem = (temp - 1) % 26;
    letter = String.fromCharCode(65 + rem) + letter;
    temp = Math.floor((temp - 1) / 26);
  }
  return letter;
}

export function getSheetEndColLetter(sheetName: SheetName): string {
  const len = SHEET_HEADERS[sheetName]?.length || 26;
  return colIndexToLetter(Math.max(26, len));
}

export function sanitizeSheetText(value: unknown): string {
  const str = String(value ?? '');
  if (!str) return '';
  if (/^[\s]*[=+\-@]|^[\t\r]/.test(str)) {
    return `'${str}`;
  }
  return str;
}

export function sanitizeCellValue(value: CellValue): CellValue {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : 0;
  }
  if (typeof value === 'boolean' || value === null || value === undefined) {
    return value;
  }
  return sanitizeSheetText(value);
}

export function sanitizeRowForSheets(row: CellValue[]): CellValue[] {
  return (row || []).map(sanitizeCellValue);
}

export function parseStrictAmount(value: unknown): number {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : NaN;
  }
  const raw = String(value ?? '').trim();
  if (!raw) return NaN;
  const stripped = raw.replace(/[đd₫\s]/gi, '');
  if (/^-?\d{1,3}(\.\d{3})+$/.test(stripped)) {
    return Number(stripped.replace(/\./g, ''));
  }
  if (/^-?\d{1,3}(,\d{3})+$/.test(stripped)) {
    return Number(stripped.replace(/,/g, ''));
  }
  const normalized = stripped.replace(/,/g, '');
  if (!/^-?\d+(\.\d+)?$/.test(normalized)) return NaN;
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : NaN;
}

export function buildHeaderIndexMap(rowsWithHeader: CellValue[][]): Map<string, number> {
  const map = new Map<string, number>();
  const headerRow = (rowsWithHeader && rowsWithHeader[0]) || [];
  headerRow.forEach((cell, idx) => {
    const key = String(cell ?? '').trim().toLowerCase();
    if (key && !map.has(key)) {
      map.set(key, idx);
    }
  });
  return map;
}

export function getCellByHeader(
  row: CellValue[] | undefined,
  headerMap: Map<string, number>,
  headerName: string,
  fallbackIndex: number
): CellValue {
  if (!row) return undefined;
  const idx = headerMap.get(headerName.trim().toLowerCase());
  const resolvedIdx = idx !== undefined ? idx : fallbackIndex;
  return row[resolvedIdx];
}

let bootstrapLastCheckedAt = 0;
let bootstrapInFlight: Promise<void> | null = null;
const BOOTSTRAP_TTL_MS = 10 * 60 * 1000;

export async function ensureSheetsAndHeaders(force = false): Promise<void> {
  if (!SPREADSHEET_ID) return;
  const now = Date.now();
  if (!force && now - bootstrapLastCheckedAt < BOOTSTRAP_TTL_MS) {
    return;
  }
  if (bootstrapInFlight) {
    return bootstrapInFlight;
  }

  bootstrapInFlight = (async () => {
    try {
      const meta = await withRetry(() =>
        sheets.spreadsheets.get({
          spreadsheetId: SPREADSHEET_ID,
          fields: 'sheets(properties(sheetId,title,gridProperties(columnCount)))',
        })
      );

      const existingMap = new Map<string, { sheetId: number; columnCount: number }>();
      (meta.data.sheets || []).forEach((s) => {
        const title = s.properties?.title || '';
        if (title) {
          existingMap.set(title, {
            sheetId: Number(s.properties?.sheetId ?? 0),
            columnCount: Number(s.properties?.gridProperties?.columnCount ?? 26),
          });
        }
      });

      const missingSheets = SHEET_NAMES.filter((name) => !existingMap.has(name));
      if (missingSheets.length > 0) {
        // Không auto-retry addSheet để tránh trùng thao tác tạo cấu trúc
        await sheets.spreadsheets.batchUpdate({
          spreadsheetId: SPREADSHEET_ID,
          requestBody: {
            requests: missingSheets.map((title) => ({
              addSheet: {
                properties: {
                  title,
                  gridProperties: {
                    columnCount: Math.max(SHEET_HEADERS[title].length + 4, 26),
                  },
                },
              },
            })),
          },
        });
        invalidateSheetsCache();
      }

      // Mở rộng columnCount nếu sheet cũ (vd: DANH_SACH có 26 cột A..Z) chưa đủ cột cho Header mới
      const expandRequests: any[] = [];
      SHEET_NAMES.forEach((name) => {
        const info = existingMap.get(name);
        const neededCols = SHEET_HEADERS[name].length;
        if (info && info.columnCount < neededCols) {
          expandRequests.push({
            updateSheetProperties: {
              properties: {
                sheetId: info.sheetId,
                gridProperties: { columnCount: Math.max(neededCols + 4, 36) },
              },
              fields: 'gridProperties.columnCount',
            },
          });
        }
      });
      if (expandRequests.length > 0) {
        await sheets.spreadsheets.batchUpdate({
          spreadsheetId: SPREADSHEET_ID,
          requestBody: { requests: expandRequests },
        });
        invalidateSheetsCache();
      }

      // Đọc hàng Header (row 1) của tất cả sheets trong 1 request
      const headerRanges = SHEET_NAMES.map(
        (name) => `${name}!A1:${getSheetEndColLetter(name)}1`
      );
      const headerRes = await withRetry(() =>
        sheets.spreadsheets.values.batchGet({
          spreadsheetId: SPREADSHEET_ID,
          ranges: headerRanges,
        })
      );

      const headerUpdates: { range: string; values: CellValue[][] }[] = [];
      let systemConfigHasData = false;

      headerRes.data.valueRanges?.forEach((vr, idx) => {
        const sheetName = SHEET_NAMES[idx];
        const expected = SHEET_HEADERS[sheetName];
        const currentRow = ((vr.values?.[0] as CellValue[]) || []).map((v) => String(v ?? '').trim());

        if (currentRow.length === 0 || !currentRow[0]) {
          headerUpdates.push({
            range: `${sheetName}!A1:${colIndexToLetter(expected.length)}1`,
            values: [expected],
          });
        } else if (currentRow.length < expected.length) {
          // Chỉ nối thêm các cột mới vào đuôi bảng, tuyệt đối không làm lệch cột cũ
          const startCol = currentRow.length + 1;
          const tailHeaders = expected.slice(currentRow.length);
          headerUpdates.push({
            range: `${sheetName}!${colIndexToLetter(startCol)}1:${colIndexToLetter(expected.length)}1`,
            values: [tailHeaders],
          });
        }

        if (sheetName === 'SYSTEM_CONFIG' && currentRow.length > 0 && currentRow[0]) {
          systemConfigHasData = true;
        }
      });

      if (headerUpdates.length > 0) {
        await batchUpdateValues(headerUpdates);
        invalidateSheetsCache();
      }

      // Seed SYSTEM_CONFIG mặc định nếu bảng mới tạo hoặc chưa có dữ liệu dòng 2
      const sysCheck = await withRetry(() =>
        sheets.spreadsheets.values.get({
          spreadsheetId: SPREADSHEET_ID,
          range: 'SYSTEM_CONFIG!A1:A5',
        })
      );
      const sysRowsCount = sysCheck.data.values?.length || 0;
      if (!systemConfigHasData || sysRowsCount < 2) {
        const nowStr = new Date().toLocaleString('vi-VN', {
          timeZone: 'Asia/Ho_Chi_Minh',
          hour12: false,
        });
        const seeded = DEFAULT_SYSTEM_CONFIG_ROWS.map((r) => [
          r[0],
          r[1],
          r[2],
          r[3],
          nowStr,
          'SYSTEM',
        ]);
        invalidateSheetsCache();
        try {
          await withRetry(() =>
            sheets.spreadsheets.values.update({
              spreadsheetId: SPREADSHEET_ID,
              range: 'SYSTEM_CONFIG!A2',
              valueInputOption: 'USER_ENTERED',
              requestBody: { values: seeded },
            })
          );
        } finally {
          invalidateSheetsCache();
        }
      }

      bootstrapLastCheckedAt = Date.now();
    } finally {
      bootstrapInFlight = null;
    }
  })();

  return bootstrapInFlight;
}

export async function getAllSheetsData(): Promise<Record<SheetName, CellValue[][]>> {
  await ensureSheetsAndHeaders();
  return readWithCacheAndSingleflight<Record<SheetName, CellValue[][]>>(
    'ALL_SHEETS',
    async () => {
      const ranges = SHEET_NAMES.map((name) => `${name}!A:${getSheetEndColLetter(name)}`);
      const res = await sheets.spreadsheets.values.batchGet({
        spreadsheetId: SPREADSHEET_ID,
        ranges,
      });

      const result = {} as Record<SheetName, CellValue[][]>;
      res.data.valueRanges?.forEach((vr, idx) => {
        result[SHEET_NAMES[idx]] = (vr.values as CellValue[][]) || [];
      });
      return result;
    },
    cloneAllSheetsData
  );
}

export async function appendSheetRow(sheetName: SheetName, rowArray: CellValue[]): Promise<void> {
  // Không auto-retry append để tránh nhân đôi dòng nếu request trước đã ghi thành công
  invalidateSheetsCache();
  try {
    await sheets.spreadsheets.values.append({
      spreadsheetId: SPREADSHEET_ID,
      range: `${sheetName}!A:${getSheetEndColLetter(sheetName)}`,
      valueInputOption: 'USER_ENTERED',
      requestBody: { values: [sanitizeRowForSheets(rowArray)] },
    });
  } finally {
    invalidateSheetsCache();
  }
}

export async function appendSheetRows(sheetName: SheetName, rows2D: CellValue[][]): Promise<void> {
  if (!rows2D || rows2D.length === 0) return;
  // Không auto-retry append để tránh nhân đôi dòng nếu request trước đã ghi thành công
  invalidateSheetsCache();
  try {
    await sheets.spreadsheets.values.append({
      spreadsheetId: SPREADSHEET_ID,
      range: `${sheetName}!A:${getSheetEndColLetter(sheetName)}`,
      valueInputOption: 'USER_ENTERED',
      requestBody: { values: rows2D.map(sanitizeRowForSheets) },
    });
  } finally {
    invalidateSheetsCache();
  }
}

export async function updateSheetRange(rangeA1: string, values2D: CellValue[][]): Promise<void> {
  invalidateSheetsCache();
  try {
    await withRetry(() =>
      sheets.spreadsheets.values.update({
        spreadsheetId: SPREADSHEET_ID,
        range: rangeA1,
        valueInputOption: 'USER_ENTERED',
        requestBody: { values: values2D.map(sanitizeRowForSheets) },
      })
    );
  } finally {
    invalidateSheetsCache();
  }
}

export async function batchUpdateValues(
  updates: { range: string; values: CellValue[][] }[]
): Promise<void> {
  if (!updates || updates.length === 0) return;
  invalidateSheetsCache();
  try {
    await withRetry(() =>
      sheets.spreadsheets.values.batchUpdate({
        spreadsheetId: SPREADSHEET_ID,
        requestBody: {
          valueInputOption: 'USER_ENTERED',
          data: updates.map((u) => ({
            range: u.range,
            values: (u.values || []).map(sanitizeRowForSheets),
          })),
        },
      })
    );
  } finally {
    invalidateSheetsCache();
  }
}

export async function overwriteSheetBody(sheetName: SheetName, rows2D: CellValue[][]): Promise<void> {
  invalidateSheetsCache();
  const endCol = getSheetEndColLetter(sheetName);
  try {
    await withRetry(() =>
      sheets.spreadsheets.values.clear({
        spreadsheetId: SPREADSHEET_ID,
        range: `${sheetName}!A2:${endCol}`,
      })
    );

    if (rows2D.length > 0) {
      await withRetry(() =>
        sheets.spreadsheets.values.update({
          spreadsheetId: SPREADSHEET_ID,
          range: `${sheetName}!A2`,
          valueInputOption: 'USER_ENTERED',
          requestBody: { values: rows2D.map(sanitizeRowForSheets) },
        })
      );
    }
  } finally {
    invalidateSheetsCache();
  }
}

export async function deleteSheetRow(sheetName: SheetName, rowIndex1Based: number): Promise<void> {
  await deleteSheetRows(sheetName, [rowIndex1Based]);
}

export async function deleteSheetRows(
  sheetName: SheetName,
  rowIndices1Based: number[]
): Promise<void> {
  const uniqueSortedDesc = Array.from(new Set(rowIndices1Based.filter((n) => n >= 2))).sort(
    (a, b) => b - a
  );
  if (uniqueSortedDesc.length === 0) return;

  const meta = await getSpreadsheetMeta();
  const sheetObj = meta.sheets.find((s) => s.properties?.title === sheetName);
  const sheetId = sheetObj?.properties?.sheetId;

  if (sheetId === undefined || sheetId === null) {
    throw new Error(`Không tìm thấy sheet ${sheetName}`);
  }

  // Không auto-retry deleteDimension vì chỉ số dòng thay đổi sau khi xóa
  invalidateSheetsCache();
  try {
    await sheets.spreadsheets.batchUpdate({
      spreadsheetId: SPREADSHEET_ID,
      requestBody: {
        requests: uniqueSortedDesc.map((rowIndex1Based) => ({
          deleteDimension: {
            range: {
              sheetId,
              dimension: 'ROWS',
              startIndex: rowIndex1Based - 1,
              endIndex: rowIndex1Based,
            },
          },
        })),
      },
    });
  } finally {
    invalidateSheetsCache();
  }
}

export async function createDriveBackupCopy(): Promise<{
  success: boolean;
  fileName?: string;
  url?: string;
  folderName?: string;
  message: string;
}> {
  try {
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    const vn = new Date(now.toLocaleString('en-US', { timeZone: 'Asia/Ho_Chi_Minh' }));
    const stamp = `${vn.getFullYear()}${pad(vn.getMonth() + 1)}${pad(vn.getDate())}_${pad(vn.getHours())}${pad(vn.getMinutes())}`;
    const fileName = `Backup_BMBS_${stamp}`;

    const folderRes = await drive.files.list({
      q: "name = 'Backups' and mimeType = 'application/vnd.google-apps.folder' and trashed = false",
      fields: 'files(id, name)',
      pageSize: 1,
    });

    let folderId = folderRes.data.files?.[0]?.id;
    if (!folderId) {
      const createdFolder = await drive.files.create({
        requestBody: {
          name: 'Backups',
          mimeType: 'application/vnd.google-apps.folder',
        },
        fields: 'id',
      });
      folderId = createdFolder.data.id || undefined;
    }

    const copied = await drive.files.copy({
      fileId: SPREADSHEET_ID,
      requestBody: {
        name: fileName,
        parents: folderId ? [folderId] : undefined,
      },
      fields: 'id, webViewLink',
    });

    return {
      success: true,
      fileName,
      folderName: 'Backups',
      url: copied.data.webViewLink || undefined,
      message: `Đã tạo bản sao lưu [${fileName}] vào thư mục /Backups trên Google Drive!`,
    };
  } catch (err: any) {
    return {
      success: false,
      message: `Chưa thể sao lưu qua Google Drive API: ${err?.message || 'Thiếu quyền Drive'}`,
    };
  }
}

export async function uploadImageToDrive(
  callerName: string,
  base64Data: string,
  mimeType: string,
  fileName: string
): Promise<{ success: boolean; avatarUrl?: string; message: string }> {
  try {
    if (!base64Data) {
      return { success: false, message: 'Không có dữ liệu ảnh để tải lên.' };
    }
    const cleanBase64 = String(base64Data).replace(/^data:image\/\w+;base64,/, '');
    const buffer = Buffer.from(cleanBase64, 'base64');

    const { Readable } = await import('stream');
    const folderRes = await drive.files.list({
      q: "name = 'BMBS_Avatars' and mimeType = 'application/vnd.google-apps.folder' and trashed = false",
      fields: 'files(id, name)',
      pageSize: 1,
    });

    let folderId = folderRes.data.files?.[0]?.id;
    if (!folderId) {
      const created = await drive.files.create({
        requestBody: {
          name: 'BMBS_Avatars',
          mimeType: 'application/vnd.google-apps.folder',
        },
        fields: 'id',
      });
      folderId = created.data.id || undefined;
    }

    const safeName = `Avatar_${callerName.replace(/\s+/g, '_')}_${Date.now()}.jpg`;
    const uploaded = await drive.files.create({
      requestBody: {
        name: fileName || safeName,
        parents: folderId ? [folderId] : undefined,
      },
      media: {
        mimeType: mimeType || 'image/jpeg',
        body: Readable.from(buffer),
      },
      fields: 'id',
    });

    const fileId = uploaded.data.id;
    if (fileId) {
      try {
        await drive.permissions.create({
          fileId,
          requestBody: {
            role: 'reader',
            type: 'anyone',
          },
        });
      } catch {
        // Ignore sharing failure if domain restricts public links
      }
      const url = `https://drive.google.com/thumbnail?id=${fileId}&sz=w400`;
      return {
        success: true,
        avatarUrl: url,
        message: 'Đã tải ảnh đại diện lên Google Drive thành công!',
      };
    }

    throw new Error('Không nhận được File ID từ Drive.');
  } catch (err: any) {
    if (String(base64Data).startsWith('data:image') && String(base64Data).length < 45000) {
      return {
        success: true,
        avatarUrl: base64Data,
        message: 'Đã lưu ảnh đại diện trực tiếp vào hồ sơ!',
      };
    }
    return {
      success: false,
      message: `Không thể tải ảnh lên Google Drive: ${err?.message || 'Lỗi không xác định'}`,
    };
  }
}
