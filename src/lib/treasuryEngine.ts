import {
  buildHeaderIndexMap,
  getCellByHeader,
  type CellValue,
} from './googleSheets';
import {
  normalizeCompare,
  resolveMasterPerson,
  type PersonDirectory,
} from './identity';

export type LedgerTxType = 'TON_DAU_KY' | 'THU' | 'CHI' | 'DIEU_CHINH';

export interface SoThuChiItem {
  rowIndex: number;
  txId: string;
  ngayGd: string;
  loaiGd: LedgerTxType;
  danhMuc: string;
  soTien: number;
  phamViNganh: string;
  nguoiNopNhan: string;
  noiDungLyDo: string;
  chungTuGhiChu: string;
  maPhieuVb: string;
  nguoiTao: string;
  trangThai: 'HOP_LE' | 'DA_HUY';
  createdAt: string;
  updatedAt: string;
}

export interface TreasuryScopeSummary {
  scope: string;
  tongThuQuy5k: number;
  tonDauKy: number;
  tongThuKhac: number;
  tongChi: number;
  dieuChinhTang: number;
  dieuChinhGiam: number;
  tongQuyThucTe: number;
  soGiaoDichHopLe: number;
}

export interface TreasuryReconciliationInfo {
  reconciledAt: string;
  reconciledBy: string;
  scope: string;
  bookBalance: number;
  actualCashCounted: number;
  variance: number;
  note: string;
}

export interface ActualTreasurySummary {
  toanDoan: TreasuryScopeSummary;
  byBranch: Record<string, TreasuryScopeSummary>;
  lastReconciliation: TreasuryReconciliationInfo | null;
}

export function normalizeLedgerScope(raw: unknown): string {
  const clean = String(raw ?? '').trim();
  const norm = normalizeCompare(clean);
  if (!clean || norm === 'all' || norm === 'tat ca' || norm === 'toan doan' || norm === 'toan xu doan') {
    return 'TOAN_DOAN';
  }
  return clean;
}

export function parseSoThuChiRows(rowsWithHeader: CellValue[][]): SoThuChiItem[] {
  const headerMap = buildHeaderIndexMap(rowsWithHeader || []);
  return (rowsWithHeader || [])
    .slice(1)
    .map((r, idx) => {
      const txId = String(getCellByHeader(r, headerMap, 'Tx_ID', 0) || '').trim();
      const rawType = String(getCellByHeader(r, headerMap, 'Loai_GD', 2) || 'THU')
        .trim()
        .toUpperCase();
      const loaiGd: LedgerTxType =
        rawType === 'TON_DAU_KY' || rawType === 'CHI' || rawType === 'DIEU_CHINH'
          ? (rawType as LedgerTxType)
          : 'THU';
      const rawStatus = String(getCellByHeader(r, headerMap, 'Trang_Thai', 11) || 'HOP_LE')
        .trim()
        .toUpperCase();
      const trangThai: 'HOP_LE' | 'DA_HUY' = rawStatus === 'DA_HUY' ? 'DA_HUY' : 'HOP_LE';
      const rawAmt = Number(getCellByHeader(r, headerMap, 'So_Tien', 4) || 0);

      return {
        rowIndex: idx + 2,
        txId,
        ngayGd: String(getCellByHeader(r, headerMap, 'Ngay_GD', 1) || '').trim(),
        loaiGd,
        danhMuc: String(getCellByHeader(r, headerMap, 'Danh_Muc', 3) || '').trim(),
        soTien: Number.isFinite(rawAmt) ? rawAmt : 0,
        phamViNganh: normalizeLedgerScope(getCellByHeader(r, headerMap, 'Pham_Vi_Nganh', 5)),
        nguoiNopNhan: String(getCellByHeader(r, headerMap, 'Nguoi_Nop_Nhan', 6) || '').trim(),
        noiDungLyDo: String(getCellByHeader(r, headerMap, 'Noi_Dung_Ly_Do', 7) || '').trim(),
        chungTuGhiChu: String(getCellByHeader(r, headerMap, 'Chung_Tu_Ghi_Chu', 8) || '').trim(),
        maPhieuVb: String(getCellByHeader(r, headerMap, 'Ma_Phieu_VB', 9) || '').trim(),
        nguoiTao: String(getCellByHeader(r, headerMap, 'Nguoi_Tao', 10) || '').trim(),
        trangThai,
        createdAt: String(getCellByHeader(r, headerMap, 'Created_At', 12) || '').trim(),
        updatedAt: String(getCellByHeader(r, headerMap, 'Updated_At', 13) || '').trim(),
      };
    })
    .filter((item) => Boolean(item.txId || item.noiDungLyDo || item.soTien))
    .reverse();
}

