import { NextResponse } from 'next/server';
import {
  appendSheetRow,
  batchUpdateValues,
  buildHeaderIndexMap,
  colIndexToLetter,
  deleteSheetRow,
  getAllSheetsData,
  getCellByHeader,
  type CellValue,
} from '@/src/lib/googleSheets';
import { normalizeCompare } from '@/src/lib/identity';
import { RBAC, type VerifiedActor } from '@/src/lib/rbac';
import { nowVNString } from '@/src/lib/mailer';
import { buildAuditLogRow } from '@/src/lib/domainEngine';
import { computeActualTreasurySummary } from '@/src/lib/treasuryEngine';
import { todayVN, type BmbsRequestContext } from '../context';
import { jsonError, jsonForbidden, jsonOk } from '../http';

export const ALLOWED_DOC_TYPES = new Set([
  'BIEN_BAN_HOP',
  'PHIEU_THU',
  'PHIEU_CHI',
  'BIEN_BAN_KY_LUAT',
  'KE_HOACH',
  'QUYET_DINH_NHAN_SU',
  'BAO_CAO_TO_TRINH',
]);

export const ALLOWED_DOC_STATUSES = new Set([
  'NHAP',
  'CHO_DUYET',
  'DA_BAN_HANH',
  'DA_HUY',
]);

export interface VanBanItem {
  rowIndex: number;
  docId: string;
  soHieuVb: string;
  loaiVb: string;
  tieuDe: string;
  ngayLap: string;
  phamViNganh: string;
  trangThai: string;
  duLieuFormJson: string;
  noiDungHtml: string;
  lienKetRefId: string;
  nguoiLap: string;
  nguoiDuyet: string;
  createdAt: string;
  updatedAt: string;
}

export function sanitizeHtmlBasic(rawHtml: string): string {
  return String(rawHtml || '')
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<iframe\b[^>]*>[\s\S]*?<\/iframe>/gi, '')
    .replace(/<object\b[^>]*>[\s\S]*?<\/object>/gi, '')
    .replace(/<embed\b[^>]*>/gi, '')
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/javascript:/gi, '');
}

export function parseVanBanRows(rowsWithHeader: CellValue[][]): VanBanItem[] {
  const hMap = buildHeaderIndexMap(rowsWithHeader || []);
  return (rowsWithHeader || [])
    .slice(1)
    .map((r, idx) => ({
      rowIndex: idx + 2,
      docId: String(getCellByHeader(r, hMap, 'Doc_ID', 0) || '').trim(),
      soHieuVb: String(getCellByHeader(r, hMap, 'So_Hieu_VB', 1) || '').trim(),
      loaiVb: String(getCellByHeader(r, hMap, 'Loai_VB', 2) || '').trim(),
      tieuDe: String(getCellByHeader(r, hMap, 'Tieu_De', 3) || '').trim(),
      ngayLap: String(getCellByHeader(r, hMap, 'Ngay_Lap', 4) || '').trim(),
      phamViNganh: String(getCellByHeader(r, hMap, 'Pham_Vi_Nganh', 5) || 'TOAN_DOAN').trim(),
      trangThai: String(getCellByHeader(r, hMap, 'Trang_Thai', 6) || 'NHAP').trim().toUpperCase(),
      duLieuFormJson: String(getCellByHeader(r, hMap, 'Du_Lieu_Form_JSON', 7) || '{}'),
      noiDungHtml: String(getCellByHeader(r, hMap, 'Noi_Dung_HTML', 8) || ''),
      lienKetRefId: String(getCellByHeader(r, hMap, 'Lien_Ket_Ref_ID', 9) || '').trim(),
      nguoiLap: String(getCellByHeader(r, hMap, 'Nguoi_Lap', 10) || '').trim(),
      nguoiDuyet: String(getCellByHeader(r, hMap, 'Nguoi_Duyet', 11) || '').trim(),
      createdAt: String(getCellByHeader(r, hMap, 'Created_At', 12) || '').trim(),
      updatedAt: String(getCellByHeader(r, hMap, 'Updated_At', 13) || '').trim(),
    }))
    .filter((d) => Boolean(d.docId || d.tieuDe))
    .reverse();
}

