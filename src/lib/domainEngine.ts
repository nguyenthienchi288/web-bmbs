import {
  batchUpdateValues,
  deleteSheetRows,
  overwriteSheetBody,
  type CellValue,
  type SheetName,
} from './googleSheets';
import {
  normalizeCompare,
  resolvePersonId,
  type MasterPerson,
  type PersonDirectory,
} from './identity';
import { nowVNString, type EmailSystemFlags } from './mailer';
import type { VerifiedActor } from './rbac';

export interface SystemConfig extends EmailSystemFlags {
  CURRENT_TERM: string;
  BASE_DILIGENCE_SCORE: number;
  DUES_WEEKLY_RATE: number;
  DUES_MODE: 'WEEKLY' | 'MONTHLY';
  LEAVE_ADVANCE_HOURS: number;
  PTS_VANG_LE: number;
  PTS_VANG_GL: number;
  PTS_TRE_CA: number;
  PTS_TRE_KHSH: number;
  PTS_VANG_HOP: number;
  PTS_DONG_PHUC: number;
  PTS_KHEN_THUONG: number;
  PTS_TRUC_THAY: number;
}

export function parseSystemConfig(configRowsWithHeader: CellValue[][]): SystemConfig {
  const map = new Map<string, string>();
  (configRowsWithHeader || []).slice(1).forEach((r) => {
    const k = String(r[0] || '').trim().toUpperCase();
    const v = String(r[1] ?? '').trim();
    if (k) map.set(k, v);
  });

  const num = (k: string, def: number) => {
    const val = Number(map.get(k));
    return Number.isFinite(val) && map.has(k) ? val : def;
  };
  const bool = (k: string, def: boolean) => {
    if (!map.has(k)) return def;
    return map.get(k)?.toUpperCase() !== 'FALSE';
  };

  return {
    CURRENT_TERM: map.get('CURRENT_TERM') || 'Năm học Giáo lý 2026-2027 • Học kỳ I',
    BASE_DILIGENCE_SCORE: num('BASE_DILIGENCE_SCORE', 90),
    DUES_WEEKLY_RATE: num('DUES_WEEKLY_RATE', 5000),
    DUES_MODE: (map.get('DUES_MODE')?.toUpperCase() === 'MONTHLY' ? 'MONTHLY' : 'WEEKLY'),
    LEAVE_ADVANCE_HOURS: num('LEAVE_ADVANCE_HOURS', 12),
    AUTO_EMAIL_ENABLED: bool('AUTO_EMAIL_ENABLED', true),
    EMAIL_ON_DISCIPLINE: bool('EMAIL_ON_DISCIPLINE', true),
    EMAIL_ON_LEAVE: bool('EMAIL_ON_LEAVE', true),
    EMAIL_ON_DUES: bool('EMAIL_ON_DUES', true),
    EMAIL_ON_SCHEDULE: bool('EMAIL_ON_SCHEDULE', true),
    EMAIL_ON_ANNOUNCEMENT: bool('EMAIL_ON_ANNOUNCEMENT', true),
    PTS_VANG_LE: num('PTS_VANG_LE', -10),
    PTS_VANG_GL: num('PTS_VANG_GL', -10),
    PTS_TRE_CA: num('PTS_TRE_CA', -5),
    PTS_TRE_KHSH: num('PTS_TRE_KHSH', -5),
    PTS_VANG_HOP: num('PTS_VANG_HOP', -8),
    PTS_DONG_PHUC: num('PTS_DONG_PHUC', -5),
    PTS_KHEN_THUONG: num('PTS_KHEN_THUONG', 5),
    PTS_TRUC_THAY: num('PTS_TRUC_THAY', 5),
  };
}

