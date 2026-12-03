import { NextResponse } from 'next/server';
import {
  appendSheetRow,
  batchUpdateValues,
  buildHeaderIndexMap,
  colIndexToLetter,
  getCellByHeader,
  type CellValue,
} from '@/src/lib/googleSheets';
import { normalizeCompare, resolvePersonId } from '@/src/lib/identity';
import {
  ALL_CUSTOM_PERMISSIONS,
  parseCustomPermissions,
  RBAC,
} from '@/src/lib/rbac';
import { nowVNString } from '@/src/lib/mailer';
import { buildAuditLogRow } from '@/src/lib/domainEngine';
import type { BmbsRequestContext } from '../context';
import { jsonError, jsonForbidden, jsonOk } from '../http';

const ALLOWED_ROLES = new Set([
  'ADMIN',
  'SUPER_ADMIN',
  'TUYEN_UY',
  'TRO_UY',
  'BAN_DIEU_HANH',
  'THU_KY',
  'THU_QUY',
  'TRUONG_NGANH',
  'KY_LUAT',
  'HT_DONG_HANH',
  'THANH_VIEN',
  'MEMBER',
]);

function colLetterByHeader(
  headerMap: Map<string, number>,
  headerName: string,
  fallback1Based: number
): string {
  const zeroIdx = headerMap.get(headerName.trim().toLowerCase());
  return colIndexToLetter(zeroIdx !== undefined ? zeroIdx + 1 : fallback1Based);
}

function isRowActiveAdmin(row: CellValue[], headerMap: Map<string, number>): boolean {
  const role = String(getCellByHeader(row, headerMap, 'Quyền hạn', 3) || '')
    .trim()
    .toUpperCase();
  const enabled = String(getCellByHeader(row, headerMap, 'Kích hoạt', 5) || '')
    .trim()
    .toUpperCase() === 'TRUE';
  const statusTk = String(getCellByHeader(row, headerMap, 'Trang_Thai_TK', 11) || '')
    .trim()
    .toUpperCase();
  return enabled && statusTk !== 'LOCKED' && (role === 'ADMIN' || role === 'SUPER_ADMIN');
}

export async function handleApiLayDanhSachPhanQuyen(
  ctx: BmbsRequestContext
): Promise<NextResponse> {
  const { allData, directory, getActor } = ctx;
  const actor = getActor([]);
  if (!RBAC.canManagePermissions(actor)) {
    return jsonForbidden('Chỉ System Admin mới có quyền quản trị phân quyền tài khoản!');
  }

  const tkRowsAll = allData.TAI_KHOAN || [];
  const tkHeaderMap = buildHeaderIndexMap(tkRowsAll);
  const dsRowsAll = allData.DANH_SACH || [];
  const linkedPidSet = new Set<string>();
  const linkedUnameSet = new Set<string>();

  const accounts = tkRowsAll.slice(1).map((r, idx) => {
    const uname = String(r[0] || '').trim().toLowerCase();
    const dispName = String(r[2] || '').trim();
    const pid = resolvePersonId(directory, uname || dispName, r[7]);
    if (pid) linkedPidSet.add(pid);
    if (uname) linkedUnameSet.add(uname);

    const rawScope = String(
      getCellByHeader(r, tkHeaderMap, 'Pham_Vi_Nganh', 9) || r[4] || 'Tất cả'
    ).trim();
    const rawPerms = getCellByHeader(r, tkHeaderMap, 'Quyen_Bo_Sung', 10);
    const rawStatusTk = String(
      getCellByHeader(r, tkHeaderMap, 'Trang_Thai_TK', 11) || ''
    )
      .trim()
      .toUpperCase();
    const activeBool = String(r[5]).toUpperCase() === 'TRUE';
    const trangThaiTk =
      rawStatusTk === 'LOCKED' || !activeBool ? 'LOCKED' : 'ACTIVE';

    return {
      rowIndex: idx + 2,
      username: uname,
      fullName: dispName,
      role: String(r[3] || 'MEMBER').trim().toUpperCase(),
      nganh: String(r[4] || 'Tất cả').trim(),
      active: trangThaiTk === 'ACTIVE',
      trangThaiTk,
      note: String(r[6] || '').trim(),
      personId: pid,
      exemptSystemAccount: String(r[8]).toUpperCase() === 'TRUE',
      phamViNganh: rawScope || 'Tất cả',
      quyenBoSung: parseCustomPermissions(rawPerms),
      capNhatBoi: String(getCellByHeader(r, tkHeaderMap, 'Cap_Nhat_Boi', 12) || '').trim(),
      capNhatLuc: String(getCellByHeader(r, tkHeaderMap, 'Cap_Nhat_Luc', 13) || '').trim(),
    };
  });

  const unlinkedMembers = dsRowsAll
    .slice(1)
    .map((r, idx) => {
      const name = String(r[0] || '').trim();
      const uname = String(r[13] || '').trim().toLowerCase();
      const pid = resolvePersonId(directory, name, r[18]);
      return {
        dsRowIndex: idx + 2,
        name,
        nganh: String(r[1] || 'Chiên').trim(),
        email: String(r[3] || '').trim(),
        roleTitle: String(r[7] || 'Dự trưởng').trim(),
        baptismalName: String(r[9] || '').trim(),
        capBac: String(r[10] || 'Dự trưởng').trim(),
        username: uname,
        personId: pid,
      };
    })
    .filter((m) => m.name && !linkedPidSet.has(m.personId) && (!m.username || !linkedUnameSet.has(m.username)));

  return jsonOk({
    success: true,
    accounts,
    unlinkedMembers,
    availablePermissions: ALL_CUSTOM_PERMISSIONS,
  });
}

