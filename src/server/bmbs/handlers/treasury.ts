import { NextResponse } from 'next/server';
import {
  appendSheetRow,
  appendSheetRows,
  batchUpdateValues,
  buildHeaderIndexMap,
  colIndexToLetter,
  deleteSheetRow,
  getAllSheetsData,
  getCellByHeader,
  invalidateSheetsCache,
  parseStrictAmount,
  updateSheetRange,
  type CellValue,
} from '@/src/lib/googleSheets';
import {
  buildPersonDirectory,
  normalizeCompare,
  resolveMasterPerson,
  resolvePersonId,
  stripRoleTagsFromName,
} from '@/src/lib/identity';
import { RBAC } from '@/src/lib/rbac';
import { buildNotificationRow, nowVNString } from '@/src/lib/mailer';
import { buildAuditLogRow } from '@/src/lib/domainEngine';
import {
  computeActualTreasurySummary,
  docSoTienTiengViet,
  normalizeLedgerScope,
  parseSoThuChiRows,
  type LedgerTxType,
} from '@/src/lib/treasuryEngine';
import {
  refreshAndRecomputeStats,
  scheduleBackgroundEmail,
  todayVN,
  type BmbsRequestContext,
} from '../context';
import { createLinkedVoucherDocument } from './documents';
import { jsonError, jsonForbidden, jsonOk } from '../http';

export async function handleApiGhiNhanThuQuy(ctx: BmbsRequestContext): Promise<NextResponse> {
  const { args, allData, directory, sysConfig, getActor } = ctx;
  const [, , callerArgName, , payload] = args;
  const actor = getActor([callerArgName]);
  if (!RBAC.canManageTreasury(actor)) {
    return jsonForbidden('Bạn không có quyền ghi nhận Quỹ 5k!');
  }

  const master = resolveMasterPerson(directory, payload?.memberName, payload?.personId);
  const canonicalName =
    master?.canonicalName || stripRoleTagsFromName(payload?.memberName) || payload?.memberName;
  const targetPid = master?.personId || resolvePersonId(directory, payload?.memberName, payload?.personId);
  const targetBranch = String(payload?.branch || master?.nganh || actor!.nganh).trim();

  if (!RBAC.canManageAllTreasuryBranches(actor) && targetBranch !== actor!.nganh) {
    return jsonForbidden(`Bạn chỉ được quản lý Quỹ 5k của Ngành ${actor!.nganh}!`);
  }

  const rows = (allData.QUAN_LY_QUY || []).slice(1);
  const pStatus = String(payload?.paymentStatus || 'PAID').toUpperCase();
  const amt = pStatus === 'PAID' ? Number(payload?.amountPaid ?? sysConfig.DUES_WEEKLY_RATE) : 0;

  let matchedRowIndex = -1;
  for (let i = 0; i < rows.length; i++) {
    const rowPid = resolvePersonId(directory, rows[i][3], rows[i][9]);
    if (
      normalizeCompare(rows[i][2]) === normalizeCompare(payload?.billingCycle) &&
      rowPid === targetPid
    ) {
      matchedRowIndex = i + 2;
      break;
    }
  }

  if (matchedRowIndex >= 2) {
    await updateSheetRange(`QUAN_LY_QUY!B${matchedRowIndex}:J${matchedRowIndex}`, [
      [
        nowVNString(),
        payload.billingCycle,
        canonicalName,
        targetBranch,
        amt,
        pStatus,
        payload.paymentMethod || 'Cash',
        actor!.fullName,
        targetPid,
      ],
    ]);
  } else {
    await appendSheetRow('QUAN_LY_QUY', [
      `Q-${Date.now()}`,
      nowVNString(),
      payload.billingCycle,
      canonicalName,
      targetBranch,
      amt,
      pStatus,
      payload.paymentMethod || 'Cash',
      actor!.fullName,
      targetPid,
    ]);
  }

  await appendSheetRow(
    'AUDIT_LOGS',
    buildAuditLogRow(
      actor!,
      'RECORD_DUES',
      'QUAN_LY_QUY',
      `${targetPid} | ${payload.billingCycle}`,
      `Cập nhật Quỹ 5k [${payload.billingCycle}] cho ${canonicalName}: ${pStatus} (${amt}đ)`,
      { personId: targetPid, amt, pStatus }
    )
  );

  await refreshAndRecomputeStats(sysConfig);

  return jsonOk({
    success: true,
    message: `Đã ghi nhận Quỹ 5k [${payload.billingCycle}] cho ${canonicalName} (${pStatus})!`,
  });
}

