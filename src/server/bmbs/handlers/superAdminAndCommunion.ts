import { NextResponse } from 'next/server';
import {
  appendSheetRow,
  appendSheetRows,
  batchUpdateValues,
  createDriveBackupCopy,
  updateSheetRange,
  type CellValue,
} from '@/src/lib/googleSheets';
import { resolveMasterPerson, resolvePersonId } from '@/src/lib/identity';
import { RBAC } from '@/src/lib/rbac';
import { buildNotificationRow, nowVNString } from '@/src/lib/mailer';
import { buildAuditLogRow } from '@/src/lib/domainEngine';
import {
  refreshAndRecomputeStats,
  scheduleBackgroundEmail,
  type BmbsRequestContext,
} from '../context';
import { jsonError, jsonForbidden, jsonOk } from '../http';

export async function handleApiCapNhatCauHinhHeThong(
  ctx: BmbsRequestContext
): Promise<NextResponse> {
  const { args, allData, sysConfig, getActor } = ctx;
  const [payload] = args;
  const actor = getActor([payload?.callerName]);
  if (!RBAC.canSuperAdmin(actor)) {
    return jsonForbidden('Chỉ System Admin mới có quyền thay đổi Cấu hình Hệ thống!');
  }
  const entries: Record<string, string> = payload?.entries || {};
  const sysRows = (allData.SYSTEM_CONFIG || []).slice(1);
  const existingKeyMap = new Map<string, number>();
  sysRows.forEach((r, idx) => {
    const k = String(r[0] || '').trim().toUpperCase();
    if (k) existingKeyMap.set(k, idx + 2);
  });

  const updates: { range: string; values: CellValue[][] }[] = [];
  const newRows: CellValue[][] = [];
  const nowStr = nowVNString();

  Object.entries(entries).forEach(([k, val]) => {
    const keyUpper = k.trim().toUpperCase();
    const rowIdx = existingKeyMap.get(keyUpper);
    if (rowIdx) {
      updates.push({ range: `SYSTEM_CONFIG!B${rowIdx}`, values: [[String(val)]] });
      updates.push({
        range: `SYSTEM_CONFIG!E${rowIdx}:F${rowIdx}`,
        values: [[nowStr, actor!.fullName]],
      });
    } else {
      newRows.push([keyUpper, String(val), 'CUSTOM', keyUpper, nowStr, actor!.fullName]);
    }
  });

  if (updates.length > 0) await batchUpdateValues(updates);
  if (newRows.length > 0) await appendSheetRows('SYSTEM_CONFIG', newRows);

  await refreshAndRecomputeStats(sysConfig, true);

  await appendSheetRow(
    'AUDIT_LOGS',
    buildAuditLogRow(
      actor!,
      'UPDATE_CONFIG',
      'SYSTEM_CONFIG',
      `${Object.keys(entries).length} keys`,
      'Cập nhật tham số động Hệ thống',
      entries
    )
  );

  return jsonOk({
    success: true,
    message: 'Đã lưu Cấu hình Hệ thống và đồng bộ lại toàn bộ Điểm Chuyên Cần & Quỹ 5k!',
  });
}

export async function handleApiKhoaSoHocKyMoi(ctx: BmbsRequestContext): Promise<NextResponse> {
  const { args, allData, directory, sysConfig, getActor } = ctx;
  const [payload] = args;
  const actor = getActor([payload?.callerName]);
  if (!RBAC.canSuperAdmin(actor)) {
    return jsonForbidden('Chỉ System Admin mới được thực hiện Khóa sổ Học kỳ Giáo lý!');
  }

  const oldTermName = String(payload?.oldTermName || sysConfig.CURRENT_TERM).trim();
  const newTermName = String(payload?.newTermName || '').trim();
  if (!newTermName) {
    return jsonError('Vui lòng nhập tên Học kỳ mới!');
  }

  const nowStr = nowVNString();
  const archiveRows: CellValue[][] = [];
  const tkRows = (allData.THONG_KE || []).slice(1);
  const tkMap = new Map<string, CellValue[]>();
  tkRows.forEach((r) => {
    const pid = resolvePersonId(directory, r[0], r[11]);
    tkMap.set(pid, r);
  });

  directory.masters.forEach((m, idx) => {
    if (m.isExemptSystemAccount) return;
    const tk = tkMap.get(m.personId);
    const finalScore = tk ? Number(tk[6] ?? m.diligenceScore) : m.diligenceScore;
    const totalShifts = tk ? Number(tk[4] || 0) : 0;
    const totalDues = tk ? Number(tk[10] || m.totalDuesPaid) : m.totalDuesPaid;
    const evalRank = finalScore >= 90 ? 'Xuất sắc' : finalScore >= 75 ? 'Đạt chuẩn' : 'Cần cố gắng';
    archiveRows.push([
      `ARC-${Date.now()}-${idx + 1}`,
      oldTermName,
      nowStr,
      actor!.fullName,
      m.personId,
      m.canonicalName,
      m.nganh,
      m.capBac,
      finalScore,
      totalShifts,
      totalDues,
      evalRank,
      m.promotionNotes || '',
    ]);
  });

  if (archiveRows.length > 0) await appendSheetRows('TERM_ARCHIVES', archiveRows);

  // Chuyển các bản ghi KY_LUAT ACTIVE của kỳ cũ sang ARCHIVED để giữ lịch sử mà vẫn đặt lại điểm kỳ mới
  const klUpdates: { range: string; values: CellValue[][] }[] = [];
  (allData.KY_LUAT || []).slice(1).forEach((r, idx) => {
    if (String(r[11] || 'ACTIVE').toUpperCase() === 'ACTIVE') {
      klUpdates.push({
        range: `KY_LUAT!L${idx + 2}:M${idx + 2}`,
        values: [['ARCHIVED', actor!.fullName]],
      });
    }
  });
  if (klUpdates.length > 0) await batchUpdateValues(klUpdates);

  // Cập nhật CURRENT_TERM trong SYSTEM_CONFIG
  const sysRows = (allData.SYSTEM_CONFIG || []).slice(1);
  const termIdx = sysRows.findIndex(
    (r) => String(r[0] || '').trim().toUpperCase() === 'CURRENT_TERM'
  );
  if (termIdx >= 0) {
    await updateSheetRange(`SYSTEM_CONFIG!B${termIdx + 2}:F${termIdx + 2}`, [
      [newTermName, 'TERM', 'Học kỳ Giáo lý hiện hành', nowStr, actor!.fullName],
    ]);
  }

  await appendSheetRow(
    'AUDIT_LOGS',
    buildAuditLogRow(
      actor!,
      'TERM_ROLLOVER',
      'TERM_ARCHIVES',
      newTermName,
      `Khóa sổ [${oldTermName}] (${archiveRows.length} hồ sơ) & mở [${newTermName}]`
    )
  );

  await refreshAndRecomputeStats(sysConfig, true);

  return jsonOk({
    success: true,
    message: `Đã lưu trữ ${archiveRows.length} hồ sơ của [${oldTermName}] vào TERM_ARCHIVES và khởi tạo [${newTermName}]!`,
  });
}

