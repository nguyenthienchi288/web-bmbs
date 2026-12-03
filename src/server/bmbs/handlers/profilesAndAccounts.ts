import { NextResponse } from 'next/server';
import {
  appendSheetRow,
  appendSheetRows,
  batchUpdateValues,
  buildHeaderIndexMap,
  colIndexToLetter,
  uploadImageToDrive,
  type CellValue,
} from '@/src/lib/googleSheets';
import {
  normalizeCompare,
  resolveMasterPerson,
  resolvePersonId,
} from '@/src/lib/identity';
import { inferRoleFromTitle, parseCustomPermissions, RBAC } from '@/src/lib/rbac';
import { nowVNString } from '@/src/lib/mailer';
import {
  buildAuditLogRow,
  recomputeStatsAndSyncSheets,
} from '@/src/lib/domainEngine';
import { refreshAndRecomputeStats, type BmbsRequestContext } from '../context';
import { jsonError, jsonForbidden, jsonOk, jsonUnauthorized } from '../http';

export async function handleApiCapNhatLichBanCaNhan(
  ctx: BmbsRequestContext
): Promise<NextResponse> {
  const { args, directory, getActor } = ctx;
  const [, , callerName, payload] = args;
  const actor = getActor([callerName]);
  const targetMaster = resolveMasterPerson(
    directory,
    payload?.name || callerName,
    payload?.personId
  );
  if (!targetMaster) {
    return jsonError('Không tìm thấy hồ sơ trong DANH_SACH.');
  }
  const isSelf = actor && actor.personId === targetMaster.personId;
  if (!isSelf && !RBAC.canManageProfiles(actor)) {
    return jsonForbidden('Bạn không có quyền sửa lịch bận của Trưởng khác!');
  }

  const busyFixed = String(payload?.busyFixed || '').toUpperCase();
  const busyDates = String(payload?.busyDates || '');
  const canWeekday = payload?.canWeekday === false ? false : true;

  const updates = targetMaster.linkedDsRowIndices.map((rIdx) => ({
    range: `DANH_SACH!E${rIdx}:G${rIdx}`,
    values: [[busyFixed, busyDates, canWeekday]],
  }));
  if (updates.length > 0) await batchUpdateValues(updates);
  return jsonOk({
    success: true,
    message: 'Đã lưu cấu hình lịch bận đồng bộ cho hồ sơ cá nhân!',
  });
}