export async function handleApiChotThuQuyHangLoat(
  ctx: BmbsRequestContext
): Promise<NextResponse> {
  const { args, allData, directory, sysConfig, getActor } = ctx;
  const [, , callerArgName, , payload] = args;
  const actor = getActor([callerArgName]);
  if (!RBAC.canManageTreasury(actor)) {
    return jsonForbidden('Bạn không có quyền chốt sổ Quỹ 5k hàng loạt!');
  }

  const billingCycle = String(payload?.billingCycle || '').trim();
  const targetBranch = String(payload?.branch || actor!.nganh).trim();
  const normBranch = normalizeCompare(targetBranch);
  if (
    !RBAC.canManageAllTreasuryBranches(actor) &&
    (normBranch === 'all' || normBranch === 'tat ca' || targetBranch !== actor!.nganh)
  ) {
    return jsonForbidden(`Bạn chỉ được chốt Quỹ 5k cho Ngành ${actor!.nganh}!`);
  }

  const rawItems: any[] = Array.isArray(payload?.items) ? payload.items : [];
  // Khử trùng lặp ngay trong payload theo Person_ID
  const dedupedItemsMap = new Map<string, any>();
  let crossBranchViolation = false;
  rawItems.forEach((item) => {
    const master = resolveMasterPerson(directory, item.memberName, item.personId);
    if (master?.isExemptSystemAccount) return;
    const pid = master?.personId || resolvePersonId(directory, item.memberName, item.personId);
    const resolvedBranch = master?.nganh || item.branch || targetBranch;
    if (!RBAC.canManageAllTreasuryBranches(actor) && resolvedBranch !== actor!.nganh) {
      crossBranchViolation = true;
      return;
    }
    if (!dedupedItemsMap.has(pid)) {
      dedupedItemsMap.set(pid, {
        ...item,
        personId: pid,
        memberName:
          master?.canonicalName || stripRoleTagsFromName(item.memberName) || item.memberName,
        branch: resolvedBranch,
      });
    }
  });

  if (crossBranchViolation) {
    return jsonForbidden(`Bạn chỉ được chốt Quỹ 5k cho nhân sự thuộc Ngành ${actor!.nganh}!`);
  }

  const existingMap = new Map<string, number>();
  (allData.QUAN_LY_QUY || []).slice(1).forEach((r, idx) => {
    const rowPid = resolvePersonId(directory, r[3], r[9]);
    const key = `${normalizeCompare(r[2])}__${rowPid}`;
    if (!existingMap.has(key)) existingMap.set(key, idx + 2);
  });

  const updates: { range: string; values: CellValue[][] }[] = [];
  const newRows: CellValue[][] = [];
  const nowStr = nowVNString();
  const tsPrefix = `Q-${Date.now()}`;
  let idxCounter = 0;

  dedupedItemsMap.forEach((item) => {
    idxCounter++;
    const pStatus = String(item.paymentStatus || 'PAID').toUpperCase();
    const amt = pStatus === 'PAID' ? Number(item.amountPaid ?? sysConfig.DUES_WEEKLY_RATE) : 0;
    const key = `${normalizeCompare(billingCycle)}__${item.personId}`;
    const existingRow = existingMap.get(key);

    if (existingRow) {
      updates.push({
        range: `QUAN_LY_QUY!B${existingRow}:J${existingRow}`,
        values: [
          [
            nowStr,
            billingCycle,
            item.memberName,
            item.branch,
            amt,
            pStatus,
            item.paymentMethod || 'Cash',
            actor!.fullName,
            item.personId,
          ],
        ],
      });
    } else {
      newRows.push([
        `${tsPrefix}-${String(idxCounter).padStart(2, '0')}`,
        nowStr,
        billingCycle,
        item.memberName,
        item.branch,
        amt,
        pStatus,
        item.paymentMethod || 'Cash',
        actor!.fullName,
        item.personId,
      ]);
    }
  });

  if (updates.length > 0) await batchUpdateValues(updates);
  if (newRows.length > 0) await appendSheetRows('QUAN_LY_QUY', newRows);

  await appendSheetRow(
    'AUDIT_LOGS',
    buildAuditLogRow(
      actor!,
      'BATCH_DUES',
      'QUAN_LY_QUY',
      `${billingCycle} | ${targetBranch}`,
      `Chốt sổ Quỹ 5k [${billingCycle}]: Cập nhật ${updates.length}, Thêm mới ${newRows.length}`,
      { billingCycle, targetBranch }
    )
  );

  await refreshAndRecomputeStats(sysConfig);

  return jsonOk({
    success: true,
    message: `Đã chốt sổ Quỹ 5k [${billingCycle}] (Cập nhật: ${updates.length}, Tạo mới: ${newRows.length}, đã khử trùng lặp theo Person_ID)!`,
  });
}

