import { NextResponse } from 'next/server';
import {
  appendSheetRow,
  appendSheetRows,
  batchUpdateValues,
  deleteSheetRow,
  updateSheetRange,
  type CellValue,
} from '@/src/lib/googleSheets';
import {
  normalizeCompare,
  resolveMasterPerson,
  resolvePersonId,
  stripRoleTagsFromName,
} from '@/src/lib/identity';
import { RBAC } from '@/src/lib/rbac';
import { buildNotificationRow, nowVNString } from '@/src/lib/mailer';
import { buildAuditLogRow } from '@/src/lib/domainEngine';
import {
  refreshAndRecomputeStats,
  scheduleBackgroundEmail,
  type BmbsRequestContext,
} from '../context';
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