export function generateNextDocNumber(loaiVb: string, existingRowsWithHeader: CellValue[][]): string {
  const vnNow = new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Ho_Chi_Minh' }));
  const yyyy = vnNow.getFullYear();
  const mm = String(vnNow.getMonth() + 1).padStart(2, '0');
  const existingSameTypeCount = (existingRowsWithHeader || [])
    .slice(1)
    .filter((r) => String(r[2] || '').trim().toUpperCase() === loaiVb).length;
  const seq2 = String(existingSameTypeCount + 1).padStart(2, '0');
  const seq3 = String(existingSameTypeCount + 1).padStart(3, '0');

  if (loaiVb === 'PHIEU_THU') return `PT-${yyyy}${mm}-${seq3}`;
  if (loaiVb === 'PHIEU_CHI') return `PC-${yyyy}${mm}-${seq3}`;
  if (loaiVb === 'BIEN_BAN_HOP') return `${seq2}/${yyyy}/BB-TNTT`;
  if (loaiVb === 'BIEN_BAN_KY_LUAT') return `${seq2}/${yyyy}/BBKL-TNTT`;
  if (loaiVb === 'KE_HOACH') return `${seq2}/${yyyy}/KH-TNTT`;
  if (loaiVb === 'QUYET_DINH_NHAN_SU') return `${seq2}/${yyyy}/QĐ-TNTT`;
  return `${seq2}/${yyyy}/BC-TNTT`;
}

export async function createLinkedVoucherDocument(params: {
  existingDocRows: CellValue[][];
  loaiVb: 'PHIEU_THU' | 'PHIEU_CHI';
  tieuDe: string;
  ngayLap: string;
  phamViNganh: string;
  formJson: Record<string, unknown>;
  noiDungHtml: string;
  lienKetRefId: string;
  actor: VerifiedActor;
}): Promise<{ docId: string; soHieuVb: string }> {
  const docId = `DOC-${Date.now()}-${Math.floor(10 + Math.random() * 89)}`;
  const soHieuVb = generateNextDocNumber(params.loaiVb, params.existingDocRows);
  const nowStr = nowVNString();
  await appendSheetRow('VAN_BAN_HANH_CHINH', [
    docId,
    soHieuVb,
    params.loaiVb,
    params.tieuDe,
    params.ngayLap || todayVN(),
    params.phamViNganh || 'TOAN_DOAN',
    'DA_BAN_HANH',
    JSON.stringify(params.formJson || {}).slice(0, 45000),
    sanitizeHtmlBasic(params.noiDungHtml),
    params.lienKetRefId,
    params.actor.fullName,
    params.actor.fullName,
    nowStr,
    nowStr,
  ]);
  return { docId, soHieuVb };
}

function canActorAccessDocScope(actor: VerifiedActor, scope: string): boolean {
  const norm = normalizeCompare(scope);
  if (
    actor.isAdmin ||
    actor.isBdh ||
    actor.isSecretary ||
    actor.isTreasurer ||
    actor.isClergy ||
    actor.hasAllBranchScope
  ) {
    return true;
  }
  if (!norm || norm === 'toan doan' || norm === 'toan_doan' || norm === 'tat ca' || norm === 'all') {
    return false;
  }
  return RBAC.canAccessBranch(actor, scope);
}