export async function handleApiXoaGiaoDichQuy(ctx: BmbsRequestContext): Promise<NextResponse> {
  const { args, allData, sysConfig, getActor } = ctx;
  const [, , callerArgName, , rowIndex] = args;
  const actor = getActor([callerArgName]);
  if (!RBAC.canManageTreasury(actor)) {
    return jsonForbidden('Bạn không có quyền xóa giao dịch Quỹ 5k!');
  }
  const rIdx = Number(rowIndex);
  const row = (allData.QUAN_LY_QUY || [])[rIdx - 1];
  if (!row) return jsonError('Không tìm thấy giao dịch cần xóa.');
  if (!RBAC.canManageAllTreasuryBranches(actor) && String(row[4] || '').trim() !== actor!.nganh) {
    return jsonForbidden(`Bạn chỉ được xóa giao dịch thuộc Ngành ${actor!.nganh}!`);
  }
  await deleteSheetRow('QUAN_LY_QUY', rIdx);
  await appendSheetRow(
    'AUDIT_LOGS',
    buildAuditLogRow(
      actor!,
      'DELETE_DUES',
      'QUAN_LY_QUY',
      `Row ${rIdx}`,
      `Xóa giao dịch quỹ [${row[0]}] của ${row[3]}`
    )
  );
  await refreshAndRecomputeStats(sysConfig);
  return jsonOk({ success: true, message: 'Đã xóa giao dịch quỹ và cập nhật lại số dư!' });
}

export async function handleApiGuiNhacQuy5k(ctx: BmbsRequestContext): Promise<NextResponse> {
  const { args, allData, directory, sysConfig, getActor } = ctx;
  const [payload] = args;
  const actor = getActor([payload?.callerName]);
  if (!RBAC.canManageTreasury(actor)) {
    return jsonForbidden('Bạn không có quyền gửi nhắc Quỹ 5k!');
  }
  const billingCycle = String(payload?.billingCycle || '').trim();
  const targetBranch = String(payload?.branch || actor!.nganh || 'Tất cả').trim();
  const normBranch = normalizeCompare(targetBranch);
  if (
    !RBAC.canManageAllTreasuryBranches(actor) &&
    (normBranch === 'tat ca' || normBranch === 'all' || targetBranch !== actor!.nganh)
  ) {
    return jsonForbidden(`Bạn chỉ được gửi nhắc Quỹ 5k cho Ngành ${actor!.nganh}!`);
  }

  const paidSet = new Set<string>();
  (allData.QUAN_LY_QUY || []).slice(1).forEach((r) => {
    if (
      normalizeCompare(r[2]) === normalizeCompare(billingCycle) &&
      String(r[6] || '').toUpperCase() === 'PAID'
    ) {
      paidSet.add(resolvePersonId(directory, r[3], r[9]));
    }
  });

  const unpaidMasters = directory.masters.filter((m) => {
    if (m.isExemptSystemAccount || m.capBac === 'Huynh trưởng Đồng hành') return false;
    if (m.activityStatus !== 'Đang phục vụ') return false;
    if (normBranch !== 'tat ca' && normBranch !== 'all' && m.nganh !== targetBranch) return false;
    return !paidSet.has(m.personId);
  });

  const notifRows = unpaidMasters.map((m, idx) =>
    buildNotificationRow(
      m.canonicalName,
      m.personId,
      `[Quỹ 5k Xứ Đoàn] Nhắc nhẹ kỳ ${billingCycle}`,
      `Thân gửi Trưởng ${m.canonicalName}, Ban Thủ Quỹ thân mời Trưởng hoàn tất Quỹ 5k (${sysConfig.DUES_WEEKLY_RATE.toLocaleString('vi-VN')}đ) kỳ ${billingCycle} để cùng xây dựng sinh hoạt chung cho các em Thiếu nhi. Xin cám ơn tấm lòng Phụng sự của Trưởng!`,
      String(idx + 1)
    )
  );

  if (notifRows.length > 0) {
    await appendSheetRows('THONG_BAO', notifRows);
    const emails = unpaidMasters.map((m) => m.email).filter(Boolean);
    if (emails.length > 0) {
      scheduleBackgroundEmail(
        {
          to: emails,
          subject: `[Xứ Đoàn GX Bến Siêu] Hiệp thông hoàn tất Quỹ 5k kỳ ${billingCycle}`,
          heading: 'Lời Nhắc Nhẹ Quỹ Sinh Hoạt Ban Huynh Trưởng',
          bodyLines: [
            `Quý Trưởng thân mến,`,
            `Để chuẩn bị tốt cho các sinh hoạt Giáo lý và Phong trào của Xứ Đoàn, Ban Thủ Quỹ thân mời các Trưởng chưa hoàn tất <b>Quỹ 5k (${sysConfig.DUES_WEEKLY_RATE.toLocaleString('vi-VN')}đ)</b> cho kỳ <b>${billingCycle}</b> vui lòng đóng trực tiếp hoặc chuyển khoản cho Thủ Quỹ Ngành nhé.`,
            `Xin Chúa chúc lành cho những hy sinh thầm lặng của quý Trưởng!`,
          ],
          flags: sysConfig,
          categoryKey: 'EMAIL_ON_DUES',
        },
        'apiGuiNhacQuy5k'
      );
    }
  }

  return jsonOk({
    success: true,
    message: `Đã gửi lời nhắc bác ái tới ${unpaidMasters.length} Trưởng chưa hoàn tất Quỹ 5k kỳ [${billingCycle}]!`,
  });
}

