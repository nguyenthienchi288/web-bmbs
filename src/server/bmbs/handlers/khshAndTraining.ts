import { NextResponse } from 'next/server';
import {
  appendSheetRow,
  deleteSheetRow,
  updateSheetRange,
} from '@/src/lib/googleSheets';
import { resolveMasterPerson, resolvePersonId } from '@/src/lib/identity';
import { RBAC } from '@/src/lib/rbac';
import { buildNotificationRow, nowVNString } from '@/src/lib/mailer';
import { buildAuditLogRow } from '@/src/lib/domainEngine';
import { CHI_DOAN_MAP, todayVN, type BmbsRequestContext } from '../context';
import { jsonError, jsonForbidden, jsonOk } from '../http';

export async function handleApiLuuKHSH(ctx: BmbsRequestContext): Promise<NextResponse> {
  const { args, getActor } = ctx;
  const [, , fullName, payload] = args;
  const actor = getActor([fullName]);
  if (!RBAC.canManageKHSH(actor)) {
    return jsonForbidden('Bạn không có quyền soạn KHSH / Giáo án!');
  }

  const nganh = String(payload?.nganh || actor!.nganh).trim();
  if (!RBAC.canManageAllScheduleBranches(actor) && nganh !== actor!.nganh) {
    return jsonForbidden(`Bạn chỉ được soạn KHSH cho Ngành ${actor!.nganh}!`);
  }

  const chiDoan = CHI_DOAN_MAP[nganh] || `${nganh} 1`;
  const tuanClean = String(payload?.tuan || 'TUẦN 1').trim().toUpperCase();
  const deadline = String(payload?.deadline || '').trim();
  const onTimeFlag = String(payload?.onTimeFlag || 'Đúng hạn').trim();

  if (payload?.rowIndex) {
    await updateSheetRange(`KH_SINH_HOAT!B${payload.rowIndex}:O${payload.rowIndex}`, [
      [
        tuanClean,
        payload.ngayCN || '',
        chiDoan,
        nganh,
        payload.noiDung || '',
        payload.keHoachChiTiet || '',
        payload.phanCongNhanSu || '',
        payload.vatDung || 'Không có',
        actor!.fullName,
        nowVNString(),
        actor!.isAdmin || actor!.isBdh ? 'Đã duyệt' : 'Đã báo cáo',
        deadline,
        payload.reviewComment || '',
        onTimeFlag,
      ],
    ]);
    return jsonOk({ success: true, message: `Đã cập nhật KHSH [${tuanClean} - ${chiDoan}]!` });
  }

  await appendSheetRow('KH_SINH_HOAT', [
    `KHSH-${Date.now()}`,
    tuanClean,
    payload.ngayCN || '',
    chiDoan,
    nganh,
    payload.noiDung || '',
    payload.keHoachChiTiet || '',
    payload.phanCongNhanSu || '',
    payload.vatDung || 'Không có',
    actor!.fullName,
    nowVNString(),
    actor!.isAdmin || actor!.isBdh ? 'Đã duyệt' : 'Đã báo cáo',
    deadline,
    '',
    onTimeFlag,
  ]);
  return jsonOk({ success: true, message: `Đã gửi báo cáo KHSH [${tuanClean} - ${chiDoan}]!` });
}