export async function handleApiLayDanhSachVanBan(
  ctx: BmbsRequestContext
): Promise<NextResponse> {
  const { args, allData, getActor } = ctx;
  const actor = getActor([]);
  if (!RBAC.canManageDocuments(actor)) {
    return jsonForbidden('Bạn không có quyền truy cập kho Văn bản Hành chính!');
  }

  const [filter] = args;
  let docs = parseVanBanRows(allData.VAN_BAN_HANH_CHINH || []);
  docs = docs.filter((d) => canActorAccessDocScope(actor!, d.phamViNganh));

  if (filter?.loaiVb && filter.loaiVb !== 'ALL') {
    docs = docs.filter((d) => d.loaiVb === String(filter.loaiVb).toUpperCase());
  }
  if (filter?.trangThai && filter.trangThai !== 'ALL') {
    docs = docs.filter((d) => d.trangThai === String(filter.trangThai).toUpperCase());
  }
  if (filter?.phamViNganh && filter.phamViNganh !== 'ALL') {
    docs = docs.filter(
      (d) => normalizeCompare(d.phamViNganh) === normalizeCompare(filter.phamViNganh)
    );
  }
  if (filter?.keyword) {
    const kw = normalizeCompare(filter.keyword);
    docs = docs.filter(
      (d) =>
        normalizeCompare(d.tieuDe).includes(kw) ||
        normalizeCompare(d.soHieuVb).includes(kw) ||
        normalizeCompare(d.nguoiLap).includes(kw)
    );
  }

  return jsonOk({ success: true, docs });
}

export async function handleApiLuuVanBanHanhChinh(
  ctx: BmbsRequestContext
): Promise<NextResponse> {
  const { args, allData, getActor } = ctx;
  const actor = getActor([]);
  if (!RBAC.canManageDocuments(actor)) {
    return jsonForbidden('Bạn không có quyền soạn thảo Văn bản Hành chính!');
  }

  const [payload] = args;
  const loaiVb = String(payload?.loaiVb || 'BIEN_BAN_HOP').trim().toUpperCase();
  if (!ALLOWED_DOC_TYPES.has(loaiVb)) {
    return jsonError(`Loại văn bản [${loaiVb}] không hợp lệ.`);
  }
  const tieuDe = String(payload?.tieuDe || '').trim();
  if (!tieuDe) {
    return jsonError('Vui lòng nhập Tiêu đề văn bản!');
  }
  const phamViNganh = String(payload?.phamViNganh || actor!.nganh || 'TOAN_DOAN').trim();
  if (!canActorAccessDocScope(actor!, phamViNganh)) {
    return jsonForbidden(`Bạn không có quyền lập văn bản cho phạm vi [${phamViNganh}]!`);
  }

  const requestedStatus = String(payload?.trangThai || 'NHAP').trim().toUpperCase();
  const safeStatus = ALLOWED_DOC_STATUSES.has(requestedStatus) ? requestedStatus : 'NHAP';
  if (
    safeStatus === 'DA_BAN_HANH' &&
    !RBAC.canApproveDocuments(actor) &&
    !(
      (loaiVb === 'PHIEU_THU' || loaiVb === 'PHIEU_CHI') &&
      RBAC.canManageTreasury(actor)
    )
  ) {
    return jsonForbidden('Bạn chỉ được lưu Bản nháp hoặc Gửi duyệt; chỉ BĐH/Admin mới được Ban hành!');
  }

  const docRowsAll = allData.VAN_BAN_HANH_CHINH || [];
  const docHeaderMap = buildHeaderIndexMap(docRowsAll);
  const nowStr = nowVNString();
  const formJsonStr =
    typeof payload?.duLieuFormJson === 'string'
      ? payload.duLieuFormJson
      : JSON.stringify(payload?.formData || {});
  const safeHtml = sanitizeHtmlBasic(String(payload?.noiDungHtml || ''));
  const ngayLap = String(payload?.ngayLap || todayVN()).trim();
  const lienKetRefId = String(payload?.lienKetRefId || '').trim();
  const rowIndex = Number(payload?.rowIndex || 0);

  if (rowIndex >= 2 && rowIndex <= docRowsAll.length) {
    const existing = docRowsAll[rowIndex - 1];
    const docId = String(existing[0] || `DOC-${Date.now()}`).trim();
    const soHieuVb = String(payload?.soHieuVb || existing[1] || '').trim();
    const colEnd = colIndexToLetter(Math.max(14, docRowsAll[0]?.length || 14));
    await batchUpdateValues([
      {
        range: `VAN_BAN_HANH_CHINH!B${rowIndex}:${colEnd}${rowIndex}`,
        values: [
          [
            soHieuVb,
            loaiVb,
            tieuDe,
            ngayLap,
            phamViNganh,
            safeStatus,
            formJsonStr.slice(0, 45000),
            safeHtml,
            lienKetRefId,
            String(getCellByHeader(existing, docHeaderMap, 'Nguoi_Lap', 10) || actor!.fullName),
            safeStatus === 'DA_BAN_HANH'
              ? actor!.fullName
              : String(getCellByHeader(existing, docHeaderMap, 'Nguoi_Duyet', 11) || ''),
            String(getCellByHeader(existing, docHeaderMap, 'Created_At', 12) || nowStr),
            nowStr,
          ],
        ],
      },
    ]);
    await appendSheetRow(
      'AUDIT_LOGS',
      buildAuditLogRow(
        actor!,
        'SAVE_DOCUMENT',
        'VAN_BAN_HANH_CHINH',
        docId,
        `Cập nhật văn bản [${soHieuVb}] (${tieuDe}) -> ${safeStatus}`
      )
    );
    return jsonOk({
      success: true,
      message: `Đã cập nhật văn bản [${soHieuVb}]!`,
      doc: { docId, soHieuVb, loaiVb, tieuDe, trangThai: safeStatus, rowIndex },
    });
  }

  const docId = `DOC-${Date.now()}-${Math.floor(10 + Math.random() * 89)}`;
  const soHieuVb =
    String(payload?.soHieuVb || '').trim() || generateNextDocNumber(loaiVb, docRowsAll);

  await appendSheetRow('VAN_BAN_HANH_CHINH', [
    docId,
    soHieuVb,
    loaiVb,
    tieuDe,
    ngayLap,
    phamViNganh,
    safeStatus,
    formJsonStr.slice(0, 45000),
    safeHtml,
    lienKetRefId,
    actor!.fullName,
    safeStatus === 'DA_BAN_HANH' ? actor!.fullName : '',
    nowStr,
    nowStr,
  ]);

  await appendSheetRow(
    'AUDIT_LOGS',
    buildAuditLogRow(
      actor!,
      'SAVE_DOCUMENT',
      'VAN_BAN_HANH_CHINH',
      docId,
      `Lập văn bản [${soHieuVb}] (${loaiVb}): ${tieuDe}`
    )
  );

  return jsonOk({
    success: true,
    message: `Đã lưu văn bản [${soHieuVb}] (${safeStatus})!`,
    doc: { docId, soHieuVb, loaiVb, tieuDe, trangThai: safeStatus },
  });
}