const ALLOWED_LEDGER_TYPES = new Set<LedgerTxType>(['TON_DAU_KY', 'THU', 'CHI', 'DIEU_CHINH']);

function buildVoucherPreviewHtml(params: {
  loaiVb: 'PHIEU_THU' | 'PHIEU_CHI';
  ngayGd: string;
  nguoiNopNhan: string;
  phamViNganh: string;
  noiDung: string;
  soTien: number;
  soTienChu: string;
  nguoiLap: string;
  chungTuKemTheo?: string;
  paymentMethod?: string;
}): string {
  const isThu = params.loaiVb === 'PHIEU_THU';
  const isTransfer = String(params.paymentMethod || '').toUpperCase().includes('CHUYEN');
  const scopeLabel =
    params.phamViNganh === 'TOAN_DOAN' ? 'Toàn Xứ Đoàn' : `Ngành ${params.phamViNganh}`;
  return `<div class="v4-a4-paper v4-a4-voucher">
    <div style="text-align:center;line-height:1.35;">
      <div style="font-size:12pt;font-weight:700;text-transform:uppercase;">PHONG TRÀO THIẾU NHI THÁNH THỂ VIỆT NAM</div>
      <div style="font-size:13pt;font-weight:700;text-transform:uppercase;">XỨ ĐOÀN LÒNG CHÚA THƯƠNG XÓT – GIÁO XỨ BẾN SIÊU</div>
      <div style="margin:2px 0;">***</div>
    </div>
    <p style="text-align:right;font-style:italic;margin:6px 0 8px;">Bến Siêu, ngày ${params.ngayGd}</p>
    <h2 style="text-align:center;font-size:15pt;font-weight:700;text-transform:uppercase;margin:6px 0 12px;">${isThu ? 'PHIẾU THU QUỸ XỨ ĐOÀN' : 'PHIẾU CHI QUỸ XỨ ĐOÀN'}</h2>
    <p><strong>Hình thức thanh toán:</strong> Tiền mặt ${!isTransfer ? '☑' : '□'} &nbsp;&nbsp;|&nbsp;&nbsp; Chuyển khoản ${isTransfer ? '☑' : '□'}</p>
    <p><strong>Ngành / Ban liên quan:</strong> ${scopeLabel}</p>
    <p><strong>${isThu ? 'Họ và tên người nộp tiền' : 'Họ và tên người nhận tiền'}:</strong> ${params.nguoiNopNhan}</p>
    <p><strong>Lý do ${isThu ? 'thu' : 'chi'}:</strong> ${params.noiDung}</p>
    <p><strong>Số tiền:</strong> <b>${params.soTien.toLocaleString('vi-VN')} VNĐ</b></p>
    <p><strong>Viết bằng chữ:</strong> <em>${params.soTienChu}</em></p>
    <p><strong>Chứng từ kèm theo:</strong> ${params.chungTuKemTheo || 'Không có'}</p>
    <table class="v4-a4-sig-table" style="width:100%;border:none;border-collapse:collapse;margin-top:22px;">
      <tr>
        <td style="border:none;text-align:center;width:33.3%;vertical-align:top;"><b>TM. BAN ĐIỀU HÀNH</b><br/><i>(Ký, ghi rõ họ tên)</i><br/><br/><br/><b>Maria Huỳnh Thị Ngọc Linh</b></td>
        <td style="border:none;text-align:center;width:33.3%;vertical-align:top;"><b>THỦ QUỸ / NGƯỜI LẬP</b><br/><i>(Ký, ghi rõ họ tên)</i><br/><br/><br/><b>${params.nguoiLap || 'Maria Nguyễn Thị Minh Thùy'}</b></td>
        <td style="border:none;text-align:center;width:33.4%;vertical-align:top;"><b>${isThu ? 'NGƯỜI NỘP TIỀN' : 'NGƯỜI NHẬN TIỀN'}</b><br/><i>(Ký, ghi rõ họ tên)</i><br/><br/><br/><b>${params.nguoiNopNhan}</b></td>
      </tr>
    </table>
  </div>`;
}