export function getDefaultPointsForDisciplineType(loai: unknown, cfg: SystemConfig): number {
  const norm = normalizeCompare(loai);
  if (!norm) return 0;
  if (norm.includes('nghi phep') || norm.includes('vang co phep') || norm.includes('duyet')) return 0;
  if (norm.includes('vang thanh le') || norm.includes('vang le')) return cfg.PTS_VANG_LE;
  if (norm.includes('vang day giao ly') || norm.includes('vang giao ly') || norm.includes('vang sinh hoat')) {
    return cfg.PTS_VANG_GL;
  }
  if (norm.includes('vang hop')) return cfg.PTS_VANG_HOP;
  if (norm.includes('nop tre khsh') || norm.includes('tre khsh')) return cfg.PTS_TRE_KHSH;
  if (norm.includes('dong phuc') || norm.includes('khan quang')) return cfg.PTS_DONG_PHUC;
  if (norm.includes('di tre') || norm.includes('tre/bo ca') || norm.includes('bo ca truc')) return cfg.PTS_TRE_CA;
  if (norm.includes('day thay') || norm.includes('truc thay')) return cfg.PTS_TRUC_THAY;
  if (
    norm.includes('khen thuong') ||
    norm.includes('thanh tich') ||
    norm.includes('ho tro trai') ||
    norm.includes('chien dich')
  ) {
    return cfg.PTS_KHEN_THUONG;
  }
  return 0;
}

export function parseRowPointsDelta(klRow: CellValue[], cfg: SystemConfig): number {
  const rawDelta = klRow[8];
  if (rawDelta !== undefined && rawDelta !== null && String(rawDelta).trim() !== '') {
    const parsed = Number(rawDelta);
    if (Number.isFinite(parsed)) return parsed;
  }
  return getDefaultPointsForDisciplineType(klRow[5], cfg);
}

export function buildAuditLogRow(
  actor: Pick<VerifiedActor, 'username' | 'fullName' | 'role'> | { username: string; fullName: string; role: string },
  actionType: string,
  targetSheet: string,
  targetRef: string,
  summary: string,
  detailsObj: Record<string, unknown> = {}
): CellValue[] {
  const logId = `LOG-${Date.now()}-${Math.floor(10 + Math.random() * 89)}`;
  let detailsJson = '{}';
  try {
    detailsJson = JSON.stringify(detailsObj).slice(0, 4000);
  } catch {
    detailsJson = '{}';
  }
  return [
    logId,
    nowVNString(),
    actor.username || '',
    actor.fullName || '',
    actor.role || '',
    actionType,
    targetSheet,
    targetRef,
    summary,
    detailsJson,
  ];
}