export async function handleApiDoiTrangThaiVanBan(
  ctx: BmbsRequestContext
): Promise<NextResponse> {
  const { args, allData, getActor } = ctx;
  const actor = getActor([]);
  if (!RBAC.canManageDocuments(actor)) {
    return jsonForbidden('Bạn không có quyền cập nhật trạng thái văn bản!');
  }

  const [payload] = args;
  const rowIndex = Number(payload?.rowIndex || 0);
  const rows = allData.VAN_BAN_HANH_CHINH || [];
  if (!rowIndex || rowIndex < 2 || rowIndex > rows.length) {
    return jsonError('Không tìm thấy văn bản cần đổi trạng thái.');
  }

  const row = rows[rowIndex - 1];
  const loaiVb = String(row[2] || '').trim().toUpperCase();
  const nextStatus = String(payload?.trangThai || '').trim().toUpperCase();
  if (!ALLOWED_DOC_STATUSES.has(nextStatus)) {
    return jsonError(`Trạng thái [${nextStatus}] không hợp lệ.`);
  }

  if (
    (nextStatus === 'DA_BAN_HANH' || nextStatus === 'DA_HUY') &&
    !RBAC.canApproveDocuments(actor) &&
    !((loaiVb === 'PHIEU_THU' || loaiVb === 'PHIEU_CHI') && RBAC.canManageTreasury(actor))
  ) {
    return jsonForbidden('Chỉ Ban Điều Hành, Cha Tuyên Úy hoặc Admin mới có quyền Ban hành / Hủy văn bản!');
  }

  const nowStr = nowVNString();
  await batchUpdateValues([
    { range: `VAN_BAN_HANH_CHINH!G${rowIndex}`, values: [[nextStatus]] },
    {
      range: `VAN_BAN_HANH_CHINH!L${rowIndex}`,
      values: [[nextStatus === 'DA_BAN_HANH' ? actor!.fullName : row[11] || '']],
    },
    { range: `VAN_BAN_HANH_CHINH!N${rowIndex}`, values: [[nowStr]] },
  ]);

  await appendSheetRow(
    'AUDIT_LOGS',
    buildAuditLogRow(
      actor!,
      'UPDATE_DOCUMENT_STATUS',
      'VAN_BAN_HANH_CHINH',
      String(row[0] || `Row ${rowIndex}`),
      `Đổi trạng thái văn bản [${row[1]}] sang ${nextStatus}`
    )
  );

  return jsonOk({
    success: true,
    message: `Đã chuyển văn bản [${row[1]}] sang trạng thái [${nextStatus}]!`,
  });
}

