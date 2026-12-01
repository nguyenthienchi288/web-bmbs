import { NextResponse } from 'next/server';
import {
  appendSheetRow,
  appendSheetRows,
  batchUpdateValues,
  overwriteSheetBody,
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
import { buildNotificationRow, nowVNString, sendTnttEmail } from '@/src/lib/mailer';
import { buildAuditLogRow, generateMonthlySchedule } from '@/src/lib/domainEngine';
import {
  refreshAndRecomputeStats,
  scheduleBackgroundEmail,
  type BmbsRequestContext,
} from '../context';
import { jsonError, jsonForbidden, jsonOk, jsonUnauthorized } from '../http';

export async function handleApiTaoLichTuApp(ctx: BmbsRequestContext): Promise<NextResponse> {
  const { args, allData, directory, sysConfig, getActor } = ctx;
  const [, , year, month, targetNganh, startNganh, callerName] = args;
  const actor = getActor([callerName]);
  if (!RBAC.canManageSchedule(actor)) {
    return jsonForbidden('Bạn không có quyền chia lịch trực!');
  }
  const effectiveTarget = RBAC.canManageAllScheduleBranches(actor)
    ? targetNganh || 'Tất cả'
    : actor!.nganh;
  const res = generateMonthlySchedule(
    allData,
    directory,
    Number(year),
    Number(month) - 1,
    effectiveTarget,
    startNganh || 'Chiên'
  );
  await overwriteSheetBody('LICH', res.rows);
  await appendSheetRow(
    'AUDIT_LOGS',
    buildAuditLogRow(actor!, 'GENERATE_SCHEDULE', 'LICH', `${month}/${year}`, res.message)
  );
  await refreshAndRecomputeStats(sysConfig);
  return jsonOk({ success: true, message: res.message });
}

export async function handleApiChotLichTuApp(ctx: BmbsRequestContext): Promise<NextResponse> {
  const { args, allData, directory, sysConfig, getActor } = ctx;
  const [, callerName] = args;
  const actor = getActor([callerName]);
  if (!RBAC.canManageAllScheduleBranches(actor)) {
    return jsonForbidden('Chỉ System Admin hoặc Ban Điều Hành mới được chốt lịch vào LOG_TRUC!');
  }

  const lichRows = (allData.LICH || []).slice(1);
  if (lichRows.length === 0) {
    return jsonError('Bảng Lịch trực đang trống.');
  }

  const existingKeys = new Set<string>();
  (allData.LOG_TRUC || []).slice(1).forEach((r) => {
    const k = `${String(r[5] || '').trim()}__${normalizeCompare(r[7])}__${resolvePersonId(directory, r[8])}`;
    existingKeys.add(k);
  });

  const newLogRows: CellValue[][] = [];
  const notifMap = new Map<string, { name: string; pid: string; count: number }>();
  const tsPrefix = `LOG-${Date.now()}`;
  const nowStr = nowVNString();

  lichRows.forEach((r, idx) => {
    const ngay = String(r[2] || '').trim();
    const job = String(r[4] || '').trim();
    const nguoi = String(r[6] || '').trim();
    const pid = resolvePersonId(directory, nguoi);
    const key = `${ngay}__${normalizeCompare(job)}__${pid}`;
    if (existingKeys.has(key)) return;
    existingKeys.add(key);

    const thangNam = ngay.length >= 10 ? ngay.slice(3) : '';
    newLogRows.push([
      `${tsPrefix}-${idx + 1}`,
      nowStr,
      thangNam,
      r[0],
      r[1],
      ngay,
      r[3],
      job,
      nguoi,
    ]);
    const cur = notifMap.get(pid) || { name: nguoi, pid, count: 0 };
    cur.count++;
    notifMap.set(pid, cur);
  });

  if (newLogRows.length > 0) {
    await appendSheetRows('LOG_TRUC', newLogRows);
    const notifRows = Array.from(notifMap.values()).map((n, idx) =>
      buildNotificationRow(
        n.name,
        n.pid,
        '[BMBS - Chốt Lịch Trực] Đã ghi nhận ca trực (+2đ/ca)',
        `Ban Điều Hành đã chốt ${n.count} ca trực của Trưởng ${n.name} vào sổ lịch sử LOG_TRUC.`,
        String(idx + 1)
      )
    );
    if (notifRows.length > 0) await appendSheetRows('THONG_BAO', notifRows);
  }

  await appendSheetRow(
    'AUDIT_LOGS',
    buildAuditLogRow(
      actor!,
      'COMMIT_SCHEDULE',
      'LOG_TRUC',
      `${newLogRows.length} ca`,
      `Chốt ${newLogRows.length} ca trực mới vào LOG_TRUC`
    )
  );

  await refreshAndRecomputeStats(sysConfig);

  return jsonOk({
    success: true,
    message: `Đã chốt ${newLogRows.length} ca trực mới vào LOG_TRUC (tự động bỏ qua các ca đã chốt trước đó)!`,
  });
}

export async function handleApiDiemDanhCaTruc(ctx: BmbsRequestContext): Promise<NextResponse> {
  const { args, allData, directory, sysConfig, getActor } = ctx;
  const [payload] = args;
  const actor = getActor([payload?.callerName]);
  if (!RBAC.canManageSchedule(actor) && !RBAC.canManageDiscipline(actor)) {
    return jsonForbidden('Bạn không có quyền điểm danh ca trực!');
  }
  const rowIndex = Number(payload?.rowIndex);
  const lichRow = (allData.LICH || [])[rowIndex - 1];
  if (!lichRow) return jsonError('Không tìm thấy ca trực.');

  const status = String(payload?.attendanceStatus || 'Đúng giờ').trim();
  await updateSheetRange(`LICH!H${rowIndex}`, [[status]]);

  const nguoi = String(lichRow[6] || '').trim();
  const master = resolveMasterPerson(directory, nguoi);
  const pid = master?.personId || resolvePersonId(directory, nguoi);
  const nganh = String(lichRow[1] || master?.nganh || 'Chiên').trim();
  const ngayStr = String(lichRow[2] || '').trim();
  const congViec = String(lichRow[4] || '').trim();

  if (!master?.isExemptSystemAccount && (status === 'Đi trễ' || status === 'Vắng không phép')) {
    const loai = status === 'Đi trễ' ? 'Trễ/Bỏ ca trực' : 'Vắng dạy Giáo lý / Sinh hoạt không phép';
    const delta = status === 'Đi trễ' ? sysConfig.PTS_TRE_CA : sysConfig.PTS_VANG_GL;
    const eventKey = `${pid}__${ngayStr}__shift_${rowIndex}`;
    const dup = (allData.KY_LUAT || [])
      .slice(1)
      .some((r) => String(r[10] || '') === eventKey && String(r[11] || '') !== 'REVERTED');
    if (!dup) {
      await appendSheetRow('KY_LUAT', [
        `KL-${Date.now()}`,
        nowVNString(),
        ngayStr,
        master?.canonicalName || nguoi,
        nganh,
        loai,
        `Điểm danh ca trực: ${congViec} (${status})`,
        actor!.fullName,
        delta,
        pid,
        eventKey,
        'ACTIVE',
        actor!.fullName,
      ]);
      await appendSheetRow(
        'THONG_BAO',
        buildNotificationRow(
          master?.canonicalName || nguoi,
          pid,
          `[Điểm Danh Ca Trực] ${status} (${delta}đ)`,
          `Ca trực "${congViec}" ngày ${ngayStr} được điểm danh "${status}" (${delta}đ) bởi ${actor!.fullName}.`
        )
      );
      await refreshAndRecomputeStats(sysConfig);
    }
  }

  return jsonOk({
    success: true,
    message: `Đã điểm danh ca trực [${congViec}] của ${nguoi}: ${status}!`,
  });
}

export async function handleApiCapNhatNguoiTruc(ctx: BmbsRequestContext): Promise<NextResponse> {
  const { args, allData, directory, sysConfig, getActor } = ctx;
  const [, , rowIndex, tenNguoiMoi, phanHoiRowIndex, callerName] = args;
  const actor = getActor([callerName]);
  if (!RBAC.canManageSchedule(actor)) {
    return jsonForbidden('Bạn không có quyền đổi người trực!');
  }
  const rIdx = Number(rowIndex);
  const lichRow = (allData.LICH || [])[rIdx - 1];
  if (!lichRow) return jsonError('Không tìm thấy ca trực cần đổi.');

  if (!RBAC.canManageAllScheduleBranches(actor) && String(lichRow[1] || '').trim() !== actor!.nganh) {
    return jsonForbidden(`Bạn chỉ được điều chỉnh lịch trực của Ngành ${actor!.nganh}!`);
  }

  const newMaster = resolveMasterPerson(directory, tenNguoiMoi);
  const canonicalNewName =
    newMaster?.canonicalName || stripRoleTagsFromName(tenNguoiMoi) || tenNguoiMoi;
  const newPid = newMaster?.personId || resolvePersonId(directory, canonicalNewName);

  await updateSheetRange(`LICH!G${rIdx}`, [[canonicalNewName]]);
  if (phanHoiRowIndex) {
    await updateSheetRange(`PHAN_HOI!H${phanHoiRowIndex}`, [['Đã xử lý']]);
  }

  await appendSheetRow(
    'THONG_BAO',
    buildNotificationRow(
      canonicalNewName,
      newPid,
      '[BMBS - Phân công trực] Cập nhật ca trực mới',
      `Trưởng vừa được ${actor!.fullName} phân công đảm nhận ca trực "${lichRow[4]}" ngày ${lichRow[2]} (${lichRow[3]}).`
    )
  );
  if (newMaster?.email) {
    scheduleBackgroundEmail(
      {
        to: newMaster.email,
        subject: `[BMBS] Cập nhật phân công trực ngày ${lichRow[2]}`,
        heading: 'Thông Báo Thay Đổi Phân Công Ca Trực',
        bodyLines: [
          `Thân gửi Trưởng <b>${canonicalNewName}</b>,`,
          `Ban Điều Hành (${actor!.fullName}) vừa phân công bạn đảm nhận ca trực: <b>${lichRow[4]}</b> vào <b>${lichRow[3]} (${lichRow[2]})</b>.`,
          `Cám ơn tinh thần sẵn sàng Phụng Sự của Trưởng!`,
        ],
        flags: sysConfig,
        categoryKey: 'EMAIL_ON_SCHEDULE',
      },
      'apiCapNhatNguoiTruc'
    );
  }

  await refreshAndRecomputeStats(sysConfig);

  return jsonOk({ success: true, message: `Đã cập nhật người trực sang [${canonicalNewName}]!` });
}

export async function handleApiGuiEmailTuApp(ctx: BmbsRequestContext): Promise<NextResponse> {
  // Giữ await sendTnttEmail vì UI cần đếm trực tiếp sentCount trong thông báo trả về
  const { args, allData, directory, sysConfig, getActor } = ctx;
  const [, , callerName] = args;
  const actor = getActor([callerName]);
  if (!RBAC.canManageSchedule(actor)) {
    return jsonForbidden('Bạn không có quyền gửi Email lịch trực!');
  }
  const filterNganh = RBAC.canManageAllScheduleBranches(actor) ? 'ALL' : actor!.nganh;
  const shiftsByPid = new Map<string, string[]>();
  (allData.LICH || []).slice(1).forEach((r) => {
    if (filterNganh !== 'ALL' && String(r[1] || '').trim() !== filterNganh) return;
    const pid = resolvePersonId(directory, r[6]);
    if (!shiftsByPid.has(pid)) shiftsByPid.set(pid, []);
    shiftsByPid.get(pid)!.push(`${r[3]} (${r[2]}) — ${r[4]} [${r[0]}]`);
  });

  let sentCount = 0;
  const notifRows: CellValue[][] = [];
  for (const [pid, lines] of shiftsByPid.entries()) {
    const m = directory.byPersonId.get(pid);
    if (!m) continue;
    notifRows.push(
      buildNotificationRow(
        m.canonicalName,
        pid,
        `[Lịch Trực Mới] Bạn có ${lines.length} ca trực`,
        lines.slice(0, 5).join(' | '),
        String(notifRows.length + 1)
      )
    );
    if (m.email) {
      const mailRes = await sendTnttEmail({
        to: m.email,
        subject: `[Xứ Đoàn GX Bến Siêu] Thông báo Lịch trực cá nhân (${lines.length} ca)`,
        heading: 'Lịch Phân Công Trực Tuần - Ban Huynh Trưởng',
        bodyLines: [
          `Thân gửi Trưởng <b>${m.canonicalName}</b> (Ngành ${m.nganh}),`,
          `Dưới đây là lịch trực sắp tới của Trưởng:`,
          ...lines.map((l) => `• ${l}`),
        ],
        flags: sysConfig,
        categoryKey: 'EMAIL_ON_SCHEDULE',
      });
      if (mailRes.sent) sentCount++;
    }
  }
  if (notifRows.length > 0) await appendSheetRows('THONG_BAO', notifRows);

  return jsonOk({
    success: true,
    message: `Đã gửi thông báo chuông tới ${notifRows.length} Trưởng và gửi ${sentCount} Email lịch trực thành công!`,
  });
}

export async function handleApiGuiPhanHoi(ctx: BmbsRequestContext): Promise<NextResponse> {
  const { args, directory, getActor } = ctx;
  const actor = getActor([]);
  if (!actor) {
    return jsonUnauthorized();
  }
  const [payload] = args;
  const canSubmitForOthers = RBAC.canManageSchedule(actor);
  const master = canSubmitForOthers
    ? resolveMasterPerson(directory, payload?.name || actor.fullName) || actor.master
    : actor.master || resolveMasterPerson(directory, actor.fullName, actor.personId);
  const cleanName = canSubmitForOthers
    ? master?.canonicalName || String(payload?.name || actor.fullName).trim()
    : master?.canonicalName || actor.fullName;
  const branch = canSubmitForOthers
    ? payload?.nganh || master?.nganh || actor.nganh || ''
    : actor.nganh || master?.nganh || '';
  await appendSheetRow('PHAN_HOI', [
    `PH-${Date.now()}`,
    nowVNString(),
    cleanName,
    branch,
    payload.ngayTruc || '',
    payload.congViec || '',
    payload.noiDung || '',
    'Chờ xử lý',
  ]);
  if (payload?.autoAddBusyDate && payload?.ngayTruc && master) {
    const existingDates = master.busyDates
      ? master.busyDates.split(/[,;|]/).map((s) => s.trim()).filter(Boolean)
      : [];
    if (!existingDates.includes(payload.ngayTruc.trim())) {
      existingDates.push(payload.ngayTruc.trim());
      const joined = existingDates.join(', ');
      const updates = master.linkedDsRowIndices.map((rIdx) => ({
        range: `DANH_SACH!F${rIdx}`,
        values: [[joined]],
      }));
      if (updates.length > 0) await batchUpdateValues(updates);
    }
  }
  return jsonOk({ success: true, message: 'Đã gửi báo bận / xin đổi ca thành công!' });
}

export async function handleApiCapNhatTrangThaiPhanHoi(
  ctx: BmbsRequestContext
): Promise<NextResponse> {
  const { args, getActor } = ctx;
  const [, , rowIndex, trangThaiMoi, callerName] = args;
  const actor = getActor([callerName]);
  if (!RBAC.canManageSchedule(actor)) {
    return jsonForbidden('Bạn không có quyền xử lý phản hồi!');
  }
  await updateSheetRange(`PHAN_HOI!H${rowIndex}`, [[trangThaiMoi]]);
  return jsonOk({ success: true, message: `Đã cập nhật trạng thái thành [${trangThaiMoi}]!` });
}