export async function recomputeStatsAndSyncSheets(
  allData: Record<SheetName, CellValue[][]>,
  directory: PersonDirectory,
  cfg: SystemConfig
): Promise<{
  thongKeRows: CellValue[][];
}> {
  const logCountMap = new Map<string, number>();
  const currentCountMap = new Map<string, number>();
  const netPointsMap = new Map<string, number>();
  const duesPaidMap = new Map<string, number>();

  // 1. LOG_TRUC
  (allData.LOG_TRUC || []).slice(1).forEach((r) => {
    const pid = resolvePersonId(directory, r[8]);
    if (pid) logCountMap.set(pid, (logCountMap.get(pid) || 0) + 1);
  });

  // 2. LICH
  (allData.LICH || []).slice(1).forEach((r) => {
    const pid = resolvePersonId(directory, r[6]);
    if (pid) currentCountMap.set(pid, (currentCountMap.get(pid) || 0) + 1);
  });

  // 3. KY_LUAT (bỏ qua các dòng đã Thu hồi REVERTED / ARCHIVED)
  (allData.KY_LUAT || []).slice(1).forEach((r) => {
    const st = String(r[11] || 'ACTIVE').trim().toUpperCase();
    if (st === 'REVERTED' || st === 'ARCHIVED') return;
    const pid = resolvePersonId(directory, r[3], r[9]);
    const delta = parseRowPointsDelta(r, cfg);
    if (pid) netPointsMap.set(pid, (netPointsMap.get(pid) || 0) + delta);
  });

  // 4. QUAN_LY_QUY (cộng dồn theo Person_ID)
  (allData.QUAN_LY_QUY || []).slice(1).forEach((r) => {
    const pStatus = String(r[6] || '').trim().toUpperCase();
    if (pStatus !== 'PAID') return;
    const amt = Number(r[5] || 0);
    if (!Number.isFinite(amt) || amt <= 0) return;
    const pid = resolvePersonId(directory, r[3], r[9]);
    if (pid) duesPaidMap.set(pid, (duesPaidMap.get(pid) || 0) + amt);
  });

  // Tính trung bình ca của nhóm active không miễn
  const activeMasters = directory.masters.filter(
    (m) => !m.isExemptSystemAccount && m.capBac !== 'Huynh trưởng Đồng hành'
  );
  let sumTotal = 0;
  activeMasters.forEach((m) => {
    sumTotal += (logCountMap.get(m.personId) || 0) + (currentCountMap.get(m.personId) || 0);
  });
  const avgTotal = activeMasters.length > 0 ? sumTotal / activeMasters.length : 0;

  const dsBatchUpdates: { range: string; values: CellValue[][] }[] = [];
  const thongKeRows: CellValue[][] = [];

  directory.masters.forEach((m) => {
    const logC = logCountMap.get(m.personId) || 0;
    const curC = currentCountMap.get(m.personId) || 0;
    const total = logC + curC;
    const netPts = netPointsMap.get(m.personId) || 0;
    const duesPaid = duesPaidMap.get(m.personId) || 0;

    // Mọi Trưởng (kể cả Admin) nếu không gắn cờ miễn trừ kỹ thuật đều được tính Điểm Chuyên Cần
    const rawScore = m.isExemptSystemAccount
      ? cfg.BASE_DILIGENCE_SCORE
      : cfg.BASE_DILIGENCE_SCORE + logC * 2 + netPts;
    const diligenceScore = Math.max(0, Math.min(100, Math.round(rawScore)));

    m.diligenceScore = diligenceScore;
    m.totalDuesPaid = duesPaid;

    let balanceStatus = 'Cân bằng';
    if (m.isExemptSystemAccount) balanceStatus = 'Miễn tính trực';
    else if (m.capBac === 'Huynh trưởng Đồng hành') balanceStatus = 'Đồng hành';
    else if (m.status === 'Tạm ngưng' || m.activityStatus !== 'Đang phục vụ') balanceStatus = m.activityStatus || 'Tạm ngưng';
    else if (total === 0) balanceStatus = 'Chưa có ca trực';
    else if (total > avgTotal + 1.5) balanceStatus = 'Đang trực nhiều';
    else if (total < avgTotal - 1.5) balanceStatus = 'Cần ưu tiên ca';

    let promoEligible = 'Đủ điều kiện';
    if (m.isExemptSystemAccount) promoEligible = 'Không áp dụng';
    else if (m.capBac === 'Huynh trưởng') promoEligible = 'Đã Tuyên hứa';
    else if (m.capBac === 'Huynh trưởng Đồng hành') promoEligible = 'Đồng hành';
    else if (m.status === 'Tạm ngưng' || m.activityStatus !== 'Đang phục vụ') promoEligible = 'Tạm hoãn';
    else if (diligenceScore < 75 || m.status === 'Cần cố gắng') promoEligible = 'Cần rèn luyện thêm';

    // Cập nhật đồng bộ cột Q (Diligence_Score), R (Total_Dues_Paid), S (Person_ID) cho TẤT CẢ các dòng DANH_SACH thuộc Person_ID này
    m.linkedDsRowIndices.forEach((rIdx) => {
      dsBatchUpdates.push({
        range: `DANH_SACH!Q${rIdx}:S${rIdx}`,
        values: [[diligenceScore, duesPaid, m.personId]],
      });
    });

    // Cũng đồng bộ Person_ID lên TAI_KHOAN cột H
    m.linkedTkRowIndices.forEach((rIdx) => {
      dsBatchUpdates.push({
        range: `TAI_KHOAN!H${rIdx}`,
        values: [[m.personId]],
      });
    });

    thongKeRows.push([
      m.canonicalName,
      m.nganh,
      logC,
      curC,
      total,
      balanceStatus,
      diligenceScore,
      m.status || 'Tốt',
      promoEligible,
      m.promotionNotes || '',
      duesPaid,
      m.personId,
    ]);
  });

  await Promise.all([
    dsBatchUpdates.length > 0 ? batchUpdateValues(dsBatchUpdates) : Promise.resolve(),
    overwriteSheetBody('THONG_KE', thongKeRows),
  ]);

  return { thongKeRows };
}