export async function handleApiDangThongBaoDoan(ctx: BmbsRequestContext): Promise<NextResponse> {
  const { args, directory, sysConfig, getActor } = ctx;
  const [payload] = args;
  const actor = getActor([payload?.authorName]);
  if (!RBAC.canPostAnnouncement(actor)) {
    return jsonForbidden('Bạn không có quyền đăng Bảng tin Hiệp thông!');
  }
  const title = String(payload?.title || '').trim();
  const content = String(payload?.content || '').trim();
  if (!title || !content) {
    return jsonError('Vui lòng nhập Tiêu đề và Nội dung thông báo!');
  }
  const targetBranch = String(payload?.targetBranch || 'Tất cả').trim();
  const category = String(payload?.category || 'Thông báo chung').trim();
  const pinned = Boolean(payload?.pinned);

  await appendSheetRow('ANNOUNCEMENTS', [
    `ANN-${Date.now()}`,
    nowVNString(),
    title,
    content,
    category,
    targetBranch,
    actor!.fullName,
    pinned ? 'TRUE' : 'FALSE',
    actor!.personId || '',
  ]);

  // Gửi Bell broadcast & Email nếu được chọn
  if (payload?.sendBell !== false) {
    await appendSheetRow(
      'THONG_BAO',
      buildNotificationRow(
        targetBranch === 'Tất cả' ? 'ALL' : targetBranch,
        targetBranch === 'Tất cả' ? 'ALL' : '',
        `[Bảng Tin Xứ Đoàn] ${title}`,
        `${content} — (${actor!.fullName})`
      )
    );
  }
  if (payload?.sendEmail) {
    const recipients = directory.masters
      .filter((m) => m.email && (targetBranch === 'Tất cả' || m.nganh === targetBranch))
      .map((m) => m.email);
    if (recipients.length > 0) {
      scheduleBackgroundEmail(
        {
          to: recipients,
          subject: `[Xứ Đoàn GX Bến Siêu] ${title}`,
          heading: `${category}: ${title}`,
          bodyLines: [
            content.replace(/\n/g, '<br/>'),
            `<i>Đăng bởi: ${actor!.fullName} (Phạm vi: ${targetBranch})</i>`,
          ],
          flags: sysConfig,
          categoryKey: 'EMAIL_ON_ANNOUNCEMENT',
        },
        'apiDangThongBaoDoan'
      );
    }
  }

  return jsonOk({
    success: true,
    message: 'Đã đăng Thông báo Hiệp thông lên Bảng tin Xứ Đoàn!',
  });
}

export async function handleApiXacNhanDaDocThongBaoDoan(
  ctx: BmbsRequestContext
): Promise<NextResponse> {
  const { args, allData, directory, getActor } = ctx;
  const [rowIndex, callerIdentifier] = args;
  const actor = getActor([callerIdentifier]);
  const master = actor?.master || resolveMasterPerson(directory, callerIdentifier);
  const pid = master?.personId || resolvePersonId(directory, callerIdentifier);
  const rIdx = Number(rowIndex);
  const row = (allData.ANNOUNCEMENTS || [])[rIdx - 1];
  if (!row) return jsonError('Không tìm thấy thông báo.');

  const currentReaders = String(row[8] || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  if (!currentReaders.includes(pid)) {
    currentReaders.push(pid);
    await updateSheetRange(`ANNOUNCEMENTS!I${rIdx}`, [[currentReaders.join(',')]]);
  }
  return jsonOk({ success: true, readCount: currentReaders.length });
}

export async function handleApiTaoBanSaoLuuDrive(ctx: BmbsRequestContext): Promise<NextResponse> {
  const { args, getActor } = ctx;
  const [, callerName] = args;
  const actor = getActor([callerName]);
  if (!RBAC.canSuperAdmin(actor) && !actor?.isBdh) {
    return jsonForbidden('Chỉ System Admin hoặc Ban Điều Hành mới có quyền sao lưu Drive!');
  }
  const backupRes = await createDriveBackupCopy();
  if (backupRes.success) {
    await appendSheetRow(
      'AUDIT_LOGS',
      buildAuditLogRow(
        actor!,
        'DRIVE_BACKUP',
        'ALL',
        backupRes.fileName || '',
        backupRes.message
      )
    );
  }
  return jsonOk(backupRes);
}