export async function handleApiCapNhatPhanQuyenTaiKhoan(
  ctx: BmbsRequestContext
): Promise<NextResponse> {
  const { args, allData, getActor } = ctx;
  const actor = getActor([]);
  if (!RBAC.canManagePermissions(actor)) {
    return jsonForbidden('Chỉ System Admin mới có quyền cấp hoặc thu hồi quyền tài khoản!');
  }

  const [payload] = args;
  const tkRowsAll = allData.TAI_KHOAN || [];
  const tkHeaderMap = buildHeaderIndexMap(tkRowsAll);
  const tkBody = tkRowsAll.slice(1);

  let rowIndex = Number(payload?.rowIndex || 0);
  const targetUsername = String(payload?.username || '').trim().toLowerCase();
  if (!rowIndex && targetUsername) {
    const foundIdx = tkBody.findIndex(
      (r) => String(r[0] || '').trim().toLowerCase() === targetUsername
    );
    if (foundIdx >= 0) rowIndex = foundIdx + 2;
  }

  if (!rowIndex || rowIndex < 2 || rowIndex > tkRowsAll.length) {
    return jsonError('Không tìm thấy tài khoản cần cập nhật quyền trong TAI_KHOAN.');
  }

  const existingRow = tkRowsAll[rowIndex - 1];
  const rowUsername = String(existingRow[0] || '').trim().toLowerCase();
  const prevRole = String(existingRow[3] || 'MEMBER').trim().toUpperCase();
  const prevScope = String(
    getCellByHeader(existingRow, tkHeaderMap, 'Pham_Vi_Nganh', 9) || existingRow[4] || ''
  ).trim();
  const prevPerms = parseCustomPermissions(
    getCellByHeader(existingRow, tkHeaderMap, 'Quyen_Bo_Sung', 10)
  );
  const prevActive = isRowActiveAdmin(existingRow, tkHeaderMap);

  const requestedRole = String(payload?.role || prevRole || 'MEMBER')
    .trim()
    .toUpperCase();
  const normalizedRole = requestedRole === 'SUPER_ADMIN' ? 'ADMIN' : requestedRole;
  if (!ALLOWED_ROLES.has(normalizedRole)) {
    return jsonError(`Vai trò [${requestedRole}] không hợp lệ.`);
  }

  const nextStatusTk: 'ACTIVE' | 'LOCKED' =
    String(payload?.trangThaiTk || (payload?.active === false ? 'LOCKED' : 'ACTIVE'))
      .trim()
      .toUpperCase() === 'LOCKED'
      ? 'LOCKED'
      : 'ACTIVE';
  const nextActiveBool = nextStatusTk === 'ACTIVE';
  const nextPerms = parseCustomPermissions(payload?.quyenBoSung);
  const nextScope = String(
    payload?.phamViNganh !== undefined ? payload.phamViNganh : prevScope || existingRow[4] || 'Tất cả'
  ).trim() || 'Tất cả';
  const nextNganh = String(
    payload?.nganh !== undefined
      ? payload.nganh
      : nextScope === 'ALL' || normalizeCompare(nextScope) === 'toan doan'
        ? 'Tất cả'
        : nextScope.split(',')[0].trim() || existingRow[4] || 'Chiên'
  ).trim();
  const nextNote =
    payload?.note !== undefined ? String(payload.note).trim() : String(existingRow[6] || '').trim();

  const isSelfAccount = Boolean(
    actor?.username && rowUsername && actor.username.toLowerCase() === rowUsername
  );
  if (isSelfAccount && nextStatusTk === 'LOCKED') {
    return jsonError('Không thể tự khóa tài khoản Admin đang đăng nhập!');
  }

  const willBeActiveAdmin =
    nextActiveBool && (normalizedRole === 'ADMIN' || normalizedRole === 'SUPER_ADMIN');
  if (prevActive && !willBeActiveAdmin) {
    const otherActiveAdmins = tkBody.filter((r, i) => i + 2 !== rowIndex && isRowActiveAdmin(r, tkHeaderMap)).length;
    if (otherActiveAdmins === 0) {
      return jsonError('Không thể khóa hoặc hạ quyền Admin cuối cùng của hệ thống!');
    }
  }

  const nowStr = nowVNString();
  const updates: { range: string; values: CellValue[][] }[] = [
    {
      range: `TAI_KHOAN!${colLetterByHeader(tkHeaderMap, 'Quyền hạn', 4)}${rowIndex}`,
      values: [[normalizedRole]],
    },
    {
      range: `TAI_KHOAN!${colLetterByHeader(tkHeaderMap, 'Ngành phụ trách', 5)}${rowIndex}`,
      values: [[nextNganh]],
    },
    {
      range: `TAI_KHOAN!${colLetterByHeader(tkHeaderMap, 'Kích hoạt', 6)}${rowIndex}`,
      values: [[nextActiveBool]],
    },
    {
      range: `TAI_KHOAN!${colLetterByHeader(tkHeaderMap, 'Ghi chú', 7)}${rowIndex}`,
      values: [[nextNote]],
    },
    {
      range: `TAI_KHOAN!${colLetterByHeader(tkHeaderMap, 'Pham_Vi_Nganh', 10)}${rowIndex}`,
      values: [[nextScope]],
    },
    {
      range: `TAI_KHOAN!${colLetterByHeader(tkHeaderMap, 'Quyen_Bo_Sung', 11)}${rowIndex}`,
      values: [[nextPerms.join(',')]],
    },
    {
      range: `TAI_KHOAN!${colLetterByHeader(tkHeaderMap, 'Trang_Thai_TK', 12)}${rowIndex}`,
      values: [[nextStatusTk]],
    },
    {
      range: `TAI_KHOAN!${colLetterByHeader(tkHeaderMap, 'Cap_Nhat_Boi', 13)}${rowIndex}`,
      values: [[actor!.fullName]],
    },
    {
      range: `TAI_KHOAN!${colLetterByHeader(tkHeaderMap, 'Cap_Nhat_Luc', 14)}${rowIndex}`,
      values: [[nowStr]],
    },
  ];

  await batchUpdateValues(updates);
  await appendSheetRow(
    'AUDIT_LOGS',
    buildAuditLogRow(
      actor!,
      'UPDATE_PERMISSIONS',
      'TAI_KHOAN',
      rowUsername || `Row ${rowIndex}`,
      `Cập nhật phân quyền [${rowUsername}]: ${prevRole} -> ${normalizedRole} (${nextStatusTk})`,
      {
        before: { role: prevRole, scope: prevScope, perms: prevPerms },
        after: { role: normalizedRole, scope: nextScope, perms: nextPerms, status: nextStatusTk },
      }
    )
  );

  return jsonOk({
    success: true,
    message: `Đã lưu phân quyền cho tài khoản [${rowUsername}] (Vai trò: ${normalizedRole}, Trạng thái: ${nextStatusTk})!`,
  });
}

