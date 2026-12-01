import { NextResponse } from 'next/server';
import {
  appendSheetRow,
  batchUpdateValues,
  type CellValue,
} from '@/src/lib/googleSheets';
import {
  normalizeCompare,
  stripRoleTagsFromName,
} from '@/src/lib/identity';
import { RBAC } from '@/src/lib/rbac';
import {
  buildAuditLogRow,
  previewOrExecuteMergeDuplicateDues,
} from '@/src/lib/domainEngine';
import {
  refreshAndRecomputeStats,
  type BmbsRequestContext,
} from '../context';
import { jsonError, jsonForbidden, jsonOk } from '../http';

export async function handleApiLinkOrSplitAccounts(
  ctx: BmbsRequestContext
): Promise<NextResponse> {
  const { args, sysConfig, getActor } = ctx;
  const [payload] = args;
  const actor = getActor([payload?.actorUsername, payload?.actorName]);
  if (!RBAC.canSuperAdmin(actor)) {
    return jsonForbidden('Chỉ System Admin mới được liên kết hoặc tách tài khoản!');
  }

  const mode = String(payload?.mode || '').toUpperCase();
  const updates: { range: string; values: CellValue[][] }[] = [];

  if (mode === 'LINK') {
    const targetPersonId = String(payload?.targetPersonId || '').trim();
    const dsRowIndices: number[] = Array.isArray(payload?.dsRowIndices)
      ? payload.dsRowIndices.map(Number)
      : [];
    const tkRowIndices: number[] = Array.isArray(payload?.tkRowIndices)
      ? payload.tkRowIndices.map(Number)
      : [];
    if (!targetPersonId || (dsRowIndices.length === 0 && tkRowIndices.length === 0)) {
      return jsonError('Vui lòng chọn Person_ID đích và các tài khoản cần gộp!');
    }
    dsRowIndices.forEach((rIdx) => {
      if (rIdx >= 2) {
        updates.push({ range: `DANH_SACH!S${rIdx}`, values: [[targetPersonId]] });
        updates.push({ range: `DANH_SACH!Z${rIdx}`, values: [['']] });
      }
    });
    tkRowIndices.forEach((rIdx) => {
      if (rIdx >= 2) {
        updates.push({ range: `TAI_KHOAN!H${rIdx}`, values: [[targetPersonId]] });
      }
    });
  } else if (mode === 'SPLIT') {
    const splitKey = String(payload?.splitKey || `S${Date.now().toString().slice(-4)}`).trim();
    const dsRowIndex = payload?.dsRowIndex ? Number(payload.dsRowIndex) : 0;
    const tkRowIndex = payload?.tkRowIndex ? Number(payload.tkRowIndex) : 0;
    const baseName = String(payload?.displayName || 'USER').trim();
    const newPersonId = `P_${normalizeCompare(stripRoleTagsFromName(baseName)).replace(/[^a-z0-9]+/g, '_')}__${normalizeCompare(splitKey).replace(/[^a-z0-9]+/g, '_')}`;
    if (dsRowIndex >= 2) {
      updates.push({ range: `DANH_SACH!S${dsRowIndex}`, values: [[newPersonId]] });
      updates.push({ range: `DANH_SACH!Z${dsRowIndex}`, values: [[splitKey]] });
    }
    if (tkRowIndex >= 2) {
      updates.push({ range: `TAI_KHOAN!H${tkRowIndex}`, values: [[newPersonId]] });
    }
  } else {
    return jsonError('Chế độ thao tác không hợp lệ.');
  }

  if (updates.length > 0) {
    await batchUpdateValues(updates);
    await refreshAndRecomputeStats(sysConfig);
    await appendSheetRow(
      'AUDIT_LOGS',
      buildAuditLogRow(
        actor!,
        mode === 'LINK' ? 'LINK_ACCOUNTS' : 'SPLIT_ACCOUNT',
        'DANH_SACH/TAI_KHOAN',
        String(payload?.targetPersonId || payload?.displayName || ''),
        `System Admin đã ${mode === 'LINK' ? 'liên kết' : 'tách riêng'} tài khoản`,
        payload
      )
    );
  }

  return jsonOk({
    success: true,
    message: `Đã ${mode === 'LINK' ? 'liên kết tài khoản về chung 1 Master Person ID' : 'tách tài khoản thành hồ sơ độc lập'} và đồng bộ điểm & Quỹ 5k!`,
  });
}

export async function handleApiPreviewMergeDuplicateDues(
  ctx: BmbsRequestContext
): Promise<NextResponse> {
  const { allData, directory, getActor } = ctx;
  const actor = getActor([]);
  if (!RBAC.canSuperAdmin(actor)) {
    return jsonForbidden('Chỉ System Admin mới có quyền rà soát hợp nhất Quỹ 5k!');
  }
  const preview = await previewOrExecuteMergeDuplicateDues(allData, directory, false, actor);
  return jsonOk({ success: true, preview });
}

export async function handleApiExecuteMergeDuplicateDues(
  ctx: BmbsRequestContext
): Promise<NextResponse> {
  const { allData, directory, sysConfig, getActor } = ctx;
  const actor = getActor([]);
  if (!RBAC.canSuperAdmin(actor)) {
    return jsonForbidden('Chỉ System Admin mới có quyền thực thi hợp nhất Quỹ 5k!');
  }
  const result = await previewOrExecuteMergeDuplicateDues(allData, directory, true, actor);
  await refreshAndRecomputeStats(sysConfig);
  await appendSheetRow(
    'AUDIT_LOGS',
    buildAuditLogRow(
      actor!,
      'MERGE_DUPLICATE_DUES',
      'QUAN_LY_QUY',
      `${result.totalGroupsAffected} groups`,
      `Hợp nhất ${result.rowsToDeleteCount} dòng Quỹ 5k trùng lặp và chuẩn hóa ${result.rowsToNormalizeCount} dòng theo Person_ID`,
      { groups: result.duplicateGroups }
    )
  );
  return jsonOk({
    success: true,
    result,
    message: `Đã hợp nhất ${result.rowsToDeleteCount} dòng trùng lặp (${result.totalGroupsAffected} nhóm) và chuẩn hóa ${result.rowsToNormalizeCount} bản ghi Quỹ 5k theo Master Person ID!`,
  });
}