export async function handleApiXoaVanBanHanhChinh(
  ctx: BmbsRequestContext
): Promise<NextResponse> {
  const { args, allData, getActor } = ctx;
  const actor = getActor([]);
  if (!RBAC.canManageDocuments(actor)) {
    return jsonForbidden('Bạn không có quyền xóa văn bản!');
  }

  const [payload] = args;
  const rowIndex = Number(payload?.rowIndex || 0);
  const mode = String(payload?.mode || 'SOFT').trim().toUpperCase();
  const rows = allData.VAN_BAN_HANH_CHINH || [];
  if (!rowIndex || rowIndex < 2 || rowIndex > rows.length) {
    return jsonError('Không tìm thấy văn bản cần xóa.');
  }

  const row = rows[rowIndex - 1];
  const isDraftAuthor =
    String(row[6] || 'NHAP').toUpperCase() === 'NHAP' &&
    normalizeCompare(row[10]) === normalizeCompare(actor!.fullName);
  if (!RBAC.canApproveDocuments(actor) && !isDraftAuthor) {
    return jsonForbidden('Bạn chỉ được xóa Bản nháp do chính mình lập!');
  }

  if (mode === 'HARD') {
    if (!RBAC.canSuperAdmin(actor)) {
      return jsonForbidden('Chỉ System Admin mới được xóa vĩnh viễn dòng văn bản!');
    }
    await deleteSheetRow('VAN_BAN_HANH_CHINH', rowIndex);
  } else {
    await batchUpdateValues([
      { range: `VAN_BAN_HANH_CHINH!G${rowIndex}`, values: [['DA_HUY']] },
      { range: `VAN_BAN_HANH_CHINH!N${rowIndex}`, values: [[nowVNString()]] },
    ]);
  }

  await appendSheetRow(
    'AUDIT_LOGS',
    buildAuditLogRow(
      actor!,
      'DELETE_DOCUMENT',
      'VAN_BAN_HANH_CHINH',
      String(row[0] || `Row ${rowIndex}`),
      `${mode === 'HARD' ? 'Xóa vĩnh viễn' : 'Hủy'} văn bản [${row[1]}] (${row[3]})`
    )
  );

  return jsonOk({
    success: true,
    message: mode === 'HARD' ? 'Đã xóa vĩnh viễn văn bản!' : `Đã hủy văn bản [${row[1]}]!`,
  });
}