export async function handleApiDatLaiPinTaiKhoan(
  ctx: BmbsRequestContext
): Promise<NextResponse> {
  const { args, allData, directory, getActor } = ctx;
  const actor = getActor([]);
  if (!RBAC.canManagePermissions(actor)) {
    return jsonForbidden('Chỉ System Admin mới có quyền đặt lại mã PIN cho tài khoản khác!');
  }

  const [payload] = args;
  const newPin = String(payload?.newPin || '').trim();
  if (newPin.length < 4) {
    return jsonError('Mã PIN mới phải có ít nhất 4 ký tự!');
  }

  const tkRowsAll = allData.TAI_KHOAN || [];
  const rowIndex = Number(payload?.rowIndex || 0);
  const existingRow = rowIndex >= 2 ? tkRowsAll[rowIndex - 1] : undefined;
  const targetUsername = String(payload?.username || existingRow?.[0] || '')
    .trim()
    .toLowerCase();
  if (!targetUsername || !existingRow) {
    return jsonError('Không tìm thấy tài khoản cần đặt lại mã PIN.');
  }

  const pid = resolvePersonId(directory, targetUsername, existingRow[7]);
  const updates: { range: string; values: CellValue[][] }[] = [
    { range: `TAI_KHOAN!B${rowIndex}`, values: [[newPin]] },
  ];

  (allData.DANH_SACH || []).slice(1).forEach((r, idx) => {
    const dsU = String(r[13] || '').trim().toLowerCase();
    const dsPid = resolvePersonId(directory, r[0], r[18]);
    if (dsU === targetUsername || (pid && dsPid === pid && dsU === targetUsername)) {
      updates.push({ range: `DANH_SACH!I${idx + 2}`, values: [[newPin]] });
    }
  });

  await batchUpdateValues(updates);
  await appendSheetRow(
    'AUDIT_LOGS',
    buildAuditLogRow(
      actor!,
      'RESET_PIN',
      'TAI_KHOAN',
      targetUsername,
      `Đặt lại mã PIN cho tài khoản [${targetUsername}]`
    )
  );

  return jsonOk({
    success: true,
    message: `Đã đặt lại mã PIN mới cho tài khoản [${targetUsername}]!`,
  });
}