export async function handleApiLuuGiaoDichThuChi(
  ctx: BmbsRequestContext
): Promise<NextResponse> {
  const { args, allData, getActor } = ctx;
  const actor = getActor([]);
  if (!RBAC.canManageTreasury(actor)) {
    return jsonForbidden('Bạn không có quyền khai báo Sổ Thu - Chi!');
  }

  const [payload] = args;
  const rawType = String(payload?.loaiGd || 'THU').trim().toUpperCase() as LedgerTxType;
  if (!ALLOWED_LEDGER_TYPES.has(rawType)) {
    return jsonError(`Loại giao dịch [${rawType}] không hợp lệ.`);
  }

  const parsedAmount = parseStrictAmount(payload?.soTien);
  if (!Number.isFinite(parsedAmount) || (rawType !== 'DIEU_CHINH' && parsedAmount <= 0) || parsedAmount === 0) {
    return jsonError('Số tiền giao dịch không hợp lệ (bắt buộc lớn hơn 0).');
  }
  const normalizedAmount =
    rawType === 'DIEU_CHINH' ? Math.round(parsedAmount) : Math.round(Math.abs(parsedAmount));

  const phamViNganh = normalizeLedgerScope(payload?.phamViNganh || (RBAC.canManageAllTreasuryBranches(actor) ? 'TOAN_DOAN' : actor!.nganh));
  if (!RBAC.canManageAllTreasuryBranches(actor)) {
    if (phamViNganh === 'TOAN_DOAN' || !RBAC.canAccessBranch(actor, phamViNganh)) {
      return jsonForbidden(`Bạn chỉ được khai báo Thu - Chi cho phạm vi Ngành ${actor!.nganh}!`);
    }
  }

  const ngayGd = String(payload?.ngayGd || todayVN()).trim();
  const danhMuc = String(payload?.danhMuc || (rawType === 'CHI' ? 'Chi hoạt động' : 'Thu khác')).trim();
  const nguoiNopNhan = String(payload?.nguoiNopNhan || actor!.fullName).trim();
  const noiDungLyDo = String(payload?.noiDungLyDo || '').trim();
  if (!noiDungLyDo) {
    return jsonError('Vui lòng nhập Nội dung / Lý do giao dịch!');
  }
  const chungTuGhiChu = String(payload?.chungTuGhiChu || '').trim();
  const rowIndex = Number(payload?.rowIndex || 0);
  const nowStr = nowVNString();

  const soThuChiRows = allData.SO_THU_CHI || [];
  let txId = '';
  let maPhieuVb = String(payload?.maPhieuVb || '').trim();
  let linkedDoc: { docId: string; soHieuVb: string } | null = null;

  if (rowIndex >= 2 && rowIndex <= soThuChiRows.length) {
    const existing = soThuChiRows[rowIndex - 1];
    const existingScope = normalizeLedgerScope(existing[5]);
    if (!RBAC.canManageAllTreasuryBranches(actor) && !RBAC.canAccessBranch(actor, existingScope)) {
      return jsonForbidden(`Bạn không có quyền sửa giao dịch của phạm vi ${existingScope}!`);
    }
    txId = String(existing[0] || `TC-${Date.now()}`).trim();
    if (!maPhieuVb) maPhieuVb = String(existing[9] || '').trim();

    const colEnd = colIndexToLetter(Math.max(14, soThuChiRows[0]?.length || 14));
    await batchUpdateValues([
      {
        range: `SO_THU_CHI!B${rowIndex}:${colEnd}${rowIndex}`,
        values: [
          [
            ngayGd,
            rawType,
            danhMuc,
            normalizedAmount,
            phamViNganh,
            nguoiNopNhan,
            noiDungLyDo,
            chungTuGhiChu,
            maPhieuVb,
            String(existing[10] || actor!.fullName),
            'HOP_LE',
            String(existing[12] || nowStr),
            nowStr,
          ],
        ],
      },
    ]);
  } else {
    txId = `TC-${Date.now()}-${Math.floor(10 + Math.random() * 89)}`;
    if (payload?.autoCreateVoucher && (rawType === 'THU' || rawType === 'CHI')) {
      const loaiVb = rawType === 'THU' ? 'PHIEU_THU' : 'PHIEU_CHI';
      const soTienChu = docSoTienTiengViet(normalizedAmount);
      const paymentMethod = String(payload?.paymentMethod || 'TIEN_MAT').trim().toUpperCase();
      linkedDoc = await createLinkedVoucherDocument({
        existingDocRows: allData.VAN_BAN_HANH_CHINH || [],
        loaiVb,
        tieuDe: `${loaiVb === 'PHIEU_THU' ? 'Phiếu Thu' : 'Phiếu Chi'}: ${noiDungLyDo}`,
        ngayLap: ngayGd,
        phamViNganh,
        formJson: {
          templateType: loaiVb,
          headerStyle: 'NOI_BO',
          ngayLap: ngayGd,
          phamViNganh,
          paymentMethod,
          nguoiNopNhan,
          danhMuc,
          noiDung: noiDungLyDo,
          soTien: normalizedAmount,
          soTienChu,
          chungTuKemTheo: chungTuGhiChu,
          nguoiLapPhieu: actor!.fullName,
        },
        noiDungHtml: buildVoucherPreviewHtml({
          loaiVb,
          ngayGd,
          nguoiNopNhan,
          phamViNganh,
          noiDung: noiDungLyDo,
          soTien: normalizedAmount,
          soTienChu,
          nguoiLap: actor!.fullName,
          chungTuKemTheo: chungTuGhiChu,
          paymentMethod,
        }),
        lienKetRefId: txId,
        actor: actor!,
      });
      maPhieuVb = linkedDoc.soHieuVb;
    }

    await appendSheetRow('SO_THU_CHI', [
      txId,
      ngayGd,
      rawType,
      danhMuc,
      normalizedAmount,
      phamViNganh,
      nguoiNopNhan,
      noiDungLyDo,
      chungTuGhiChu,
      maPhieuVb,
      actor!.fullName,
      'HOP_LE',
      nowStr,
      nowStr,
    ]);
  }

  await appendSheetRow(
    'AUDIT_LOGS',
    buildAuditLogRow(
      actor!,
      'SAVE_TREASURY_LEDGER',
      'SO_THU_CHI',
      txId,
      `Khai báo ${rawType} (${normalizedAmount.toLocaleString('vi-VN')}đ • ${phamViNganh}): ${noiDungLyDo}`,
      { txId, rawType, normalizedAmount, phamViNganh, maPhieuVb }
    )
  );

  invalidateSheetsCache();
  const fresh = await getAllSheetsData();
  const freshDir = buildPersonDirectory(fresh.DANH_SACH || [], fresh.TAI_KHOAN || []);
  const tongHopQuyThucTe = computeActualTreasurySummary(
    fresh.QUAN_LY_QUY || [],
    fresh.SO_THU_CHI || [],
    fresh.SYSTEM_CONFIG || [],
    freshDir
  );

  return jsonOk({
    success: true,
    message: `Đã lưu khoản ${rawType} ${normalizedAmount.toLocaleString('vi-VN')}đ (${maPhieuVb ? `Kèm phiếu ${maPhieuVb}` : 'Sổ Thu-Chi'})!`,
    txId,
    maPhieuVb,
    voucher: linkedDoc,
    soThuChi: parseSoThuChiRows(fresh.SO_THU_CHI || []),
    tongHopQuyThucTe,
  });
}