export async function handleApiCapNhatHoSoCaNhanSelfService(
  ctx: BmbsRequestContext
): Promise<NextResponse> {
  const { args, allData, directory, getActor } = ctx;
  const [callerName, payload] = args;
  const actor = getActor([]);
  if (!actor) {
    return jsonUnauthorized();
  }

  const targetMaster = resolveMasterPerson(
    directory,
    payload?.personId || payload?.name || callerName || actor.fullName,
    payload?.personId || actor.personId
  );
  if (!targetMaster) {
    if (
      !RBAC.canManageProfiles(actor) &&
      payload?.personId &&
      payload.personId !== actor.personId
    ) {
      return jsonForbidden('Bạn không có quyền chỉnh sửa hồ sơ cá nhân của Trưởng khác!');
    }
    return jsonOk({ success: true, message: 'Đã lưu tùy chỉnh cho phiên tài khoản hiện tại!' });
  }

  const isSelf = Boolean(actor.personId && actor.personId === targetMaster.personId);
  const canManageOthers = RBAC.canManageProfiles(actor);
  if (!isSelf && !canManageOthers) {
    return jsonForbidden('Bạn không có quyền chỉnh sửa hồ sơ cá nhân của Trưởng khác!');
  }

  // Khóa bảo vệ trường nhạy cảm với thành viên thường
  if (!canManageOthers && !actor.isAdmin) {
    if (
      payload?.role !== undefined ||
      payload?.nganh !== undefined ||
      payload?.diligenceScore !== undefined ||
      payload?.isExemptSystemAccount !== undefined
    ) {
      return jsonForbidden('Thành viên thường không được tự thay đổi Vai trò, Ngành hoặc Điểm chuyên cần!');
    }
  }

  const dsHeaderMap = buildHeaderIndexMap(allData.DANH_SACH || []);
  const dsRowsAll = allData.DANH_SACH || [];
  const colLetter = (name: string, fallback1Based: number) => {
    const idx = dsHeaderMap.get(name.trim().toLowerCase());
    return colIndexToLetter(idx !== undefined ? idx + 1 : fallback1Based);
  };

  const nextTalents = Array.isArray(payload?.talents)
    ? payload.talents.map((t: unknown) => String(t || '').trim()).filter(Boolean).join(', ')
    : payload?.talents;

  const nextDisplayName =
    payload?.fullName !== undefined && String(payload.fullName).trim()
      ? String(payload.fullName).trim()
      : undefined;

  const updates: { range: string; values: CellValue[][] }[] = [];
  targetMaster.linkedDsRowIndices.forEach((rIdx) => {
    const existingRow = dsRowsAll[rIdx - 1] || [];
    // Luôn ghim Person_ID bất biến để không làm đứt lịch sử trực/quỹ/kỷ luật
    updates.push({
      range: `DANH_SACH!${colLetter('Person_ID', 19)}${rIdx}`,
      values: [[targetMaster.personId]],
    });

    if (nextDisplayName && String(existingRow[0] || '').trim() === targetMaster.canonicalName) {
      updates.push({ range: `DANH_SACH!A${rIdx}`, values: [[nextDisplayName]] });
    }
    if (payload?.email !== undefined)
      updates.push({ range: `DANH_SACH!D${rIdx}`, values: [[String(payload.email).trim()]] });
    if (payload?.baptismalName !== undefined)
      updates.push({ range: `DANH_SACH!J${rIdx}`, values: [[String(payload.baptismalName).trim()]] });
    if (payload?.avatarUrl !== undefined)
      updates.push({ range: `DANH_SACH!O${rIdx}`, values: [[String(payload.avatarUrl).trim()]] });
    if (payload?.phone !== undefined)
      updates.push({ range: `DANH_SACH!P${rIdx}`, values: [[String(payload.phone).trim()]] });
    if (payload?.feastDay !== undefined)
      updates.push({ range: `DANH_SACH!T${rIdx}`, values: [[String(payload.feastDay).trim()]] });
    if (payload?.birthDate !== undefined)
      updates.push({ range: `DANH_SACH!U${rIdx}`, values: [[String(payload.birthDate).trim()]] });
    if (payload?.promiseDate !== undefined)
      updates.push({ range: `DANH_SACH!V${rIdx}`, values: [[String(payload.promiseDate).trim()]] });
    if (payload?.catechismClass !== undefined)
      updates.push({ range: `DANH_SACH!W${rIdx}`, values: [[String(payload.catechismClass).trim()]] });

    // 7 cột mở rộng ở cuối DANH_SACH (AA..AG)
    if (payload?.gender !== undefined) {
      updates.push({
        range: `DANH_SACH!${colLetter('Gioi_Tinh', 27)}${rIdx}`,
        values: [[String(payload.gender).trim()]],
      });
    }
    if (payload?.address !== undefined) {
      updates.push({
        range: `DANH_SACH!${colLetter('Dia_Chi', 28)}${rIdx}`,
        values: [[String(payload.address).trim()]],
      });
    }
    if (payload?.emergencyPhone !== undefined) {
      updates.push({
        range: `DANH_SACH!${colLetter('SDT_Phu_Huynh_Khan_Cap', 29)}${rIdx}`,
        values: [[String(payload.emergencyPhone).trim()]],
      });
    }
    if (payload?.emergencyContactName !== undefined) {
      updates.push({
        range: `DANH_SACH!${colLetter('Ten_Lien_He_Khan_Cap', 30)}${rIdx}`,
        values: [[String(payload.emergencyContactName).trim()]],
      });
    }
    if (payload?.trainingLevel !== undefined) {
      updates.push({
        range: `DANH_SACH!${colLetter('Cap_Bac_Huan_Luyen', 31)}${rIdx}`,
        values: [[String(payload.trainingLevel).trim()]],
      });
    }
    if (nextTalents !== undefined) {
      updates.push({
        range: `DANH_SACH!${colLetter('Nang_Khieu_Phung_Vu', 32)}${rIdx}`,
        values: [[String(nextTalents).trim()]],
      });
    }
    if (payload?.personalBio !== undefined) {
      updates.push({
        range: `DANH_SACH!${colLetter('Ghi_Chu_Ca_Nhan', 33)}${rIdx}`,
        values: [[String(payload.personalBio).trim()]],
      });
    }
  });

  if (nextDisplayName) {
    targetMaster.linkedTkRowIndices.forEach((tkIdx) => {
      updates.push({
        range: `TAI_KHOAN!H${tkIdx}`,
        values: [[targetMaster.personId]],
      });
      const tkRow = (allData.TAI_KHOAN || [])[tkIdx - 1];
      if (tkRow && normalizeCompare(tkRow[2]) === normalizeCompare(targetMaster.canonicalName)) {
        updates.push({ range: `TAI_KHOAN!C${tkIdx}`, values: [[nextDisplayName]] });
      }
    });
  }

  if (updates.length > 0) await batchUpdateValues(updates);

  const updatedProfile = {
    personId: targetMaster.personId,
    canonicalName: nextDisplayName || targetMaster.canonicalName,
    baptismalName: payload?.baptismalName ?? targetMaster.baptismalName,
    email: payload?.email ?? targetMaster.email,
    phone: payload?.phone ?? targetMaster.phone,
    avatarUrl: payload?.avatarUrl ?? targetMaster.avatarUrl,
    feastDay: payload?.feastDay ?? targetMaster.feastDay,
    birthDate: payload?.birthDate ?? targetMaster.birthDate,
    promiseDate: payload?.promiseDate ?? targetMaster.promiseDate,
    catechismClass: payload?.catechismClass ?? targetMaster.catechismClass,
    gender: payload?.gender ?? targetMaster.gender,
    address: payload?.address ?? targetMaster.address,
    emergencyPhone: payload?.emergencyPhone ?? targetMaster.emergencyPhone,
    emergencyContactName: payload?.emergencyContactName ?? targetMaster.emergencyContactName,
    trainingLevel: payload?.trainingLevel ?? targetMaster.trainingLevel,
    talents: nextTalents !== undefined ? String(nextTalents).trim() : targetMaster.talents,
    personalBio: payload?.personalBio ?? targetMaster.personalBio,
  };

  return jsonOk({
    success: true,
    message: 'Đã cập nhật Trang cá nhân đồng bộ trên mọi tài khoản liên kết!',
    updatedProfile,
  });
}

