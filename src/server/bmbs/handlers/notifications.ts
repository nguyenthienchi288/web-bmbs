import { NextResponse } from 'next/server';
import { batchUpdateValues, type CellValue } from '@/src/lib/googleSheets';
import {
  normalizeCompare,
  resolveMasterPerson,
  resolvePersonId,
} from '@/src/lib/identity';
import type { BmbsRequestContext } from '../context';
import { jsonOk } from '../http';

export async function handleApiGetThongBao(ctx: BmbsRequestContext): Promise<NextResponse> {
  const { args, allData, directory } = ctx;
  const [identifier] = args;
  const master = resolveMasterPerson(directory, identifier);
  const targetPid = master?.personId || resolvePersonId(directory, identifier);
  const targetNorms = new Set<string>([
    normalizeCompare(identifier),
    ...(master
      ? [
          normalizeCompare(master.canonicalName),
          ...master.linkedDisplayNames.map(normalizeCompare),
          ...master.linkedUsernames.map(normalizeCompare),
        ]
      : []),
  ]);

  const rows = (allData.THONG_BAO || []).slice(1);
  const notifications = [];
  let unreadCount = 0;

  for (let i = rows.length - 1; i >= 0; i--) {
    const r = rows[i];
    const recNorm = normalizeCompare(r[2]);
    const rowPid = String(r[6] || '').trim() || resolvePersonId(directory, r[2]);
    const isBroadcast = recNorm === 'all' || recNorm === 'tat ca' || rowPid === 'ALL';
    const isMatch =
      !identifier || isBroadcast || (targetPid && rowPid === targetPid) || targetNorms.has(recNorm);

    if (isMatch) {
      const isUnread = normalizeCompare(r[5]) !== 'read';
      if (isUnread) unreadCount++;
      notifications.push({
        rowIndex: i + 2,
        notificationId: String(r[0] || ''),
        timestamp: String(r[1] || ''),
        recipient: String(r[2] || ''),
        title: String(r[3] || ''),
        content: String(r[4] || ''),
        status: isUnread ? 'Unread' : 'Read',
        personId: rowPid,
      });
    }
  }
  return jsonOk({ success: true, notifications: notifications.slice(0, 60), unreadCount });
}

export async function handleApiMarkThongBaoRead(ctx: BmbsRequestContext): Promise<NextResponse> {
  const { args, allData, directory } = ctx;
  const [notificationId, identifier] = args;
  const master = resolveMasterPerson(directory, identifier);
  const targetPid = master?.personId || resolvePersonId(directory, identifier);
  const targetNorms = new Set<string>([
    normalizeCompare(identifier),
    ...(master
      ? [
          normalizeCompare(master.canonicalName),
          ...master.linkedDisplayNames.map(normalizeCompare),
          ...master.linkedUsernames.map(normalizeCompare),
        ]
      : []),
  ]);

  const rows = (allData.THONG_BAO || []).slice(1);
  const updates: { range: string; values: CellValue[][] }[] = [];

  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    const recNorm = normalizeCompare(r[2]);
    const rowPid = String(r[6] || '').trim() || resolvePersonId(directory, r[2]);
    const isMatch =
      notificationId === 'ALL'
        ? ((targetPid && rowPid === targetPid) || targetNorms.has(recNorm)) &&
          normalizeCompare(r[5]) !== 'read'
        : String(r[0] || '').trim() === String(notificationId || '').trim();

    if (isMatch) {
      updates.push({ range: `THONG_BAO!F${i + 2}`, values: [['Read']] });
      if (notificationId !== 'ALL') break;
    }
  }

  if (updates.length > 0) {
    await batchUpdateValues(updates);
  }
  return jsonOk({
    success: true,
    updatedCount: updates.length,
    message: `Đã đánh dấu đã đọc ${updates.length} thông báo!`,
  });
}
