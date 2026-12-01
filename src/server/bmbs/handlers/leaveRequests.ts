import { NextResponse } from 'next/server';
import {
  appendSheetRow,
  appendSheetRows,
  updateSheetRange,
  type CellValue,
} from '@/src/lib/googleSheets';
import {
  normalizeCompare,
  resolveMasterPerson,
  resolvePersonId,
} from '@/src/lib/identity';
import { RBAC } from '@/src/lib/rbac';
import { buildNotificationRow, nowVNString } from '@/src/lib/mailer';
import { buildAuditLogRow } from '@/src/lib/domainEngine';
import {
  scheduleBackgroundEmail,
  type BmbsRequestContext,
} from '../context';
import { jsonError, jsonForbidden, jsonOk, jsonUnauthorized } from '../http';

export async function handleApiGuiDonXinPhep(ctx: BmbsRequestContext): Promise<NextResponse> {
  const { args, directory, sysConfig, getActor } = ctx;
  const [payload] = args;
  const actor = getActor([]);
  if (!actor) {
    return jsonUnauthorized();
  }

  const canActOnBehalf = actor.isAdmin || actor.isBdh;
  const master = canActOnBehalf
    ? resolveMasterPerson(directory, payload?.requesterName || actor.fullName, payload?.personId) ||
      actor.master
    : actor.master || resolveMasterPerson(directory, actor.fullName, actor.personId);
  const canonicalName = canActOnBehalf
    ? master?.canonicalName || String(payload?.requesterName || actor.fullName).trim()
    : master?.canonicalName || actor.fullName;
  const pid = canActOnBehalf
    ? master?.personId || resolvePersonId(directory, canonicalName)
    : actor.personId || master?.personId || resolvePersonId(directory, canonicalName);
  const branch = canActOnBehalf
    ? String(payload?.branch || master?.nganh || actor.nganh || 'Chiên').trim()
    : actor.nganh || master?.nganh || 'Chiên';
  const reqType = String(payload?.requestType || 'Xin phép vắng').trim();
  const targetDate = String(payload?.targetDate || '').trim();
  const sessionSlot = String(payload?.sessionSlot || '').trim();
  const reason = String(payload?.reason || '').trim();
  const shiftRowIndex = payload?.shiftRowIndex ? String(payload.shiftRowIndex) : '';

  if (!canonicalName || !targetDate || !reason) {
    return jsonError('Vui lòng nhập đầy đủ Ngày, Loại đơn và Lý do!');
  }

  const subMaster = payload?.substituteName
    ? resolveMasterPerson(directory, payload.substituteName, payload?.substitutePersonId)
    : undefined;
  const subName = subMaster?.canonicalName || String(payload?.substituteName || '').trim();
  const subPid = subMaster?.personId || (subName ? resolvePersonId(directory, subName) : '');
  const subStatus = subName ? 'PENDING_SUB' : 'NONE';
  const reqId = `LR-${Date.now()}`;

  await appendSheetRow('LEAVE_REQUESTS', [
    reqId,
    nowVNString(),
    pid,
    canonicalName,
    branch,
    reqType,
    targetDate,
    sessionSlot,
    reason,
    subPid,
    subName,
    subStatus,
    'PENDING',
    '',
    '',
    shiftRowIndex,
  ]);

  const notifRows: CellValue[][] = [];
  if (subName && subPid) {
    notifRows.push(
      buildNotificationRow(
        subName,
        subPid,
        `[Nhờ Trực/Dạy Thay] Từ Trưởng ${canonicalName}`,
        `Trưởng ${canonicalName} nhờ bạn đảm nhận thay mục "${reqType}" (${sessionSlot || 'Ca trực'}) ngày ${targetDate}. Lý do: ${reason}. Vui lòng vào mục Đơn Xin Phép để Xác nhận!`
      )
    );
    if (subMaster?.email) {
      scheduleBackgroundEmail(
        {
          to: subMaster.email,
          subject: `[BMBS - Nhờ Trực/Dạy Thay] Từ Trưởng ${canonicalName}`,
          heading: 'Lời Nhờ Đổi Ca Trực / Dạy Thay Giáo Lý',
          bodyLines: [
            `Thân gửi Trưởng <b>${subName}</b>,`,
            `Trưởng <b>${canonicalName}</b> (Ngành ${branch}) đang nhờ bạn trực thay / dạy thay: <b>${sessionSlot || reqType}</b> ngày <b>${targetDate}</b>.`,
            `Lý do: <i>${reason}</i>`,
            `Mời bạn mở ứng dụng BMBS → tab Chuyên cần → Đơn Xin Phép để bấm Đồng ý / Từ chối.`,
          ],
          flags: sysConfig,
          categoryKey: 'EMAIL_ON_LEAVE',
        },
        'apiGuiDonXinPhep'
      );
    }
  } else {
    // Thông báo Ngành Trưởng / BĐH
    directory.masters
      .filter(
        (m) =>
          m.roles.includes('ADMIN') ||
          m.roles.includes('BAN_DIEU_HANH') ||
          (m.roles.includes('TRUONG_NGANH') && m.nganh === branch)
      )
      .forEach((leader, idx) => {
        notifRows.push(
          buildNotificationRow(
            leader.canonicalName,
            leader.personId,
            `[Đơn Xin Phép Mới] ${canonicalName} (${branch})`,
            `Đơn "${reqType}" ngày ${targetDate} (${sessionSlot || 'Chưa rõ'}). Lý do: ${reason}`,
            String(idx + 1)
          )
        );
      });
  }

  if (notifRows.length > 0) await appendSheetRows('THONG_BAO', notifRows);

  return jsonOk({
    success: true,
    message: subName
      ? `Đã gửi yêu cầu nhờ Trưởng [${subName}] trực thay! Sau khi Trưởng xác nhận sẽ chuyển lên Ngành Trưởng / BĐH duyệt.`
      : 'Đã gửi Đơn xin phép lên Ngành Trưởng & Ban Điều Hành!',
  });
}