export async function handleApiUploadAvatarToDrive(
  ctx: BmbsRequestContext
): Promise<NextResponse> {
  const { args, directory, getActor } = ctx;
  const actor = getActor([]);
  if (!actor) {
    return jsonUnauthorized();
  }

  const [callerName, base64Data, mimeType, fileName] = args;
  if (mimeType && !String(mimeType).toLowerCase().startsWith('image/')) {
    return jsonError('Định dạng tệp ảnh đại diện không hợp lệ.');
  }
  if (String(base64Data || '').length > 7_000_000) {
    return jsonError('Dung lượng ảnh quá lớn (tối đa 5MB).');
  }

  const requestedMaster = callerName ? resolveMasterPerson(directory, callerName) : undefined;
  const targetMaster = requestedMaster || actor.master;
  const isSelf = Boolean(targetMaster && actor.personId && targetMaster.personId === actor.personId);
  if (targetMaster && !isSelf && !RBAC.canManageProfiles(actor)) {
    return jsonForbidden('Bạn chỉ được tải ảnh đại diện cho hồ sơ cá nhân của mình!');
  }

  const upRes = await uploadImageToDrive(
    targetMaster?.canonicalName || actor.fullName || 'Truong',
    base64Data,
    mimeType,
    fileName
  );
  if (upRes.success && upRes.avatarUrl && targetMaster && targetMaster.linkedDsRowIndices.length > 0) {
    await batchUpdateValues(
      targetMaster.linkedDsRowIndices.map((rIdx) => ({
        range: `DANH_SACH!O${rIdx}`,
        values: [[upRes.avatarUrl!]],
      }))
    );
  }
  return jsonOk(upRes);
}