export async function handleApiLaySoLieuBaoCaoTuDong(
  ctx: BmbsRequestContext
): Promise<NextResponse> {
  const { allData, directory, sysConfig, getActor } = ctx;
  const actor = getActor([]);
  if (!RBAC.canManageDocuments(actor)) {
    return jsonForbidden('Bạn không có quyền lấy số liệu báo cáo tổng kết!');
  }

  const freshData = allData.VAN_BAN_HANH_CHINH ? allData : await getAllSheetsData();
  const activeMasters = directory.masters.filter(
    (m) => !m.isExemptSystemAccount && m.activityStatus === 'Đang phục vụ'
  );
  const byBranchCount: Record<string, number> = {};
  let totalScore = 0;
  activeMasters.forEach((m) => {
    byBranchCount[m.nganh] = (byBranchCount[m.nganh] || 0) + 1;
    totalScore += Number(m.diligenceScore ?? 90);
  });

  const lichRows = (freshData.LICH || []).slice(1);
  const doneOnTime = lichRows.filter((r) => String(r[7] || '').trim() === 'Đúng giờ').length;
  const khshRows = (freshData.KH_SINH_HOAT || []).slice(1);
  const khshCount = khshRows.length;

  const khshByBranch: Record<string, { total: number; onTime: number; late: number }> = {
    Chiên: { total: 0, onTime: 0, late: 0 },
    Ấu: { total: 0, onTime: 0, late: 0 },
    Thiếu: { total: 0, onTime: 0, late: 0 },
    Nghĩa: { total: 0, onTime: 0, late: 0 },
  };
  khshRows.forEach((r) => {
    const ng = String(r[4] || '').trim();
    const bucketKey = Object.keys(khshByBranch).find((k) => ng.includes(k));
    if (!bucketKey) return;
    khshByBranch[bucketKey].total += 1;
    const flag = normalizeCompare(r[14] || 'Đúng hạn');
    if (flag.includes('tre')) khshByBranch[bucketKey].late += 1;
    else khshByBranch[bucketKey].onTime += 1;
  });

  const quyRows = (freshData.QUAN_LY_QUY || []).slice(1);
  let cashTotal = 0;
  let transferTotal = 0;
  let paidCount = 0;
  quyRows.forEach((r) => {
    if (String(r[6] || '').trim().toUpperCase() !== 'PAID') return;
    const amt = Number(r[5] || 0);
    if (!Number.isFinite(amt) || amt <= 0) return;
    paidCount += 1;
    const methodNorm = normalizeCompare(r[7] || 'Cash');
    if (methodNorm.includes('transfer') || methodNorm.includes('chuyen') || methodNorm.includes('momo')) {
      transferTotal += amt;
    } else {
      cashTotal += amt;
    }
  });

  const recentShiftIssues = (freshData.KY_LUAT || [])
    .slice(1)
    .filter((r) => {
      const status = String(r[11] || 'ACTIVE').trim().toUpperCase();
      if (status === 'REVERTED') return false;
      const loaiNorm = normalizeCompare(r[5] || '');
      return loaiNorm.includes('tre') || loaiNorm.includes('vang') || loaiNorm.includes('bo ca');
    })
    .slice(-8)
    .reverse()
    .map((r) => ({
      ngay: String(r[2] || '').trim(),
      name: String(r[3] || '').trim(),
      nganh: String(r[4] || '').trim(),
      loai: String(r[5] || '').trim(),
      lyDo: String(r[6] || '').trim(),
    }));

  const treasury = computeActualTreasurySummary(
    freshData.QUAN_LY_QUY || [],
    freshData.SO_THU_CHI || [],
    freshData.SYSTEM_CONFIG || [],
    directory
  );

  return jsonOk({
    success: true,
    stats: {
      currentTerm: sysConfig.CURRENT_TERM,
      generatedAt: nowVNString(),
      totalActiveLeaders: activeMasters.length,
      byBranchCount,
      avgDiligenceScore:
        activeMasters.length > 0 ? Math.round((totalScore / activeMasters.length) * 10) / 10 : 0,
      totalCurrentShifts: lichRows.length,
      shiftsOnTime: doneOnTime,
      totalKhshSubmitted: khshCount,
      khshByBranch,
      duesBreakdown: { cashTotal, transferTotal, paidCount },
      recentShiftIssues,
      treasuryToanDoan: treasury.toanDoan,
    },
  });
}