export async function handleApiDuyetHoacXoaKHSH(ctx: BmbsRequestContext): Promise<NextResponse> {
  const { args, allData, directory, getActor } = ctx;
  const [, , rowIndex, action, callerName, extraNote] = args;
  const actor = getActor([callerName]);
  const rIdx = Number(rowIndex);
  const khshRow = (allData.KH_SINH_HOAT || [])[rIdx - 1];
  if (!khshRow) return jsonError('Không tìm thấy bản ghi KHSH.');

  if (action === 'APPROVE' || action === 'FEEDBACK') {
    if (!RBAC.canApproveKHSH(actor)) {
      return jsonForbidden('Chỉ Cha Tuyên Úy, BĐH hoặc System Admin mới có quyền duyệt / góp ý KHSH!');
    }
    const newStatus = action === 'APPROVE' ? 'Đã duyệt' : 'Cần chỉnh sửa';
    await updateSheetRange(`KH_SINH_HOAT!L${rIdx}:N${rIdx}`, [
      [newStatus, khshRow[12] || '', String(extraNote || khshRow[13] || '')],
    ]);
    const authorPid = resolvePersonId(directory, khshRow[9]);
    await appendSheetRow(
      'THONG_BAO',
      buildNotificationRow(
        String(khshRow[9] || ''),
        authorPid,
        `[KHSH ${khshRow[1]}] ${newStatus}`,
        `KHSH ${khshRow[1]} (${khshRow[3]}) đã được ${actor!.fullName} cập nhật: ${newStatus}${extraNote ? `. Góp ý: ${extraNote}` : ''}.`
      )
    );
    return jsonOk({ success: true, message: `Đã cập nhật KHSH thành [${newStatus}]!` });
  }

  if (action === 'DELETE') {
    if (!RBAC.canManageKHSH(actor)) {
      return jsonForbidden('Bạn không có quyền xóa KHSH!');
    }
    if (!RBAC.canManageAllScheduleBranches(actor) && String(khshRow[4] || '') !== actor!.nganh) {
      return jsonForbidden(`Bạn chỉ được xóa KHSH của Ngành ${actor!.nganh}!`);
    }
    await deleteSheetRow('KH_SINH_HOAT', rIdx);
    return jsonOk({ success: true, message: 'Đã xóa bản ghi KHSH!' });
  }

  return jsonError('Thao tác không hợp lệ.');
}

export async function handleApiLuuHoSoHuanLuyen(ctx: BmbsRequestContext): Promise<NextResponse> {
  const { args, directory, getActor } = ctx;
  const [payload] = args;
  const actor = getActor([payload?.callerName]);
  if (!RBAC.canManageTraining(actor)) {
    return jsonForbidden('Bạn không có quyền cập nhật Hồ sơ Sa mạc Huấn luyện!');
  }
  const master = resolveMasterPerson(directory, payload?.memberName, payload?.personId);
  const canonicalName = master?.canonicalName || String(payload?.memberName || '').trim();
  const pid = master?.personId || resolvePersonId(directory, canonicalName, payload?.personId);
  const branch = String(payload?.branch || master?.nganh || 'Chiên').trim();

  await appendSheetRow('TRAINING_RECORDS', [
    `TR-${Date.now()}`,
    pid,
    canonicalName,
    branch,
    payload?.recordType || 'Sa mạc Huấn luyện',
    payload?.courseName || '',
    payload?.courseDate || todayVN(),
    payload?.location || '',
    payload?.resultStatus || 'Đã hoàn thành',
    payload?.certificateCode || '',
    payload?.notes || '',
    actor!.fullName,
    nowVNString(),
  ]);

  await appendSheetRow(
    'AUDIT_LOGS',
    buildAuditLogRow(
      actor!,
      'ADD_TRAINING',
      'TRAINING_RECORDS',
      pid,
      `Thêm hồ sơ [${payload?.courseName}] cho ${canonicalName}`
    )
  );
  return jsonOk({
    success: true,
    message: `Đã lưu hồ sơ huấn luyện [${payload?.courseName}] cho Trưởng ${canonicalName}!`,
  });
}

export async function handleApiXoaHoSoHuanLuyen(ctx: BmbsRequestContext): Promise<NextResponse> {
  const { args, getActor } = ctx;
  const [rowIndex, callerName] = args;
  const actor = getActor([callerName]);
  if (!RBAC.canManageTraining(actor)) {
    return jsonForbidden('Bạn không có quyền xóa hồ sơ huấn luyện!');
  }
  await deleteSheetRow('TRAINING_RECORDS', Number(rowIndex));
  return jsonOk({ success: true, message: 'Đã xóa hồ sơ huấn luyện!' });
}