export async function handleApiCapNhatHoSoVaXetTuyenHua(
  ctx: BmbsRequestContext
): Promise<NextResponse> {
  const { args, allData, directory, sysConfig, getActor } = ctx;
  const [, , callerName, payload] = args;
  const actor = getActor([callerName]);
  if (!RBAC.canManageProfiles(actor)) {
    return jsonForbidden('Bạn không có quyền cập nhật hồ sơ & xét tuyên hứa!');
  }

  const rIdx = Number(payload?.rowIndex);
  const existingRow = (allData.DANH_SACH || [])[rIdx - 1];
  if (!existingRow) return jsonError('Không tìm thấy dòng hồ sơ.');

  const currentNganh = String(existingRow[1] || '').trim();
  if (!RBAC.canManageAllScheduleBranches(actor) && currentNganh !== actor!.nganh) {
    return jsonForbidden(`Bạn chỉ được cập nhật hồ sơ thuộc Ngành ${actor!.nganh}!`);
  }

  const newName = String(payload.name || existingRow[0]).trim();
  const newNganh = RBAC.canManageAllScheduleBranches(actor)
    ? String(payload.nganh || currentNganh)
    : currentNganh;
  const newCapBac = RBAC.canManageAllScheduleBranches(actor)
    ? String(payload.capBac || existingRow[10] || 'Dự trưởng')
    : String(existingRow[10] || 'Dự trưởng');
  const newStatus = String(payload.status || existingRow[11] || 'Tốt');
  const newActStatus = String(payload.activityStatus || existingRow[23] || 'Đang phục vụ');
  const newActive =
    newCapBac !== 'Huynh trưởng Đồng hành' &&
    newStatus !== 'Tạm ngưng' &&
    newActStatus === 'Đang phục vụ';
  const exemptVal = actor!.isAdmin
    ? payload.isExemptSystemAccount
      ? 'TRUE'
      : 'FALSE'
    : String(existingRow[24] || 'FALSE');
  const pid = String(
    payload.personId || existingRow[18] || resolvePersonId(directory, newName)
  ).trim();

  const updates: { range: string; values: CellValue[][] }[] = [
    {
      range: `DANH_SACH!A${rIdx}:D${rIdx}`,
      values: [[newName, newNganh, newActive, payload.email ?? existingRow[3] ?? '']],
    },
    {
      range: `DANH_SACH!H${rIdx}`,
      values: [[payload.roleTitle ?? existingRow[7] ?? 'Dự trưởng']],
    },
    {
      range: `DANH_SACH!J${rIdx}:M${rIdx}`,
      values: [
        [
          payload.baptismalName ?? existingRow[9] ?? '',
          newCapBac,
          newStatus,
          payload.promotionNotes ?? existingRow[12] ?? '',
        ],
      ],
    },
    { range: `DANH_SACH!P${rIdx}`, values: [[payload.phone ?? existingRow[15] ?? '']] },
    {
      range: `DANH_SACH!S${rIdx}:Y${rIdx}`,
      values: [
        [
          pid,
          payload.feastDay ?? existingRow[19] ?? '',
          payload.birthDate ?? existingRow[20] ?? '',
          payload.promiseDate ?? existingRow[21] ?? '',
          payload.catechismClass ?? existingRow[22] ?? '',
          newActStatus,
          exemptVal,
        ],
      ],
    },
  ];

  await batchUpdateValues(updates);
  await appendSheetRow(
    'AUDIT_LOGS',
    buildAuditLogRow(
      actor!,
      'UPDATE_PROFILE',
      'DANH_SACH',
      `Row ${rIdx} (${pid})`,
      `Cập nhật hồ sơ Trưởng ${newName} (${newCapBac} • ${newStatus})`
    )
  );

  await refreshAndRecomputeStats(sysConfig);

  return jsonOk({
    success: true,
    message: `Đã cập nhật Hồ sơ TNTT & Lượng giá Tuyên hứa cho [${newName}]!`,
  });
}