export async function handleApiXoaGiaoDichThuChi(
  ctx: BmbsRequestContext
): Promise<NextResponse> {
  const { args, allData, getActor } = ctx;
  const actor = getActor([]);
  if (!RBAC.canManageTreasury(actor)) {
    return jsonForbidden('Bạn không có quyền hủy/xóa giao dịch Sổ Thu - Chi!');
  }

  const [payload] = args;
  const rowIndex = Number(payload?.rowIndex || 0);
  const mode = String(payload?.mode || 'SOFT').trim().toUpperCase();
  const rows = allData.SO_THU_CHI || [];
  if (!rowIndex || rowIndex < 2 || rowIndex > rows.length) {
    return jsonError('Không tìm thấy giao dịch Thu - Chi cần xử lý.');
  }

  const row = rows[rowIndex - 1];
  const scope = normalizeLedgerScope(row[5]);
  if (!RBAC.canManageAllTreasuryBranches(actor) && !RBAC.canAccessBranch(actor, scope)) {
    return jsonForbidden(`Bạn không có quyền hủy giao dịch của phạm vi ${scope}!`);
  }

  if (mode === 'HARD') {
    if (!RBAC.canSuperAdmin(actor)) {
      return jsonForbidden('Chỉ System Admin mới được xóa vĩnh viễn dòng Sổ Thu - Chi!');
    }
    await deleteSheetRow('SO_THU_CHI', rowIndex);
  } else {
    const hMap = buildHeaderIndexMap(rows);
    const statusCol = colIndexToLetter((hMap.get('trang_thai') ?? 11) + 1);
    const updCol = colIndexToLetter((hMap.get('updated_at') ?? 13) + 1);
    await batchUpdateValues([
      { range: `SO_THU_CHI!${statusCol}${rowIndex}`, values: [['DA_HUY']] },
      { range: `SO_THU_CHI!${updCol}${rowIndex}`, values: [[nowVNString()]] },
    ]);
  }

  await appendSheetRow(
    'AUDIT_LOGS',
    buildAuditLogRow(
      actor!,
      'DELETE_TREASURY_LEDGER',
      'SO_THU_CHI',
      String(row[0] || `Row ${rowIndex}`),
      `${mode === 'HARD' ? 'Xóa vĩnh viễn' : 'Hủy'} giao dịch [${row[0]}] (${row[2]} • ${row[4]}đ)`
    )
  );

  invalidateSheetsCache();
  const fresh = await getAllSheetsData();
  const freshDir = buildPersonDirectory(fresh.DANH_SACH || [], fresh.TAI_KHOAN || []);
  const tongHopQuyThucTe = computeActualTreasurySummary(
    fresh.QUAN_LY_QUY || [],
    fresh.SO_THU_CHI || [],
    fresh.SYSTEM_CONFIG || [],
    freshDir
  );

  return jsonOk({
    success: true,
    message:
      mode === 'HARD'
        ? 'Đã xóa vĩnh viễn giao dịch & tính lại Quỹ thực tế!'
        : `Đã hủy giao dịch [${row[0]}] và cập nhật lại Quỹ thực tế!`,
    soThuChi: parseSoThuChiRows(fresh.SO_THU_CHI || []),
    tongHopQuyThucTe,
  });
}