export async function handleApiPhanHoiNhanTrucThay(
  ctx: BmbsRequestContext
): Promise<NextResponse> {
  const { args, allData, getActor } = ctx;
  const [payload] = args;
  const actor = getActor([]);
  if (!actor) {
    return jsonUnauthorized();
  }
  const rowIndex = Number(payload?.rowIndex);
  const rows = allData.LEAVE_REQUESTS || [];
  if (!rowIndex || rowIndex < 2 || rowIndex > rows.length) {
    return jsonError('Không tìm thấy đơn cần phản hồi.');
  }
  const row = rows[rowIndex - 1];
  const subPid = String(row[9] || '').trim();
  const subNameNorm = normalizeCompare(row[10]);
  const isAssignedSub =
    (Boolean(subPid) && Boolean(actor.personId) && actor.personId === subPid) ||
    (!subPid && Boolean(subNameNorm) && subNameNorm === normalizeCompare(actor.fullName));
  if (!actor.isAdmin && !isAssignedSub) {
    return jsonForbidden('Chỉ Trưởng được nhờ nhận thay mới có thể xác nhận đơn này!');
  }

  const accepted = String(payload?.action || '').toUpperCase() === 'ACCEPT';
  const newSubStatus = accepted ? 'ACCEPTED' : 'DECLINED';
  const newApproverStatus = accepted ? 'PENDING' : 'REJECTED';
  await updateSheetRange(`LEAVE_REQUESTS!L${rowIndex}:M${rowIndex}`, [
    [newSubStatus, newApproverStatus],
  ]);

  const reqPid = String(row[2] || '').trim();
  const reqName = String(row[3] || '').trim();
  await appendSheetRow(
    'THONG_BAO',
    buildNotificationRow(
      reqName,
      reqPid,
      accepted
        ? `[Nhận Thay OK] ${row[10]} đã đồng ý`
        : `[Từ Chối Thay] ${row[10]} chưa thể nhận thay`,
      accepted
        ? `Trưởng ${row[10]} đã đồng ý nhận thay ngày ${row[6]}. Đơn đang chờ Ngành Trưởng / BĐH phê duyệt chính thức.`
        : `Trưởng ${row[10]} bận không thể nhận thay ngày ${row[6]}. Bạn vui lòng chọn Trưởng khác nhé.`
    )
  );

  return jsonOk({
    success: true,
    message: accepted
      ? 'Bạn đã xác nhận nhận trực thay / dạy thay! Chờ Ngành Trưởng hoặc Ban Điều Hành duyệt hoàn tất.'
      : 'Đã phản hồi chưa thể nhận thay ca này.',
  });
}