export async function handleApiCapPhatTaiKhoanTuApp(
  ctx: BmbsRequestContext
): Promise<NextResponse> {
  const { args, allData, directory, sysConfig, getActor } = ctx;
  const [, callerName, payload] = args;
  const actor = getActor([callerName]);
  if (!RBAC.canSuperAdmin(actor)) {
    return jsonForbidden('Chỉ System Admin mới có quyền cấp phát và đồng bộ tài khoản!');
  }

  if (payload?.mode === 'SYNC_ALL') {
    await recomputeStatsAndSyncSheets(allData, directory, sysConfig);
    const tkSet = new Set(
      (allData.TAI_KHOAN || []).slice(1).map((r) => String(r[0] || '').trim().toLowerCase())
    );
    const newTkRows: CellValue[][] = [];
    (allData.DANH_SACH || []).slice(1).forEach((r) => {
      const uname = String(r[13] || '').trim().toLowerCase();
      if (!uname || tkSet.has(uname)) return;
      tkSet.add(uname);
      const name = String(r[0] || '').trim();
      const pin = String(r[8] || '0000').trim() || '0000';
      const roleTitle = String(r[7] || 'Dự trưởng').trim();
      const capBac = String(r[10] || 'Dự trưởng').trim();
      const nganh = String(r[1] || 'Chiên').trim();
      const sysRole = inferRoleFromTitle('', roleTitle, capBac);
      const pid = resolvePersonId(directory, name, r[18]);
      const nowStr = nowVNString();
      newTkRows.push([
        uname,
        pin,
        name,
        sysRole,
        nganh,
        true,
        `${capBac} • ${roleTitle}`,
        pid,
        String(r[24] || 'FALSE'),
        nganh || 'Chiên',
        '',
        'ACTIVE',
        actor!.fullName,
        nowStr,
      ]);
    });
    if (newTkRows.length > 0) await appendSheetRows('TAI_KHOAN', newTkRows);
    await appendSheetRow(
      'AUDIT_LOGS',
      buildAuditLogRow(
        actor!,
        'SYNC_ACCOUNTS',
        'DANH_SACH/TAI_KHOAN',
        'ALL',
        `Đồng bộ ${directory.masters.length} Master Persons & bổ sung ${newTkRows.length} tài khoản`
      )
    );
    return jsonOk({
      success: true,
      message: `Đã đồng bộ Zero-Loss ${directory.masters.length} hồ sơ duy nhất (Master Person ID) & bổ sung ${newTkRows.length} tài khoản mới vào TAI_KHOAN!`,
    });
  }

  const fullName = String(payload?.name || '').trim();
  const username = String(payload?.username || '').trim().toLowerCase();
  if (!fullName || !username) {
    return jsonError('Vui lòng nhập đầy đủ Họ tên và Mã tài khoản!');
  }
  const nganh = String(payload?.nganh || 'Chiên').trim();
  const capBac = String(payload?.capBac || 'Dự trưởng').trim();
  const roleTitle = String(payload?.roleTitle || capBac).trim();
  const sysRole = payload?.sysRole || inferRoleFromTitle('', roleTitle, capBac);
  const pin = String(payload?.pin || '0000').trim();
  const pid = resolvePersonId(directory, fullName, payload?.personId);
  const isExempt =
    Boolean(payload?.isExemptSystemAccount) || sysRole === 'TUYEN_UY' || sysRole === 'TRO_UY';

  await appendSheetRow('DANH_SACH', [
    fullName,
    nganh,
    capBac !== 'Huynh trưởng Đồng hành' && !isExempt,
    payload?.email || '',
    '',
    '',
    true,
    roleTitle,
    pin,
    payload?.baptismalName || '',
    capBac,
    'Tốt',
    'Đạo đức: Tốt | Dấn thân: Tốt | Đời sống đạo: Tốt',
    username,
    '',
    payload?.phone || '',
    sysConfig.BASE_DILIGENCE_SCORE,
    0,
    pid,
    payload?.feastDay || '',
    payload?.birthDate || '',
    payload?.promiseDate || '',
    payload?.catechismClass || '',
    'Đang phục vụ',
    isExempt ? 'TRUE' : 'FALSE',
    '',
    payload?.gender || '',
    payload?.address || '',
    payload?.emergencyPhone || '',
    payload?.emergencyContactName || '',
    payload?.trainingLevel || capBac,
    payload?.talents || '',
    payload?.personalBio || '',
  ]);
  await appendSheetRow('TAI_KHOAN', [
    username,
    pin,
    fullName,
    sysRole,
    nganh,
    true,
    `${capBac} • ${roleTitle}`,
    pid,
    isExempt ? 'TRUE' : 'FALSE',
    String(payload?.phamViNganh || nganh || 'Chiên'),
    parseCustomPermissions(payload?.quyenBoSung).join(','),
    'ACTIVE',
    actor!.fullName,
    nowVNString(),
  ]);
  await appendSheetRow(
    'AUDIT_LOGS',
    buildAuditLogRow(
      actor!,
      'PROVISION_ACCOUNT',
      'TAI_KHOAN',
      username,
      `Cấp phát tài khoản [${username}] (${sysRole}) gắn với ${pid}`
    )
  );
  return jsonOk({
    success: true,
    message: `Đã cấp phát tài khoản [${username}] (Role: ${sysRole} • Person_ID: ${pid})!`,
  });
}