function formatDateDDMMYYYY(d: Date): string {
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

function isMemberBusyOnDate(m: MasterPerson, dateObj: Date, thuStr: string): boolean {
  if (m.busyFixed) {
    const fixed = m.busyFixed.split(/[,;|]/).map((s) => s.trim().toUpperCase()).filter(Boolean);
    if (fixed.includes(thuStr.toUpperCase())) return true;
  }
  if (m.busyDates) {
    const fullStr = formatDateDDMMYYYY(dateObj);
    const shortStr = fullStr.slice(0, 5);
    const dayOnly = String(dateObj.getDate());
    const dates = m.busyDates.split(/[,;|]/).map((s) => s.trim()).filter(Boolean);
    if (dates.includes(fullStr) || dates.includes(shortStr) || dates.includes(dayOnly)) return true;
  }
  return false;
}

export function generateMonthlySchedule(
  allData: Record<SheetName, CellValue[][]>,
  directory: PersonDirectory,
  year: number,
  monthZeroBased: number,
  targetNganh: string,
  startNganh: string
): { success: boolean; rows: CellValue[][]; message: string } {
  const THU_TU_NGANH = ['Chiên', 'Ấu', 'Thiếu', 'Nghĩa'];
  const startIdx = THU_TU_NGANH.indexOf(startNganh);
  const effectiveStartIdx = startIdx >= 0 ? startIdx : 0;

  // Cấu hình công việc từ CAU_HINH
  const configRows = (allData.CAU_HINH || []).slice(1).filter((r) => String(r[4]).toUpperCase() === 'TRUE');
  const jobsByThu = new Map<string, { congViec: string; soLuong: number; onlyWeekdayCapable: boolean }[]>();
  configRows.forEach((r) => {
    const thu = String(r[0] || '').trim().toUpperCase();
    const congViec = String(r[1] || '').trim();
    const soLuong = Math.max(1, Number(r[2] || 1));
    const onlyWeekday = String(r[3]).toUpperCase() === 'TRUE';
    if (!thu || !congViec) return;
    if (!jobsByThu.has(thu)) jobsByThu.set(thu, []);
    jobsByThu.get(thu)!.push({ congViec, soLuong, onlyWeekdayCapable: onlyWeekday });
  });

  if (jobsByThu.size === 0) {
    jobsByThu.set('T2', [{ congViec: 'Trực còi', soLuong: 1, onlyWeekdayCapable: true }]);
    jobsByThu.set('T3', [{ congViec: 'Trực còi', soLuong: 1, onlyWeekdayCapable: true }]);
    jobsByThu.set('T4', [{ congViec: 'Trực còi', soLuong: 1, onlyWeekdayCapable: true }]);
    jobsByThu.set('T5', [{ congViec: 'Trực còi', soLuong: 1, onlyWeekdayCapable: true }]);
    jobsByThu.set('T6', [{ congViec: 'Trực còi', soLuong: 1, onlyWeekdayCapable: true }]);
    jobsByThu.set('CN', [
      { congViec: 'Trực còi (Sáng - Chiều)', soLuong: 1, onlyWeekdayCapable: false },
      { congViec: 'Trực mic nghi thức chào cờ', soLuong: 1, onlyWeekdayCapable: false },
      { congViec: 'Cầm cờ xứ đoàn', soLuong: 1, onlyWeekdayCapable: false },
      { congViec: 'Hầu cờ nghi thức chào cờ', soLuong: 2, onlyWeekdayCapable: false },
    ]);
  }

  // Tập ngày nghỉ phép đã duyệt (LEAVE_REQUESTS APPROVED + KY_LUAT Nghỉ phép) theo Person_ID
  const leaveDatesByPid = new Map<string, Set<string>>();
  const addLeaveDate = (pid: string, dateStr: string) => {
    if (!pid || !dateStr) return;
    if (!leaveDatesByPid.has(pid)) leaveDatesByPid.set(pid, new Set());
    leaveDatesByPid.get(pid)!.add(dateStr.trim());
    if (dateStr.trim().length >= 5) leaveDatesByPid.get(pid)!.add(dateStr.trim().slice(0, 5));
  };

  (allData.KY_LUAT || []).slice(1).forEach((r) => {
    if (String(r[11] || '').toUpperCase() === 'REVERTED') return;
    if (normalizeCompare(r[5]).includes('nghi phep')) {
      const pid = resolvePersonId(directory, r[3], r[9]);
      addLeaveDate(pid, String(r[2] || ''));
    }
  });
  (allData.LEAVE_REQUESTS || []).slice(1).forEach((r) => {
    if (String(r[12] || '').toUpperCase() === 'APPROVED') {
      const pid = resolvePersonId(directory, r[3], r[2]);
      addLeaveDate(pid, String(r[6] || ''));
    }
  });

  // Lịch sử tổng ca tích lũy từ LOG_TRUC
  const totalLoad = new Map<string, number>();
  const jobHistory = new Map<string, Map<string, number>>();
  (allData.LOG_TRUC || []).slice(1).forEach((r) => {
    const pid = resolvePersonId(directory, r[8]);
    if (!pid) return;
    totalLoad.set(pid, (totalLoad.get(pid) || 0) + 1);
    const job = String(r[7] || '').trim();
    if (!jobHistory.has(pid)) jobHistory.set(pid, new Map());
    jobHistory.get(pid)!.set(job, (jobHistory.get(pid)!.get(job) || 0) + 1);
  });

  const existingLichRows = (allData.LICH || []).slice(1);
  const keptRows: CellValue[][] =
    targetNganh && targetNganh !== 'Tất cả'
      ? existingLichRows.filter((r) => String(r[1] || '').trim() !== targetNganh)
      : [];

  const daysInMonth = new Date(year, monthZeroBased + 1, 0).getDate();
  const weekLoad = new Map<string, number>();
  const lastAssignedDate = new Map<string, number>();
  const generatedRows: CellValue[][] = [];

  const firstDayOfMonth = new Date(year, monthZeroBased, 1);
  const firstDow = firstDayOfMonth.getDay(); // 0=CN..6=T7
  const daysSinceMon = firstDow === 0 ? 6 : firstDow - 1;
  const week1Monday = new Date(year, monthZeroBased, 1 - daysSinceMon);

  let currentWeekNo = -1;

  for (let day = 1; day <= daysInMonth; day++) {
    const curDate = new Date(year, monthZeroBased, day);
    const dow = curDate.getDay();
    if (dow === 6) continue; // Thứ 7 không có ca

    const thuCode = dow === 0 ? 'CN' : `T${dow + 1}`;
    const jobs = jobsByThu.get(thuCode);
    if (!jobs || jobs.length === 0) continue;

    const diffDays = Math.floor((curDate.getTime() - week1Monday.getTime()) / (24 * 60 * 60 * 1000));
    const weekNo = Math.floor(diffDays / 7) + 1;
    if (weekNo !== currentWeekNo) {
      currentWeekNo = weekNo;
      weekLoad.clear();
    }

    const nganhTruc = THU_TU_NGANH[(effectiveStartIdx + weekNo - 1) % THU_TU_NGANH.length];
    if (targetNganh && targetNganh !== 'Tất cả' && nganhTruc !== targetNganh) {
      continue;
    }

    const pool = directory.masters.filter(
      (m) =>
        m.nganh === nganhTruc &&
        m.active &&
        !m.isExemptSystemAccount &&
        m.capBac !== 'Huynh trưởng Đồng hành' &&
        m.status !== 'Tạm ngưng' &&
        m.activityStatus === 'Đang phục vụ'
    );

    if (pool.length === 0) continue;

    const usedToday = new Set<string>();
    const dateStr = formatDateDDMMYYYY(curDate);
    const shortStr = dateStr.slice(0, 5);
    const dayTimestamp = curDate.getTime();

    jobs.forEach((job) => {
      for (let slot = 1; slot <= job.soLuong; slot++) {
        const pickCandidate = (tier: 1 | 2 | 3): MasterPerson | null => {
          const candidates = pool.filter((m) => {
            if (tier <= 2 && usedToday.has(m.personId)) return false;
            if (tier === 1) {
              if (job.onlyWeekdayCapable && !m.canWeekday) return false;
              if (isMemberBusyOnDate(m, curDate, thuCode)) return false;
              const lSet = leaveDatesByPid.get(m.personId);
              if (lSet && (lSet.has(dateStr) || lSet.has(shortStr))) return false;
            }
            return true;
          });
          if (candidates.length === 0) return null;

          let best: MasterPerson | null = null;
          let bestScore = Infinity;
          candidates.forEach((m) => {
            const tLoad = totalLoad.get(m.personId) || 0;
            const wLoad = weekLoad.get(m.personId) || 0;
            const lastMs = lastAssignedDate.get(m.personId);
            let consecutivePenalty = 0;
            if (lastMs !== undefined) {
              const gapDays = Math.round((dayTimestamp - lastMs) / (24 * 60 * 60 * 1000));
              if (gapDays === 1) consecutivePenalty = 30;
              else if (gapDays === 2) consecutivePenalty = 8;
            }
            const sameJobCount = jobHistory.get(m.personId)?.get(job.congViec) || 0;
            const score =
              tLoad * 100 + wLoad * 40 + consecutivePenalty + sameJobCount * 4 + Math.random() * 0.9;
            if (score < bestScore) {
              bestScore = score;
              best = m;
            }
          });
          return best;
        };

        const chosen = pickCandidate(1) || pickCandidate(2) || pickCandidate(3);
        if (chosen) {
          usedToday.add(chosen.personId);
          totalLoad.set(chosen.personId, (totalLoad.get(chosen.personId) || 0) + 1);
          weekLoad.set(chosen.personId, (weekLoad.get(chosen.personId) || 0) + 1);
          lastAssignedDate.set(chosen.personId, dayTimestamp);
          if (!jobHistory.has(chosen.personId)) jobHistory.set(chosen.personId, new Map());
          jobHistory
            .get(chosen.personId)!
            .set(job.congViec, (jobHistory.get(chosen.personId)!.get(job.congViec) || 0) + 1);

          generatedRows.push([
            `Tuần ${weekNo}`,
            nganhTruc,
            dateStr,
            thuCode,
            job.congViec,
            slot,
            chosen.canonicalName,
            'Chờ trực',
          ]);
        }
      }
    });
  }

  const finalRows = keptRows.concat(generatedRows);
  return {
    success: true,
    rows: finalRows,
    message: `Đã tự động chia ${generatedRows.length} ca trực cho Tháng ${monthZeroBased + 1}/${year} (Phạm vi: ${targetNganh || 'Tất cả'})!`,
  };
}

export interface DuplicateDuesPreview {
  duplicateGroups: {
    personId: string;
    canonicalName: string;
    billingCycle: string;
    keptRowIndex: number;
    deleteRowIndices: number[];
    mergedAmount: number;
    mergedStatus: string;
    rawNames: string[];
  }[];
  rowsToNormalizeCount: number;
  rowsToDeleteCount: number;
  totalGroupsAffected: number;
}

export async function previewOrExecuteMergeDuplicateDues(
  allData: Record<SheetName, CellValue[][]>,
  directory: PersonDirectory,
  execute: boolean,
  actor?: VerifiedActor | null
): Promise<DuplicateDuesPreview> {
  const quyRows = (allData.QUAN_LY_QUY || []).slice(1);
  const groups = new Map<
    string,
    {
      personId: string;
      canonicalName: string;
      branch: string;
      billingCycle: string;
      rows: {
        rowIndex: number;
        txId: string;
        timestamp: string;
        memberName: string;
        branch: string;
        amount: number;
        status: string;
        method: string;
        recordedBy: string;
        existingPid: string;
      }[];
    }
  >();

  quyRows.forEach((r, idx) => {
    const rowIndex = idx + 2;
    const cycle = String(r[2] || '').trim();
    const rawName = String(r[3] || '').trim();
    if (!cycle && !rawName) return;

    const pid = resolvePersonId(directory, rawName, r[9]);
    const master = directory.byPersonId.get(pid);
    const canonicalName = master?.canonicalName || rawName;
    const branch = master?.nganh || String(r[4] || '').trim() || 'Chiên';
    const key = `${pid}__${normalizeCompare(cycle)}`;

    if (!groups.has(key)) {
      groups.set(key, {
        personId: pid,
        canonicalName,
        branch,
        billingCycle: cycle,
        rows: [],
      });
    }

    groups.get(key)!.rows.push({
      rowIndex,
      txId: String(r[0] || '').trim(),
      timestamp: String(r[1] || '').trim(),
      memberName: rawName,
      branch: String(r[4] || '').trim(),
      amount: Number(r[5] || 0),
      status: String(r[6] || 'UNPAID').trim().toUpperCase(),
      method: String(r[7] || 'Cash').trim(),
      recordedBy: String(r[8] || '').trim(),
      existingPid: String(r[9] || '').trim(),
    });
  });

  const duplicateGroups: DuplicateDuesPreview['duplicateGroups'] = [];
  const updates: { range: string; values: CellValue[][] }[] = [];
  const rowsToDelete: number[] = [];
  let rowsToNormalizeCount = 0;

  groups.forEach((g) => {
    if (g.rows.length === 1) {
      const only = g.rows[0];
      if (only.memberName !== g.canonicalName || only.existingPid !== g.personId) {
        rowsToNormalizeCount++;
        updates.push({
          range: `QUAN_LY_QUY!D${only.rowIndex}:J${only.rowIndex}`,
          values: [[
            g.canonicalName,
            g.branch,
            only.amount,
            only.status,
            only.method,
            only.recordedBy,
            g.personId,
          ]],
        });
      }
      return;
    }

    // Có >= 2 dòng cùng (Person_ID, Billing_Cycle) -> gộp an toàn
    const sorted = [...g.rows].sort((a, b) => {
      const aPaid = a.status === 'PAID' ? 1 : 0;
      const bPaid = b.status === 'PAID' ? 1 : 0;
      if (aPaid !== bPaid) return bPaid - aPaid;
      return b.amount - a.amount;
    });

    const keeper = sorted[0];
    const extras = sorted.slice(1);

    // Nếu cả 2 đều PAID -> lấy mức lớn hơn (tránh cộng gấp đôi nếu lỡ nhập 2 tài khoản), giữ nguyên vết mã GD cũ trong ghi chú Method
    const hasPaid = sorted.some((x) => x.status === 'PAID');
    const mergedStatus = hasPaid ? 'PAID' : keeper.status;
    const mergedAmount = hasPaid
      ? Math.max(...sorted.filter((x) => x.status === 'PAID').map((x) => x.amount))
      : 0;
    const mergedIds = extras.map((x) => x.txId).filter(Boolean).join(', ');
    const mergedMethod = mergedIds && !keeper.method.includes('Gộp')
      ? `${keeper.method} [Gộp: ${mergedIds}]`
      : keeper.method;

    const deleteIndices = extras.map((x) => x.rowIndex);
    rowsToDelete.push(...deleteIndices);
    rowsToNormalizeCount++;

    updates.push({
      range: `QUAN_LY_QUY!D${keeper.rowIndex}:J${keeper.rowIndex}`,
      values: [[
        g.canonicalName,
        g.branch,
        mergedAmount,
        mergedStatus,
        mergedMethod,
        keeper.recordedBy || actor?.fullName || '',
        g.personId,
      ]],
    });

    duplicateGroups.push({
      personId: g.personId,
      canonicalName: g.canonicalName,
      billingCycle: g.billingCycle,
      keptRowIndex: keeper.rowIndex,
      deleteRowIndices: deleteIndices,
      mergedAmount,
      mergedStatus,
      rawNames: Array.from(new Set(g.rows.map((x) => x.memberName))),
    });
  });

  if (execute) {
    if (updates.length > 0) {
      await batchUpdateValues(updates);
    }
    if (rowsToDelete.length > 0) {
      await deleteSheetRows('QUAN_LY_QUY', rowsToDelete);
    }
  }

  return {
    duplicateGroups,
    rowsToNormalizeCount,
    rowsToDeleteCount: rowsToDelete.length,
    totalGroupsAffected: duplicateGroups.length,
  };
}

export function computeUpcomingFeastsAndBirthdays(masters: MasterPerson[]): {
  personId: string;
  name: string;
  nganh: string;
  type: 'BON_MANG' | 'SINH_NHAT';
  dateStr: string;
  daysLeft: number;
}[] {
  const vnNow = new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Ho_Chi_Minh' }));
  const today = new Date(vnNow.getFullYear(), vnNow.getMonth(), vnNow.getDate());
  const results: {
    personId: string;
    name: string;
    nganh: string;
    type: 'BON_MANG' | 'SINH_NHAT';
    dateStr: string;
    daysLeft: number;
  }[] = [];

  const calcDaysUntil = (rawDate: string): number | null => {
    const clean = String(rawDate || '').trim();
    const m = clean.match(/^(\d{1,2})[\/\-](\d{1,2})/);
    if (!m) return null;
    const d = Number(m[1]);
    const mo = Number(m[2]);
    if (d < 1 || d > 31 || mo < 1 || mo > 12) return null;
    let candidate = new Date(today.getFullYear(), mo - 1, d);
    if (candidate.getTime() < today.getTime()) {
      candidate = new Date(today.getFullYear() + 1, mo - 1, d);
    }
    return Math.round((candidate.getTime() - today.getTime()) / (24 * 60 * 60 * 1000));
  };

  masters.forEach((m) => {
    if (m.activityStatus === 'Cựu Trưởng') return;
    if (m.feastDay) {
      const days = calcDaysUntil(m.feastDay);
      if (days !== null && days <= 30) {
        results.push({
          personId: m.personId,
          name: m.canonicalName,
          nganh: m.nganh,
          type: 'BON_MANG',
          dateStr: m.feastDay,
          daysLeft: days,
        });
      }
    }
    if (m.birthDate) {
      const days = calcDaysUntil(m.birthDate);
      if (days !== null && days <= 30) {
        results.push({
          personId: m.personId,
          name: m.canonicalName,
          nganh: m.nganh,
          type: 'SINH_NHAT',
          dateStr: m.birthDate,
          daysLeft: days,
        });
      }
    }
  });

  results.sort((a, b) => a.daysLeft - b.daysLeft);
  return results;
}