export async function handleApiTaoTaiKhoanLienKet(
  ctx: BmbsRequestContext
): Promise<NextResponse> {
  const { args, allData, directory, getActor } = ctx;
  const actor = getActor([]);
  if (!RBAC.canManagePermissions(actor)) {
    return jsonForbidden('Chỉ System Admin mới có quyền tạo tài khoản liên kết!');
  }

  const [payload] = args;
  const dsRowIndex = Number(payload?.dsRowIndex || 0);
  const dsRowsAll = allData.DANH_SACH || [];
  const dsRow = dsRowIndex >= 2 ? dsRowsAll[dsRowIndex - 1] : undefined;
  if (!dsRow) {
    return jsonError('Không tìm thấy hồ sơ nhân sự nguồn trong DANH_SACH.');
  }

  const username = String(payload?.username || dsRow[13] || '')
    .trim()
    .toLowerCase();
  const pin = String(payload?.pin || dsRow[8] || '0000').trim() || '0000';
  if (!username || username.length < 3) {
    return jsonError('Vui lòng nhập Mã tài khoản (tối thiểu 3 ký tự).');
  }
  if (pin.length < 4) {
    return jsonError('Mã PIN mặc định phải có ít nhất 4 ký tự.');
  }

  const dupTk = (allData.TAI_KHOAN || [])
    .slice(1)
    .some((r) => String(r[0] || '').trim().toLowerCase() === username);
  if (dupTk) {
    return jsonError(`Mã tài khoản [${username}] đã tồn tại trong TAI_KHOAN!`);
  }

  const fullName = String(dsRow[0] || '').trim();
  const nganh = String(payload?.nganh || dsRow[1] || 'Chiên').trim();
  const role = String(payload?.role || 'MEMBER').trim().toUpperCase();
  const safeRole = ALLOWED_ROLES.has(role) ? (role === 'SUPER_ADMIN' ? 'ADMIN' : role) : 'MEMBER';
  const pid = resolvePersonId(directory, fullName, dsRow[18]);
  const capBac = String(dsRow[10] || 'Dự trưởng').trim();
  const roleTitle = String(dsRow[7] || capBac).trim();
  const isExempt = String(dsRow[24] || 'FALSE').toUpperCase() === 'TRUE';
  const phamViNganh = String(payload?.phamViNganh || nganh || 'Chiên').trim();
  const quyenBoSung = parseCustomPermissions(payload?.quyenBoSung).join(',');
  const nowStr = nowVNString();

  await appendSheetRow('TAI_KHOAN', [
    username,
    pin,
    fullName,
    safeRole,
    nganh,
    true,
    `${capBac} • ${roleTitle}`,
    pid,
    isExempt ? 'TRUE' : 'FALSE',
    phamViNganh,
    quyenBoSung,
    'ACTIVE',
    actor!.fullName,
    nowStr,
  ]);

  if (!String(dsRow[13] || '').trim()) {
    await batchUpdateValues([
      { range: `DANH_SACH!N${dsRowIndex}`, values: [[username]] },
      { range: `DANH_SACH!S${dsRowIndex}`, values: [[pid]] },
    ]);
  }

  await appendSheetRow(
    'AUDIT_LOGS',
    buildAuditLogRow(
      actor!,
      'CREATE_LINKED_ACCOUNT',
      'TAI_KHOAN',
      username,
      `Tạo tài khoản [${username}] (${safeRole}) liên kết ${fullName} (${pid})`
    )
  );

  return jsonOk({
    success: true,
    message: `Đã tạo tài khoản [${username}] liên kết với Trưởng ${fullName}!`,
  });
}