export async function handleApiDoiMatKhau(ctx: BmbsRequestContext): Promise<NextResponse> {
  const { args, allData, directory, getActor } = ctx;
  const actor = getActor([]);
  if (!actor) {
    return jsonUnauthorized();
  }

  const [username, fullName, oldPin, newPin] = args;
  const newPinClean = String(newPin || '').trim();
  if (newPinClean.length < 4) {
    return jsonError('Mật khẩu (PIN) mới phải có ít nhất 4 ký tự!');
  }

  const uClean = String(username || '').trim().toLowerCase();
  const fNorm = normalizeCompare(fullName);
  const targetMaster =
    (uClean ? resolveMasterPerson(directory, uClean) : undefined) ||
    (fullName ? resolveMasterPerson(directory, fullName) : undefined);

  const actorUsernames = new Set(
    [actor.username, ...(actor.master?.linkedUsernames || [])]
      .map((u) => String(u || '').trim().toLowerCase())
      .filter(Boolean)
  );
  const ownsTarget =
    actor.isAdmin ||
    Boolean(targetMaster && actor.personId && targetMaster.personId === actor.personId) ||
    Boolean(uClean && actorUsernames.has(uClean)) ||
    Boolean(fNorm && fNorm === normalizeCompare(actor.fullName));

  if (!ownsTarget) {
    return jsonForbidden('Bạn chỉ được đổi mật khẩu (PIN) cho tài khoản của chính mình!');
  }

  const dsRows = (allData.DANH_SACH || []).slice(1);
  const tkRows = (allData.TAI_KHOAN || []).slice(1);
  const updates: { range: string; values: CellValue[][] }[] = [];

  for (let i = 0; i < tkRows.length; i++) {
    const r = tkRows[i];
    if (String(r[0] || '').trim().toLowerCase() === uClean) {
      if (String(r[1] || '').trim() !== String(oldPin).trim()) {
        return jsonError('Mật khẩu (PIN) hiện tại không đúng!');
      }
      updates.push({ range: `TAI_KHOAN!B${i + 2}`, values: [[newPinClean]] });
    }
  }
  for (let i = 0; i < dsRows.length; i++) {
    const r = dsRows[i];
    if (
      String(r[13] || '').trim().toLowerCase() === uClean ||
      normalizeCompare(r[0]) === fNorm
    ) {
      const curPin = String(r[8] || '0000').trim() || '0000';
      if (updates.length === 0 && curPin !== String(oldPin).trim()) {
        return jsonError('Mật khẩu (PIN) hiện tại không đúng!');
      }
      updates.push({ range: `DANH_SACH!I${i + 2}`, values: [[newPinClean]] });
    }
  }
  if (updates.length > 0) await batchUpdateValues(updates);
  return jsonOk({
    success: updates.length > 0,
    message:
      updates.length > 0
        ? 'Đã đổi mật khẩu (PIN) thành công!'
        : 'Không tìm thấy tài khoản cá nhân!',
  });
}