function emptyScopeSummary(scope: string): TreasuryScopeSummary {
  return {
    scope,
    tongThuQuy5k: 0,
    tonDauKy: 0,
    tongThuKhac: 0,
    tongChi: 0,
    dieuChinhTang: 0,
    dieuChinhGiam: 0,
    tongQuyThucTe: 0,
    soGiaoDichHopLe: 0,
  };
}

function finalizeScopeBalance(s: TreasuryScopeSummary): TreasuryScopeSummary {
  s.tongQuyThucTe =
    s.tonDauKy +
    s.tongThuQuy5k +
    s.tongThuKhac +
    s.dieuChinhTang -
    s.tongChi -
    s.dieuChinhGiam;
  return s;
}

export function computeActualTreasurySummary(
  quanLyQuyRowsWithHeader: CellValue[][],
  soThuChiRowsWithHeader: CellValue[][],
  systemConfigRowsWithHeader: CellValue[][],
  directory: PersonDirectory
): ActualTreasurySummary {
  const toanDoan = emptyScopeSummary('TOAN_DOAN');
  const branchBuckets: Record<string, TreasuryScopeSummary> = {
    TOAN_DOAN: toanDoan,
    Chiên: emptyScopeSummary('Chiên'),
    Ấu: emptyScopeSummary('Ấu'),
    Thiếu: emptyScopeSummary('Thiếu'),
    Nghĩa: emptyScopeSummary('Nghĩa'),
    Hiệp: emptyScopeSummary('Hiệp'),
    'Ban Điều Hành': emptyScopeSummary('Ban Điều Hành'),
  };

  const getBranchBucket = (scope: string): TreasuryScopeSummary => {
    const key = normalizeLedgerScope(scope);
    if (!branchBuckets[key]) {
      branchBuckets[key] = emptyScopeSummary(key);
    }
    return branchBuckets[key];
  };

  // 1. Cộng dồn Quỹ 5k đã đóng từ QUAN_LY_QUY
  (quanLyQuyRowsWithHeader || []).slice(1).forEach((r) => {
    const status = String(r[6] || '').trim().toUpperCase();
    if (status !== 'PAID') return;
    const amt = Number(r[5] || 0);
    if (!Number.isFinite(amt) || amt <= 0) return;

    const master = resolveMasterPerson(directory, r[3], r[9]);
    const branch = String(master?.nganh || r[4] || 'Chiên').trim() || 'Chiên';
    toanDoan.tongThuQuy5k += amt;
    if (branch !== 'TOAN_DOAN') {
      getBranchBucket(branch).tongThuQuy5k += amt;
    }
  });

  // 2. Cộng trừ các khoản hợp lệ từ SO_THU_CHI
  const ledgerItems = parseSoThuChiRows(soThuChiRowsWithHeader);
  ledgerItems.forEach((tx) => {
    if (tx.trangThai !== 'HOP_LE') return;
    const amt = Number(tx.soTien || 0);
    if (!Number.isFinite(amt) || amt === 0) return;

    const applyTo = (bucket: TreasuryScopeSummary) => {
      bucket.soGiaoDichHopLe += 1;
      if (tx.loaiGd === 'TON_DAU_KY') {
        bucket.tonDauKy += Math.abs(amt);
      } else if (tx.loaiGd === 'THU') {
        bucket.tongThuKhac += Math.abs(amt);
      } else if (tx.loaiGd === 'CHI') {
        bucket.tongChi += Math.abs(amt);
      } else if (tx.loaiGd === 'DIEU_CHINH') {
        if (amt >= 0) bucket.dieuChinhTang += amt;
        else bucket.dieuChinhGiam += Math.abs(amt);
      }
    };

    applyTo(toanDoan);
    if (tx.phamViNganh !== 'TOAN_DOAN') {
      applyTo(getBranchBucket(tx.phamViNganh));
    }
  });

  Object.values(branchBuckets).forEach(finalizeScopeBalance);

  // 3. Đọc mốc đối soát gần nhất từ SYSTEM_CONFIG
  let lastReconciliation: TreasuryReconciliationInfo | null = null;
  const reconcileRow = (systemConfigRowsWithHeader || [])
    .slice(1)
    .find((r) => String(r[0] || '').trim().toUpperCase() === 'TREASURY_LAST_RECONCILE_JSON');
  if (reconcileRow && reconcileRow[1]) {
    try {
      const parsed = JSON.parse(String(reconcileRow[1]));
      if (parsed && typeof parsed === 'object') {
        lastReconciliation = {
          reconciledAt: String(parsed.reconciledAt || ''),
          reconciledBy: String(parsed.reconciledBy || ''),
          scope: String(parsed.scope || 'TOAN_DOAN'),
          bookBalance: Number(parsed.bookBalance || 0),
          actualCashCounted: Number(parsed.actualCashCounted || 0),
          variance: Number(parsed.variance || 0),
          note: String(parsed.note || ''),
        };
      }
    } catch {
      lastReconciliation = null;
    }
  }

  return {
    toanDoan,
    byBranch: branchBuckets,
    lastReconciliation,
  };
}

