import { NextResponse } from 'next/server';
import { batchUpdateValues, type CellValue } from '@/src/lib/googleSheets';
import {
  normalizeCompare,
  resolveMasterPerson,
  resolvePersonId,
} from '@/src/lib/identity';
import type { BmbsRequestContext } from '../context';
import { jsonForbidden, jsonOk, jsonUnauthorized } from '../http';

export async function handleApiGetThongBao(ctx: BmbsRequestContext): Promise<NextResponse> {
  const { args, allData, directory, getActor } = ctx;
  const actor = getActor([]);
  if (!actor) {
    return jsonUnauthorized();
  }

  const [requestedId] = args;
  const useCustomTarget = Boolean(actor.isAdmin && requestedId);
  const effectiveIdentifier = useCustomTarget ? requestedId : actor.personId || actor.fullName;
  const master = useCustomTarget
    ? resolveMasterPerson(directory, requestedId)
    : actor.master || resolveMasterPerson(directory, actor.fullName, actor.personId);
  const targetPid = master?.personId || resolvePersonId(directory, effectiveIdentifier);
  const targetNorms = new Set<string>(
    [
      normalizeCompare(effectiveIdentifier),
      ...(!useCustomTarget
        ? [normalizeCompare(actor.fullName), normalizeCompare(actor.username)]
        : []),
      ...(master
        ? [
            normalizeCompare(master.canonicalName),
            ...master.linkedDisplayNames.map(normalizeCompare),
            ...master.linkedUsernames.map(normalizeCompare),
          ]
        : []),
    ].filter(Boolean)
  );

  const rows = (allData.THONG_BAO || []).slice(1);
  const notifications = [];
  let unreadCount = 0;

  for (let i = rows.length - 1; i >= 0; i--) {
    const r = rows[i];
    const recNorm = normalizeCompare(r[2]);
    const rowPid = String(r[6] || '').trim() || resolvePersonId(directory, r[2]);
    const isBroadcast = recNorm === 'all' || recNorm === 'tat ca' || rowPid === 'ALL';
    const isMatch =
      isBroadcast || (Boolean(targetPid) && rowPid === targetPid) || targetNorms.has(recNorm);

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
  const { args, allData, directory, getActor } = ctx;
  const actor = getActor([]);
  if (!actor) {
    return jsonUnauthorized();
  }

  const [notificationId, requestedId] = args;
  const useCustomTarget = Boolean(actor.isAdmin && requestedId);
  const effectiveIdentifier = useCustomTarget ? requestedId : actor.personId || actor.fullName;
  const master = useCustomTarget
    ? resolveMasterPerson(directory, requestedId)
    : actor.master || resolveMasterPerson(directory, actor.fullName, actor.personId);
  const targetPid = master?.personId || resolvePersonId(directory, effectiveIdentifier);
  const targetNorms = new Set<string>(
    [
      normalizeCompare(effectiveIdentifier),
      ...(!useCustomTarget
        ? [normalizeCompare(actor.fullName), normalizeCompare(actor.username)]
        : []),
      ...(master
        ? [
            normalizeCompare(master.canonicalName),
            ...master.linkedDisplayNames.map(normalizeCompare),
            ...master.linkedUsernames.map(normalizeCompare),
          ]
        : []),
    ].filter(Boolean)
  );

  const rows = (allData.THONG_BAO || []).slice(1);
  const updates: { range: string; values: CellValue[][] }[] = [];

  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    const recNorm = normalizeCompare(r[2]);
    const rowPid = String(r[6] || '').trim() || resolvePersonId(directory, r[2]);
    const isBroadcast = recNorm === 'all' || recNorm === 'tat ca' || rowPid === 'ALL';
    const isOwned =
      isBroadcast || (Boolean(targetPid) && rowPid === targetPid) || targetNorms.has(recNorm);

    if (notificationId === 'ALL') {
      if (isOwned && normalizeCompare(r[5]) !== 'read') {
        updates.push({ range: `THONG_BAO!F${i + 2}`, values: [['Read']] });
      }
    } else if (String(r[0] || '').trim() === String(notificationId || '').trim()) {
      if (!actor.isAdmin && !isOwned) {
        return jsonForbidden('Bạn không có quyền thao tác thông báo của Trưởng khác!');
      }
      updates.push({ range: `THONG_BAO!F${i + 2}`, values: [['Read']] });
      break;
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
