import { NextResponse } from 'next/server';
import {
  appendSheetRow,
  appendSheetRows,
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
import {
  buildAuditLogRow,
  getDefaultPointsForDisciplineType,
  parseRowPointsDelta,
} from '@/src/lib/domainEngine';
import {
  refreshAndRecomputeStats,
  scheduleBackgroundEmail,
  todayVN,
  type BmbsRequestContext,
} from '../context';
import { jsonError, jsonForbidden, jsonOk } from '../http';

export async function handleApiThemKyLuat(ctx: BmbsRequestContext): Promise<NextResponse> {
  const { args, allData, directory, sysConfig, getActor } = ctx;
  const [, callerArgName, payload] = args;
  const actor = getActor([callerArgName]);
  if (!RBAC.canManageDiscipline(actor)) {
    return jsonForbidden('Bạn không có quyền ghi nhận Điểm Chuyên Cần & Kỷ luật!');
  }

  const targetNameInput = String(payload?.name || '').trim();
  const master = resolveMasterPerson(directory, targetNameInput, payload?.personId);
  const canonicalName =
    master?.canonicalName || stripRoleTagsFromName(targetNameInput) || targetNameInput;
  const targetPid = master?.personId || resolvePersonId(directory, targetNameInput, payload?.personId);
  const targetNganh = String(payload?.nganh || master?.nganh || 'Chiên').trim();
  const ngayGhi = String(payload?.ngay || todayVN()).trim();
  const loai = String(payload?.loai || 'Đi trễ / Trễ ca trực').trim();

  if (master?.isExemptSystemAccount) {
    return jsonError(
      `[${canonicalName}] được đánh dấu tài khoản kỹ thuật / Tuyên Úy miễn tính Điểm Chuyên Cần.`
    );
  }

  // Chống trừ điểm kép cùng sự kiện trong cùng ngày cho 1 Person_ID (khi dùng 2 tài khoản)
  const eventKey = String(
    payload?.eventKey || `${targetPid}__${ngayGhi}__${normalizeCompare(loai)}`
  ).trim();
  const alreadyLogged = (allData.KY_LUAT || []).slice(1).some((r) => {
    if (String(r[11] || 'ACTIVE').toUpperCase() === 'REVERTED') return false;
    const rPid = resolvePersonId(directory, r[3], r[9]);
    const rKey = String(r[10] || '').trim();
    return (
      rKey === eventKey ||
      (rPid === targetPid &&
        String(r[2] || '').trim() === ngayGhi &&
        normalizeCompare(r[5]) === normalizeCompare(loai))
    );
  });
  if (alreadyLogged && !payload?.allowDuplicate) {
    return jsonError(
      `Trưởng [${canonicalName}] đã có ghi nhận [${loai}] trong ngày ${ngayGhi} (chống trừ kép đa tài khoản).`
    );
  }

  const pointsDelta =
    payload?.pointsDelta !== undefined &&
    payload?.pointsDelta !== null &&
    String(payload.pointsDelta).trim() !== ''
      ? Number(payload.pointsDelta)
      : getDefaultPointsForDisciplineType(loai, sysConfig);

  const id = `KL-${Date.now()}`;
  await appendSheetRow('KY_LUAT', [
    id,
    nowVNString(),
    ngayGhi,
    canonicalName,
    targetNganh,
    loai,
    payload?.lyDo || '',
    actor!.fullName,
    pointsDelta,
    targetPid,
    eventKey,
    'ACTIVE',
    actor!.fullName,
  ]);

  const ptsLabel = pointsDelta > 0 ? `+${pointsDelta}đ` : `${pointsDelta}đ`;
  const notifTitle = `[Xứ Đoàn GX Bến Siêu] Ghi nhận Chuyên Cần (${ptsLabel})`;
  const notifContent = `Chào Trưởng ${canonicalName}, Ban Chuyên Cần đã ghi nhận mục "${loai}" (${ptsLabel}) ngày ${ngayGhi}${payload?.lyDo ? ` — Lý do: ${payload.lyDo}` : ''}. Nguyện xin Chúa chúc lành cho tinh thần Phụng Sự của Trưởng!`;

  await appendSheetRow(
    'THONG_BAO',
    buildNotificationRow(canonicalName, targetPid, notifTitle, notifContent)
  );

  if (master?.email) {
    scheduleBackgroundEmail(
      {
        to: master.email,
        subject: notifTitle,
        heading: 'Thông Báo Điểm Chuyên Cần & Tinh Thần Phụng Sự',
        bodyLines: [
          `Thân gửi Trưởng <b>${canonicalName}</b> (Chi đoàn ${targetNganh}),`,
          `Hệ thống đã ghi nhận mục: <b>${loai}</b> (<b>${ptsLabel}</b>) vào ngày <b>${ngayGhi}</b>.`,
          payload?.lyDo ? `Ghi chú chi tiết: <i>${payload.lyDo}</i>` : '',
          `Người ghi nhận: ${actor!.fullName}.`,
        ].filter(Boolean),
        flags: sysConfig,
        categoryKey: 'EMAIL_ON_DISCIPLINE',
      },
      'apiThemKyLuat'
    );
  }

  await appendSheetRow(
    'AUDIT_LOGS',
    buildAuditLogRow(
      actor!,
      'ADD_DISCIPLINE',
      'KY_LUAT',
      id,
      `Ghi nhận [${loai}] (${ptsLabel}) cho ${canonicalName} (${targetPid})`,
      { personId: targetPid, pointsDelta, ngayGhi, lyDo: payload?.lyDo || '' }
    )
  );

  await refreshAndRecomputeStats(sysConfig);

  return jsonOk({
    success: true,
    message: `Đã ghi nhận [${loai}] (${ptsLabel}) cho ${canonicalName} và cập nhật Điểm Chuyên Cần đồng bộ!`,
  });
}

export async function handleApiThemKyLuatHangLoat(
  ctx: BmbsRequestContext
): Promise<NextResponse> {
  const { args, directory, sysConfig, getActor } = ctx;
  const [payload] = args;
  const actor = getActor([payload?.callerName]);
  if (!RBAC.canManageDiscipline(actor)) {
    return jsonForbidden('Bạn không có quyền ghi nhận chuyên cần hàng loạt!');
  }

  const targets: { personId?: string; name: string; nganh?: string }[] = Array.isArray(
    payload?.targets
  )
    ? payload.targets
    : [];
  if (targets.length === 0) {
    return jsonError('Vui lòng chọn ít nhất 1 Trưởng!');
  }

  const ngayGhi = String(payload?.ngay || todayVN()).trim();
  const loai = String(payload?.loai || 'Đi trễ / Trễ ca trực').trim();
  const lyDo = String(payload?.lyDo || '').trim();
  const pointsDelta =
    payload?.pointsDelta !== undefined && String(payload.pointsDelta).trim() !== ''
      ? Number(payload.pointsDelta)
      : getDefaultPointsForDisciplineType(loai, sysConfig);
  const ptsLabel = pointsDelta > 0 ? `+${pointsDelta}đ` : `${pointsDelta}đ`;

  const klRowsToAppend: CellValue[][] = [];
  const notifRowsToAppend: CellValue[][] = [];
  const baseTs = Date.now();
  const emailTargets: string[] = [];

  targets.forEach((t, idx) => {
    const master = resolveMasterPerson(directory, t.name, t.personId);
    if (master?.isExemptSystemAccount) return;
    const canonicalName = master?.canonicalName || stripRoleTagsFromName(t.name) || t.name;
    const pid = master?.personId || resolvePersonId(directory, t.name, t.personId);
    const nganh = t.nganh || master?.nganh || 'Chiên';
    const id = `KL-${baseTs}-${idx + 1}`;
    const eventKey = `${pid}__${ngayGhi}__${normalizeCompare(loai)}`;

    klRowsToAppend.push([
      id,
      nowVNString(),
      ngayGhi,
      canonicalName,
      nganh,
      loai,
      lyDo,
      actor!.fullName,
      pointsDelta,
      pid,
      eventKey,
      'ACTIVE',
      actor!.fullName,
    ]);
    notifRowsToAppend.push(
      buildNotificationRow(
        canonicalName,
        pid,
        `[Xứ Đoàn GX Bến Siêu] Ghi nhận Chuyên Cần (${ptsLabel})`,
        `Ghi nhận "${loai}" (${ptsLabel}) ngày ${ngayGhi}${lyDo ? ` — ${lyDo}` : ''}.`,
        String(idx + 1)
      )
    );
    if (master?.email) emailTargets.push(master.email);
  });

  if (klRowsToAppend.length > 0) {
    await appendSheetRows('KY_LUAT', klRowsToAppend);
    await appendSheetRows('THONG_BAO', notifRowsToAppend);
    if (emailTargets.length > 0) {
      scheduleBackgroundEmail(
        {
          to: emailTargets,
          subject: `[Xứ Đoàn GX Bến Siêu] Cập nhật Chuyên Cần ngày ${ngayGhi}`,
          heading: 'Thông Báo Điểm Danh & Chuyên Cần Ban Huynh Trưởng',
          bodyLines: [
            `Hệ thống vừa ghi nhận mục <b>${loai}</b> (<b>${ptsLabel}</b>) cho ngày <b>${ngayGhi}</b>.`,
            lyDo ? `Ghi chú: <i>${lyDo}</i>` : '',
            `Vui lòng mở ứng dụng BMBS để kiểm tra Điểm Chuyên Cần cá nhân.`,
          ].filter(Boolean),
          flags: sysConfig,
          categoryKey: 'EMAIL_ON_DISCIPLINE',
        },
        'apiThemKyLuatHangLoat'
      );
    }
    await appendSheetRow(
      'AUDIT_LOGS',
      buildAuditLogRow(
        actor!,
        'BATCH_DISCIPLINE',
        'KY_LUAT',
        `${klRowsToAppend.length} Trưởng`,
        `Ghi nhận hàng loạt [${loai}] (${ptsLabel}) cho ${klRowsToAppend.length} Trưởng ngày ${ngayGhi}`,
        { ngayGhi, loai, pointsDelta, count: klRowsToAppend.length }
      )
    );
    await refreshAndRecomputeStats(sysConfig);
  }

  return jsonOk({
    success: true,
    message: `Đã ghi nhận hàng loạt [${loai}] (${ptsLabel}) cho ${klRowsToAppend.length} Trưởng!`,
  });
}

export async function handleApiSuaHoacThuHoiKyLuat(
  ctx: BmbsRequestContext
): Promise<NextResponse> {
  const { args, allData, directory, sysConfig, getActor } = ctx;
  const [payload] = args;
  const actor = getActor([payload?.callerName]);
  if (!RBAC.canEditOrUndoDiscipline(actor)) {
    return jsonForbidden('Chỉ System Admin mới có quyền sửa hoặc thu hồi điểm chuyên cần!');
  }

  const rowIndex = Number(payload?.rowIndex);
  const rows = allData.KY_LUAT || [];
  if (!rowIndex || rowIndex < 2 || rowIndex > rows.length) {
    return jsonError('Không tìm thấy bản ghi chuyên cần.');
  }

  const currentRow = rows[rowIndex - 1];
  const mode = String(payload?.mode || 'EDIT').toUpperCase();
  const pid = resolvePersonId(directory, currentRow[3], currentRow[9]);

  if (mode === 'UNDO') {
    await updateSheetRange(`KY_LUAT!L${rowIndex}:M${rowIndex}`, [['REVERTED', actor!.fullName]]);
    await appendSheetRow(
      'THONG_BAO',
      buildNotificationRow(
        String(currentRow[3] || ''),
        pid,
        '[Xứ Đoàn GX Bến Siêu] Hoàn trả Điểm Chuyên Cần',
        `Bản ghi "${currentRow[5]}" ngày ${currentRow[2]} đã được System Admin thu hồi và hoàn trả điểm chuyên cần.`
      )
    );
    await appendSheetRow(
      'AUDIT_LOGS',
      buildAuditLogRow(
        actor!,
        'UNDO_DISCIPLINE',
        'KY_LUAT',
        `Row ${rowIndex}`,
        `Thu hồi bản ghi [${currentRow[5]}] của ${currentRow[3]} và hoàn trả điểm`,
        { before: currentRow }
      )
    );
  } else {
    const newLoai = String(payload?.loai || currentRow[5] || '').trim();
    const newLyDo = String(
      payload?.lyDo !== undefined ? payload.lyDo : currentRow[6] || ''
    ).trim();
    const newPts =
      payload?.pointsDelta !== undefined && String(payload.pointsDelta).trim() !== ''
        ? Number(payload.pointsDelta)
        : parseRowPointsDelta(currentRow, sysConfig);
    await updateSheetRange(`KY_LUAT!F${rowIndex}:M${rowIndex}`, [
      [
        newLoai,
        newLyDo,
        currentRow[7] || actor!.fullName,
        newPts,
        pid,
        currentRow[10] || '',
        'ACTIVE',
        actor!.fullName,
      ],
    ]);
    await appendSheetRow(
      'AUDIT_LOGS',
      buildAuditLogRow(
        actor!,
        'EDIT_DISCIPLINE',
        'KY_LUAT',
        `Row ${rowIndex}`,
        `Chỉnh sửa bản ghi của ${currentRow[3]} thành [${newLoai}] (${newPts}đ)`,
        { before: currentRow, newLoai, newPts, newLyDo }
      )
    );
  }

  await refreshAndRecomputeStats(sysConfig);

  return jsonOk({
    success: true,
    message:
      mode === 'UNDO'
        ? 'Đã thu hồi bản ghi và hoàn trả Điểm Chuyên Cần thành công!'
        : 'Đã chỉnh sửa bản ghi và tính lại Điểm Chuyên Cần!',
  });
}

export async function handleApiXoaKyLuat(ctx: BmbsRequestContext): Promise<NextResponse> {
  const { args, allData, sysConfig, getActor } = ctx;
  const [, callerArgName, rowIndex] = args;
  const actor = getActor([callerArgName]);
  if (!RBAC.canManageDiscipline(actor)) {
    return jsonForbidden('Bạn không có quyền xóa bản ghi chuyên cần!');
  }
  const rIdx = Number(rowIndex);
  const existingRow = (allData.KY_LUAT || [])[rIdx - 1];
  await deleteSheetRow('KY_LUAT', rIdx);
  await appendSheetRow(
    'AUDIT_LOGS',
    buildAuditLogRow(
      actor!,
      'DELETE_DISCIPLINE',
      'KY_LUAT',
      `Row ${rIdx}`,
      `Xóa bản ghi chuyên cần [${existingRow?.[5] || ''}] của ${existingRow?.[3] || ''}`,
      { deletedRow: existingRow }
    )
  );
  await refreshAndRecomputeStats(sysConfig);
  return jsonOk({
    success: true,
    message: 'Đã xóa bản ghi chuyên cần và cập nhật lại điểm!',
  });
}