export async function handleApiTinhLaiTongQuyThucTe(
  ctx: BmbsRequestContext
): Promise<NextResponse> {
  const { args, getActor } = ctx;
  const actor = getActor([]);
  const [payload] = args;
  const hasActualCashInput =
    payload?.soTienThucDem !== undefined &&
    payload?.soTienThucDem !== null &&
    String(payload.soTienThucDem).trim() !== '';

  if (hasActualCashInput) {
    if (!RBAC.canManageTreasury(actor)) {
      return jsonForbidden('Bạn không có quyền đối soát tiền mặt thực tế!');
    }
  } else if (!RBAC.canManageTreasury(actor) && !RBAC.canViewUnitReports(actor)) {
    return jsonForbidden('Bạn không có quyền xem & tính lại số dư Quỹ!');
  }

  // Bắt buộc xóa cache đọc để quét trực tiếp số liệu mới nhất từ cả QUAN_LY_QUY & SO_THU_CHI
  invalidateSheetsCache();
  const fresh = await getAllSheetsData();
  const freshDir = buildPersonDirectory(fresh.DANH_SACH || [], fresh.TAI_KHOAN || []);
  const summary = computeActualTreasurySummary(
    fresh.QUAN_LY_QUY || [],
    fresh.SO_THU_CHI || [],
    fresh.SYSTEM_CONFIG || [],
    freshDir
  );

  const scope = normalizeLedgerScope(payload?.scope || 'TOAN_DOAN');
  if (!RBAC.canManageAllTreasuryBranches(actor) && scope !== 'TOAN_DOAN' && !RBAC.canAccessBranch(actor, scope)) {
    return jsonForbidden(`Bạn không có quyền đối soát cho phạm vi ${scope}!`);
  }

  let reconciliation = null;
  if (hasActualCashInput) {
    const actualCash = parseStrictAmount(payload.soTienThucDem);
    if (!Number.isFinite(actualCash) || actualCash < 0) {
      return jsonError('Số tiền thực đếm không hợp lệ!');
    }
    const targetBucket = summary.byBranch[scope] || summary.toanDoan;
    const variance = actualCash - targetBucket.tongQuyThucTe;
    const nowStr = nowVNString();
    const note = String(payload?.ghiChuDoiSoat || '').trim();
    reconciliation = {
      reconciledAt: nowStr,
      reconciledBy: actor!.fullName,
      scope,
      bookBalance: targetBucket.tongQuyThucTe,
      actualCashCounted: actualCash,
      variance,
      note,
    };

    const sysRows = (fresh.SYSTEM_CONFIG || []).slice(1);
    const existingIdx = sysRows.findIndex(
      (r) => String(r[0] || '').trim().toUpperCase() === 'TREASURY_LAST_RECONCILE_JSON'
    );
    const jsonVal = JSON.stringify(reconciliation);
    if (existingIdx >= 0) {
      await updateSheetRange(`SYSTEM_CONFIG!B${existingIdx + 2}:F${existingIdx + 2}`, [
        [jsonVal, 'TREASURY', 'Mốc đối soát quỹ thực tế gần nhất', nowStr, actor!.fullName],
      ]);
    } else {
      await appendSheetRow('SYSTEM_CONFIG', [
        'TREASURY_LAST_RECONCILE_JSON',
        jsonVal,
        'TREASURY',
        'Mốc đối soát quỹ thực tế gần nhất',
        nowStr,
        actor!.fullName,
      ]);
    }

    await appendSheetRow(
      'AUDIT_LOGS',
      buildAuditLogRow(
        actor!,
        'RECONCILE_TREASURY',
        'SYSTEM_CONFIG',
        scope,
        `Đối soát quỹ [${scope}]: Sổ sách ${targetBucket.tongQuyThucTe.toLocaleString('vi-VN')}đ | Thực đếm ${actualCash.toLocaleString('vi-VN')}đ | Lệch ${variance.toLocaleString('vi-VN')}đ`,
        reconciliation
      )
    );
    summary.lastReconciliation = reconciliation;
  }

  return jsonOk({
    success: true,
    message: reconciliation
      ? `Đã tính lại & đối soát Quỹ thực tế (${reconciliation.variance === 0 ? 'Khớp 100%!' : `Chênh lệch ${reconciliation.variance.toLocaleString('vi-VN')}đ`})!`
      : `Đã đồng bộ & tính lại Tồn Quỹ thực tế: ${summary.toanDoan.tongQuyThucTe.toLocaleString('vi-VN')}đ!`,
    tongHopQuyThucTe: summary,
    reconciliation,
  });
}