const DIGITS_VN = ['không', 'một', 'hai', 'ba', 'bốn', 'năm', 'sáu', 'bảy', 'tám', 'chín'];
const SCALE_VN = ['', 'nghìn', 'triệu', 'tỷ', 'nghìn tỷ', 'triệu tỷ'];

function readThreeDigitsVN(num: number, readZeroHundreds: boolean): string {
  const tram = Math.floor(num / 100);
  const chuc = Math.floor((num % 100) / 10);
  const donvi = num % 10;
  const parts: string[] = [];

  if (tram > 0 || readZeroHundreds) {
    parts.push(`${DIGITS_VN[tram]} trăm`);
  }
  if (chuc > 1) {
    parts.push(`${DIGITS_VN[chuc]} mươi`);
    if (donvi === 1) parts.push('mốt');
    else if (donvi === 4) parts.push('tư');
    else if (donvi === 5) parts.push('lăm');
    else if (donvi > 0) parts.push(DIGITS_VN[donvi]);
  } else if (chuc === 1) {
    parts.push('mười');
    if (donvi === 5) parts.push('lăm');
    else if (donvi > 0) parts.push(DIGITS_VN[donvi]);
  } else if (donvi > 0) {
    if (tram > 0 || readZeroHundreds) parts.push('linh');
    parts.push(DIGITS_VN[donvi]);
  }
  return parts.join(' ').trim();
}

export function docSoTienTiengViet(amount: number): string {
  const n = Math.round(Number(amount));
  if (!Number.isFinite(n)) return '';
  if (n === 0) return 'Không đồng';
  const isNegative = n < 0;
  let absVal = Math.abs(n);

  const groups: number[] = [];
  while (absVal > 0) {
    groups.push(absVal % 1000);
    absVal = Math.floor(absVal / 1000);
  }

  const parts: string[] = [];
  for (let i = groups.length - 1; i >= 0; i--) {
    const val = groups[i];
    if (val === 0) continue;
    const isHighest = i === groups.length - 1;
    const words = readThreeDigitsVN(val, !isHighest);
    if (words) {
      parts.push(SCALE_VN[i] ? `${words} ${SCALE_VN[i]}` : words);
    }
  }

  const joined = parts.join(' ').replace(/\s+/g, ' ').trim();
  const prefixed = isNegative ? `Âm ${joined}` : joined;
  const capitalized = prefixed.charAt(0).toUpperCase() + prefixed.slice(1);
  return `${capitalized} đồng chẵn`;
}