export async function handleApiDuyetDonXinPhep(ctx: BmbsRequestContext): Promise<NextResponse> {
  const { args, allData, directory, sysConfig, getActor } = ctx;
  const [payload] = args;
  const actor = getActor([payload?.approverName]);
  const rowIndex = Number(payload?.rowIndex);
  const rows = allData.LEAVE_REQUESTS || [];
  if (!rowIndex || rowIndex < 2 || rowIndex > rows.length) {
    return jsonError('Không tìm thấy đơn xin phép.');
  }
  const row = rows[rowIndex - 1];
  const branch = String(row[4] || '').trim();
  if (!RBAC.canApproveLeave(actor, branch)) {
    return jsonForbidden(`Chỉ Admin, BĐH hoặc Ngành Trưởng ${branch} mới có quyền duyệt đơn này!`);
  }

  const approved = String(payload?.decision || 'APPROVED').toUpperCase() === 'APPROVED';
  const note = String(payload?.note || '').trim();
  const newStatus = approved ? 'APPROVED' : 'REJECTED';
  await updateSheetRange(`LEAVE_REQUESTS!M${rowIndex}:O${rowIndex}`, [
    [newStatus, actor!.fullName, note],
  ]);

  const reqPid = String(row[2] || '').trim();
  const reqName = String(row[3] || '').trim();
  const targetDate = String(row[6] || '').trim();
  const sessionSlot = String(row[7] || '').trim();
  const subName = String(row[10] || '').trim();
  const subPid = String(row[9] || '').trim();
  const subStatus = String(row[11] || '').trim();
  const shiftRowIdx = row[15] ? Number(row[15]) : 0;

  const notifRows: CellValue[][] = [
    buildNotificationRow(
      reqName,
      reqPid,
      approved
        ? `[Đã Duyệt Đơn] ${row[5]} (${targetDate})`
        : `[Chưa Duyệt Đơn] ${row[5]} (${targetDate})`,
      approved
        ? `Đơn "${row[5]}" ngày ${targetDate} đã được ${actor!.fullName} phê duyệt (${subName && subStatus === 'ACCEPTED' ? `Trưởng thay: ${subName}` : 'Nghỉ phép hợp lệ, không bị trừ điểm'}).`
        : `Đơn "${row[5]}" ngày ${targetDate} chưa được duyệt. ${note ? `Ghi chú: ${note}` : ''}`
    ),
  ];

  if (approved) {
    // 1. Tự động cập nhật người trực thay trên LICH nếu có shiftRowIndex & subName
    if (shiftRowIdx >= 2 && subName && subStatus === 'ACCEPTED') {
      await updateSheetRange(`LICH!G${shiftRowIdx}`, [[subName]]);
      notifRows.push(
        buildNotificationRow(
          subName,
          subPid,
          `[Lịch Trực Cập Nhật] Nhận ca thay ngày ${targetDate}`,
          `Đơn đổi ca của Trưởng ${reqName} đã được ${actor!.fullName} duyệt. Lịch trực ngày ${targetDate} (${sessionSlot}) đã cập nhật tên bạn.`,
          'sub'
        )
      );
    }

    // 2. Tự động ghi "Nghỉ phép" (0đ) vào KY_LUAT để bảo vệ điểm chuyên cần
    const klEventKey = `${reqPid}__${targetDate}__nghi_phep_duyet`;
    const alreadyHasLeave = (allData.KY_LUAT || [])
      .slice(1)
      .some((r) => String(r[10] || '') === klEventKey);
    if (!alreadyHasLeave) {
      await appendSheetRow('KY_LUAT', [
        `KL-${Date.now()}`,
        nowVNString(),
        targetDate,
        reqName,
        branch,
        'Nghỉ phép',
        `Đơn duyệt: ${row[5]} (${sessionSlot || 'Sinh hoạt'}) - ${row[8]}`,
        actor!.fullName,
        0,
        reqPid,
        klEventKey,
        'ACTIVE',
        actor!.fullName,
      ]);
    }
  }

  await appendSheetRows('THONG_BAO', notifRows);

  const reqMaster = resolveMasterPerson(directory, reqName, reqPid);
  if (reqMaster?.email) {
    scheduleBackgroundEmail(
      {
        to: reqMaster.email,
        subject: `[BMBS] Kết quả duyệt đơn "${row[5]}" ngày ${targetDate}`,
        heading: approved
          ? 'Đơn Xin Phép / Đổi Trực Đã Được Phê Duyệt'
          : 'Phản Hồi Về Đơn Xin Phép',
        bodyLines: [
          `Thân gửi Trưởng <b>${reqName}</b>,`,
          `Đơn <b>${row[5]}</b> cho ngày <b>${targetDate}</b> đã được <b>${actor!.fullName}</b> xử lý: <b>${approved ? 'ĐỒNG Ý PHÊ DUYỆT' : 'CHƯA PHÊ DUYỆT'}</b>.`,
          subName && subStatus === 'ACCEPTED' ? `Trưởng đảm nhận thay: <b>${subName}</b>.` : '',
          note ? `Lời nhắn: <i>${note}</i>` : '',
        ].filter(Boolean),
        flags: sysConfig,
        categoryKey: 'EMAIL_ON_LEAVE',
      },
      'apiDuyetDonXinPhep'
    );
  }

  await appendSheetRow(
    'AUDIT_LOGS',
    buildAuditLogRow(
      actor!,
      'REVIEW_LEAVE',
      'LEAVE_REQUESTS',
      `Row ${rowIndex}`,
      `${newStatus} đơn của ${reqName} ngày ${targetDate}`
    )
  );

  return jsonOk({
    success: true,
    message: approved
      ? 'Đã duyệt đơn, tự động cập nhật Lịch trực (nếu có đổi ca) và ghi nhận Nghỉ phép hợp lệ!'
      : 'Đã phản hồi không duyệt đơn xin phép.',
  });
}
