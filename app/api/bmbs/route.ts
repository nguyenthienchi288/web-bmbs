import { NextResponse } from 'next/server';
import {
  appendSheetRow,
  appendSheetRows,
  batchUpdateValues,
  createDriveBackupCopy,
  deleteSheetRow,
  getAllSheetsData,
  overwriteSheetBody,
  updateSheetRange,
  uploadImageToDrive,
  type CellValue,
} from '../../../src/lib/googleSheets';
import {
  buildPersonDirectory,
  normalizeCompare,
  resolveMasterPerson,
  resolvePersonId,
  stripRoleTagsFromName,
} from '../../../src/lib/identity';
import {
  buildActorFromMasterOrRows,
  inferRoleFromTitle,
  RBAC,
  resolveVerifiedActor,
  signSessionToken,
} from '../../../src/lib/rbac';
import {
  buildNotificationRow,
  nowVNString,
  sendTnttEmail,
} from '../../../src/lib/mailer';
import {
  buildAuditLogRow,
  computeUpcomingFeastsAndBirthdays,
  generateMonthlySchedule,
  getDefaultPointsForDisciplineType,
  parseRowPointsDelta,
  parseSystemConfig,
  previewOrExecuteMergeDuplicateDues,
  recomputeStatsAndSyncSheets,
} from '../../../src/lib/domainEngine';

function todayVN(): string {
  return new Date().toLocaleDateString('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
  });
}

const CHI_DOAN_MAP: Record<string, string> = {
  Chiên: 'Chiên 1',
  Ấu: 'Ấu 1',
  Thiếu: 'Thiếu 1',
  Nghĩa: 'Nghĩa 1',
  Hiệp: 'Hiệp 1',
};

export async function GET() {
  try {
    const data = await getAllSheetsData();
    const directory = buildPersonDirectory(data.DANH_SACH || [], data.TAI_KHOAN || []);
    return NextResponse.json({
      success: true,
      dbVersion: '3.0.0',
      soNhanSu: (data.DANH_SACH?.length || 1) - 1,
      soTruongDuyNhat: directory.masters.length,
      soCaTruc: (data.LICH?.length || 1) - 1,
      sheetsLoaded: Object.keys(data),
    });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const fn: string = body.functionName || body.action || '';
    const args: any[] = Array.isArray(body.args) ? body.args : body.payload ? [body.payload] : [];
    const allData = await getAllSheetsData();
    const directory = buildPersonDirectory(allData.DANH_SACH || [], allData.TAI_KHOAN || []);
    const sysConfig = parseSystemConfig(allData.SYSTEM_CONFIG || []);

    const getActor = (fallbackIds: unknown[] = []) =>
      resolveVerifiedActor(request, allData.TAI_KHOAN || [], directory, fallbackIds);

    switch (fn) {
      // =====================================================================
      // 1. ĐĂNG NHẬP & ĐỊNH DANH MASTER PERSON ID
      // =====================================================================
      case 'apiLogin': {
        const [username, password] = args;
        const uClean = String(username || '').trim().toLowerCase();
        const uNorm = normalizeCompare(username);
        const pClean = String(password || '').trim();

        const tkRows = (allData.TAI_KHOAN || []).slice(1);
        const dsRows = (allData.DANH_SACH || []).slice(1);

        const matchedMember = dsRows.find((r) => {
          const code = String(r[13] || '').trim().toLowerCase();
          const email = String(r[3] || '').trim().toLowerCase();
          const name = normalizeCompare(r[0]);
          const cleanName = normalizeCompare(stripRoleTagsFromName(r[0]));
          return (
            (code && code === uClean) ||
            (email && email === uClean) ||
            name === uNorm ||
            cleanName === uNorm
          );
        });

        // Kiểm tra bảng TAI_KHOAN
        for (const r of tkRows) {
          const tkUser = String(r[0] || '').trim().toLowerCase();
          const tkPass = String(r[1] || '').trim();
          const tkName = String(r[2] || '').trim();
          const active = String(r[5]).toUpperCase() === 'TRUE';

          if (active && (tkUser === uClean || normalizeCompare(tkName) === uNorm) && tkPass === pClean) {
            const actor = buildActorFromMasterOrRows(tkUser, tkName, allData.TAI_KHOAN || [], directory);
            const master = actor?.master || resolveMasterPerson(directory, tkUser) || resolveMasterPerson(directory, tkName);
            const personId = master?.personId || resolvePersonId(directory, tkName);
            const sessionToken = signSessionToken({
              username: tkUser,
              fullName: master?.canonicalName || tkName,
              personId,
              role: actor?.role || String(r[3] || 'MEMBER'),
            });

            return NextResponse.json({
              success: true,
              user: {
                username: tkUser,
                fullName: master?.canonicalName || tkName,
                displayName: tkName,
                personId,
                linkedUsernames: master?.linkedUsernames || [tkUser],
                baptismalName: master?.baptismalName || (matchedMember ? String(matchedMember[9] || '') : ''),
                capBac: master?.capBac || (matchedMember ? String(matchedMember[10] || 'Dự trưởng') : 'Dự trưởng'),
                roleTitle: actor?.roleTitle || String(r[6] || ''),
                status: master?.status || 'Tốt',
                avatarUrl: master?.avatarUrl || '',
                phone: master?.phone || '',
                email: master?.email || '',
                feastDay: master?.feastDay || '',
                birthDate: master?.birthDate || '',
                promiseDate: master?.promiseDate || '',
                catechismClass: master?.catechismClass || '',
                activityStatus: master?.activityStatus || 'Đang phục vụ',
                isExemptSystemAccount: Boolean(master?.isExemptSystemAccount),
                role: actor?.role || String(r[3] || 'MEMBER'),
                roles: actor?.roles || [String(r[3] || 'MEMBER')],
                nganh: actor?.nganh || String(r[4] || 'Chiên').trim(),
                note: String(r[6] || '').trim(),
                sessionToken,
                isAdmin: Boolean(actor?.isAdmin),
                isClergy: Boolean(actor?.isClergy),
                isBdh: Boolean(actor?.isBdh),
                isSupervisor: Boolean(actor?.isSupervisor),
                isTreasurer: Boolean(actor?.isTreasurer),
                canManageDiscipline: RBAC.canManageDiscipline(actor),
                canEditOrUndoDiscipline: RBAC.canEditOrUndoDiscipline(actor),
                canManageKHSH: RBAC.canManageKHSH(actor),
                canApproveKHSH: RBAC.canApproveKHSH(actor),
                canManageSchedule: RBAC.canManageSchedule(actor),
                canManageProfiles: RBAC.canManageProfiles(actor),
                canManageTreasury: RBAC.canManageTreasury(actor),
                canManageAllTreasuryBranches: RBAC.canManageAllTreasuryBranches(actor),
                canManageTraining: RBAC.canManageTraining(actor),
                canPostAnnouncement: RBAC.canPostAnnouncement(actor),
                canViewUnitReports: RBAC.canViewUnitReports(actor),
                canSubmitShiftSwap: !actor?.isAccompanyingLeader && !actor?.isClergy,
              },
            });
          }
        }

        // Kiểm tra trực tiếp trên DANH_SACH (dự phòng khi chưa có dòng trong TAI_KHOAN)
        if (matchedMember) {
          const pin = String(matchedMember[8] || '0000').trim() || '0000';
          if (pin === pClean) {
            const mUsername = String(matchedMember[13] || matchedMember[3] || matchedMember[0]).trim().toLowerCase();
            const mName = String(matchedMember[0] || '').trim();
            const roleTitle = String(matchedMember[7] || 'Dự trưởng').trim();
            const capBac = String(matchedMember[10] || 'Dự trưởng').trim();
            const inferredRole = inferRoleFromTitle('', roleTitle, capBac);
            const master = resolveMasterPerson(directory, mName);
            const personId = master?.personId || resolvePersonId(directory, mName, matchedMember[18]);
            const actor = buildActorFromMasterOrRows(mUsername, mName, allData.TAI_KHOAN || [], directory);
            const sessionToken = signSessionToken({
              username: mUsername,
              fullName: master?.canonicalName || mName,
              personId,
              role: actor?.role || inferredRole,
            });

            return NextResponse.json({
              success: true,
              user: {
                username: mUsername,
                fullName: master?.canonicalName || mName,
                displayName: mName,
                personId,
                linkedUsernames: master?.linkedUsernames || [mUsername],
                baptismalName: master?.baptismalName || String(matchedMember[9] || '').trim(),
                capBac,
                roleTitle,
                status: master?.status || String(matchedMember[11] || 'Tốt').trim(),
                avatarUrl: master?.avatarUrl || String(matchedMember[14] || '').trim(),
                phone: master?.phone || String(matchedMember[15] || '').trim(),
                email: master?.email || String(matchedMember[3] || '').trim(),
                feastDay: master?.feastDay || '',
                birthDate: master?.birthDate || '',
                promiseDate: master?.promiseDate || '',
                catechismClass: master?.catechismClass || '',
                activityStatus: master?.activityStatus || 'Đang phục vụ',
                isExemptSystemAccount: Boolean(master?.isExemptSystemAccount),
                role: actor?.role || inferredRole,
                roles: actor?.roles || [inferredRole],
                nganh: master?.nganh || String(matchedMember[1] || '').trim(),
                note: roleTitle,
                sessionToken,
                isAdmin: Boolean(actor?.isAdmin),
                isClergy: Boolean(actor?.isClergy),
                isBdh: Boolean(actor?.isBdh),
                isSupervisor: Boolean(actor?.isSupervisor),
                isTreasurer: Boolean(actor?.isTreasurer),
                canManageDiscipline: RBAC.canManageDiscipline(actor),
                canEditOrUndoDiscipline: RBAC.canEditOrUndoDiscipline(actor),
                canManageKHSH: RBAC.canManageKHSH(actor),
                canApproveKHSH: RBAC.canApproveKHSH(actor),
                canManageSchedule: RBAC.canManageSchedule(actor),
                canManageProfiles: RBAC.canManageProfiles(actor),
                canManageTreasury: RBAC.canManageTreasury(actor),
                canManageAllTreasuryBranches: RBAC.canManageAllTreasuryBranches(actor),
                canManageTraining: RBAC.canManageTraining(actor),
                canPostAnnouncement: RBAC.canPostAnnouncement(actor),
                canViewUnitReports: RBAC.canViewUnitReports(actor),
                canSubmitShiftSwap: !actor?.isAccompanyingLeader && !actor?.isClergy,
              },
            });
          }
        }

        return NextResponse.json({
          success: false,
          message: 'Sai Mã tài khoản / Họ tên hoặc Mật khẩu (PIN)!',
        });
      }

      // =====================================================================
      // 2. TẢI TOÀN BỘ DỮ LIỆU XỨ ĐOÀN (apiGetAppData())
      // =====================================================================
      case 'apiGetAppData': {
        const danhSach = (allData.DANH_SACH || []).slice(1).map((r, idx) => {
          const name = String(r[0] || '').trim();
          const pid = resolvePersonId(directory, name, r[18]);
          const master = directory.byPersonId.get(pid);
          return {
            rowIndex: idx + 2,
            personId: pid,
            canonicalName: master?.canonicalName || stripRoleTagsFromName(name) || name,
            linkedUsernames: master?.linkedUsernames || [],
            name,
            nganh: String(r[1] || '').trim(),
            active: String(r[2]).toUpperCase() === 'TRUE',
            email: String(r[3] || '').trim(),
            busyFixed: String(r[4] || '').trim(),
            busyDates: String(r[5] || '').trim(),
            canWeekday: String(r[6]).toUpperCase() !== 'FALSE',
            roleTitle: String(r[7] || 'Dự trưởng').trim(),
            baptismalName: String(r[9] || '').trim(),
            capBac: String(r[10] || 'Dự trưởng').trim(),
            status: String(r[11] || 'Tốt').trim(),
            promotionNotes: String(r[12] || '').trim(),
            username: String(r[13] || '').trim().toLowerCase(),
            avatarUrl: String(r[14] || '').trim(),
            phone: String(r[15] || '').trim(),
            diligenceScore: r[16] !== undefined && r[16] !== '' ? Number(r[16]) : (master?.diligenceScore ?? 90),
            totalDuesPaid: r[17] !== undefined && r[17] !== '' ? Number(r[17]) : (master?.totalDuesPaid ?? 0),
            feastDay: String(r[19] || master?.feastDay || '').trim(),
            birthDate: String(r[20] || master?.birthDate || '').trim(),
            promiseDate: String(r[21] || master?.promiseDate || '').trim(),
            catechismClass: String(r[22] || master?.catechismClass || '').trim(),
            activityStatus: String(r[23] || master?.activityStatus || 'Đang phục vụ').trim(),
            isExemptSystemAccount: String(r[24]).toUpperCase() === 'TRUE' || Boolean(master?.isExemptSystemAccount),
            manualSplitKey: String(r[25] || '').trim(),
          };
        });

        const taiKhoan = (allData.TAI_KHOAN || []).slice(1).map((r, idx) => {
          const uname = String(r[0] || '').trim().toLowerCase();
          const dispName = String(r[2] || '').trim();
          const pid = resolvePersonId(directory, uname || dispName, r[7]);
          return {
            rowIndex: idx + 2,
            username: uname,
            fullName: dispName,
            role: String(r[3] || 'MEMBER').trim(),
            nganh: String(r[4] || 'Tất cả').trim(),
            active: String(r[5]).toUpperCase() === 'TRUE',
            note: String(r[6] || '').trim(),
            personId: pid,
            exemptSystemAccount: String(r[8]).toUpperCase() === 'TRUE',
          };
        });

        const lich = (allData.LICH || []).slice(1).map((r, idx) => ({
          rowIndex: idx + 2,
          tuan: String(r[0] || '').trim(),
          nganh: String(r[1] || '').trim(),
          ngayStr: String(r[2] || '').trim(),
          thu: String(r[3] || '').trim(),
          congViec: String(r[4] || '').trim(),
          suat: Number(r[5] || 1),
          nguoi: String(r[6] || '').trim(),
          personId: resolvePersonId(directory, r[6]),
          attendanceStatus: String(r[7] || 'Chờ trực').trim(),
        }));

        const logTruc = (allData.LOG_TRUC || [])
          .slice(1)
          .map((r) => ({
            id: String(r[0] || ''),
            maLog: String(r[0] || ''),
            committedAt: String(r[1] || ''),
            thangNam: String(r[2] || ''),
            tuan: String(r[3] || ''),
            nganh: String(r[4] || ''),
            ngayStr: String(r[5] || ''),
            ngay: String(r[5] || ''),
            thu: String(r[6] || ''),
            congViec: String(r[7] || ''),
            nguoi: String(r[8] || '').trim(),
            personId: resolvePersonId(directory, r[8]),
          }))
          .reverse();

        const thongKe = (allData.THONG_KE || []).slice(1).map((r) => ({
          name: String(r[0] || '').trim(),
          nganh: String(r[1] || '').trim(),
          logCount: Number(r[2] || 0),
          currentCount: Number(r[3] || 0),
          total: Number(r[4] || 0),
          status: String(r[5] || ''),
          diligenceScore: Number(r[6] ?? sysConfig.BASE_DILIGENCE_SCORE),
          leaderStatus: String(r[7] || 'Tốt'),
          promotionEligible: String(r[8] || ''),
          promotionNotes: String(r[9] || ''),
          totalDuesPaid: Number(r[10] || 0),
          personId: resolvePersonId(directory, r[0], r[11]),
        }));

        const phanHoi = (allData.PHAN_HOI || [])
          .slice(1)
          .map((r, idx) => ({
            rowIndex: idx + 2,
            id: String(r[0] || ''),
            time: String(r[1] || ''),
            name: String(r[2] || '').trim(),
            personId: resolvePersonId(directory, r[2]),
            nganh: String(r[3] || '').trim(),
            ngayTruc: String(r[4] || '').trim(),
            congViec: String(r[5] || '').trim(),
            noiDung: String(r[6] || '').trim(),
            trangThai: String(r[7] || 'Chờ xử lý').trim(),
          }))
          .reverse();

        const kyLuat = (allData.KY_LUAT || [])
          .slice(1)
          .map((r, idx) => ({
            rowIndex: idx + 2,
            id: String(r[0] || ''),
            createdAt: String(r[1] || ''),
            ngay: String(r[2] || '').trim(),
            name: String(r[3] || '').trim(),
            nganh: String(r[4] || '').trim(),
            loai: String(r[5] || '').trim(),
            lyDo: String(r[6] || '').trim(),
            nguoiGhi: String(r[7] || '').trim(),
            pointsDelta: parseRowPointsDelta(r, sysConfig),
            personId: resolvePersonId(directory, r[3], r[9]),
            eventKey: String(r[10] || '').trim(),
            status: String(r[11] || 'ACTIVE').trim().toUpperCase(),
            updatedBy: String(r[12] || '').trim(),
          }))
          .reverse();

        const khsh = (allData.KH_SINH_HOAT || [])
          .slice(1)
          .map((r, idx) => ({
            rowIndex: idx + 2,
            id: String(r[0] || ''),
            tuan: String(r[1] || '').trim(),
            ngayCN: String(r[2] || '').trim(),
            chiDoan: String(r[3] || '').trim(),
            nganh: String(r[4] || '').trim(),
            noiDung: String(r[5] || ''),
            keHoachChiTiet: String(r[6] || ''),
            phanCongNhanSu: String(r[7] || ''),
            vatDung: String(r[8] || ''),
            nguoiLap: String(r[9] || ''),
            updatedAt: String(r[10] || ''),
            trangThai: String(r[11] || 'Đã báo cáo'),
            deadline: String(r[12] || ''),
            reviewComment: String(r[13] || ''),
            onTimeFlag: String(r[14] || 'Đúng hạn'),
          }))
          .reverse();

        const quanLyQuy = (allData.QUAN_LY_QUY || [])
          .slice(1)
          .map((r, idx) => {
            const rawName = String(r[3] || '').trim();
            const pid = resolvePersonId(directory, rawName, r[9]);
            const master = directory.byPersonId.get(pid);
            return {
              rowIndex: idx + 2,
              transactionId: String(r[0] || '').trim(),
              timestamp: String(r[1] || '').trim(),
              billingCycle: String(r[2] || '').trim(),
              memberName: master?.canonicalName || stripRoleTagsFromName(rawName) || rawName,
              rawMemberName: rawName,
              personId: pid,
              branch: master?.nganh || String(r[4] || '').trim(),
              amountPaid: Number(r[5] || 0),
              paymentStatus: String(r[6] || 'PAID').trim().toUpperCase(),
              paymentMethod: String(r[7] || 'Cash').trim(),
              recordedBy: String(r[8] || '').trim(),
            };
          })
          .reverse();

        const leaveRequests = (allData.LEAVE_REQUESTS || [])
          .slice(1)
          .map((r, idx) => ({
            rowIndex: idx + 2,
            requestId: String(r[0] || ''),
            createdAt: String(r[1] || ''),
            personId: String(r[2] || ''),
            requesterName: String(r[3] || '').trim(),
            branch: String(r[4] || '').trim(),
            requestType: String(r[5] || '').trim(),
            targetDate: String(r[6] || '').trim(),
            sessionSlot: String(r[7] || '').trim(),
            reason: String(r[8] || '').trim(),
            substitutePersonId: String(r[9] || '').trim(),
            substituteName: String(r[10] || '').trim(),
            substituteStatus: String(r[11] || 'NONE').trim(),
            approverStatus: String(r[12] || 'PENDING').trim(),
            approverName: String(r[13] || '').trim(),
            approverNote: String(r[14] || '').trim(),
            shiftRowIndex: r[15] ? Number(r[15]) : null,
          }))
          .reverse();

        const trainingRecords = (allData.TRAINING_RECORDS || [])
          .slice(1)
          .map((r, idx) => ({
            rowIndex: idx + 2,
            recordId: String(r[0] || ''),
            personId: String(r[1] || ''),
            memberName: String(r[2] || '').trim(),
            branch: String(r[3] || '').trim(),
            recordType: String(r[4] || '').trim(),
            courseName: String(r[5] || '').trim(),
            courseDate: String(r[6] || '').trim(),
            location: String(r[7] || '').trim(),
            resultStatus: String(r[8] || '').trim(),
            certificateCode: String(r[9] || '').trim(),
            notes: String(r[10] || '').trim(),
            recordedBy: String(r[11] || '').trim(),
            createdAt: String(r[12] || '').trim(),
          }))
          .reverse();

        const announcements = (allData.ANNOUNCEMENTS || [])
          .slice(1)
          .map((r, idx) => ({
            rowIndex: idx + 2,
            annId: String(r[0] || ''),
            createdAt: String(r[1] || ''),
            title: String(r[2] || ''),
            content: String(r[3] || ''),
            category: String(r[4] || 'Thông báo chung'),
            targetBranch: String(r[5] || 'Tất cả'),
            authorName: String(r[6] || ''),
            pinned: String(r[7]).toUpperCase() === 'TRUE',
            readByPersonIds: String(r[8] || '')
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean),
          }))
          .reverse();

        const callerActor = getActor([]);
        const auditLogs =
          callerActor && (callerActor.isAdmin || callerActor.isBdh)
            ? (allData.AUDIT_LOGS || [])
                .slice(1)
                .map((r) => ({
                  logId: String(r[0] || ''),
                  timestamp: String(r[1] || ''),
                  actorUsername: String(r[2] || ''),
                  actorName: String(r[3] || ''),
                  actorRole: String(r[4] || ''),
                  actionType: String(r[5] || ''),
                  targetSheet: String(r[6] || ''),
                  targetRef: String(r[7] || ''),
                  summary: String(r[8] || ''),
                }))
                .reverse()
                .slice(0, 120)
            : [];

        const termArchives = (allData.TERM_ARCHIVES || [])
          .slice(1)
          .map((r) => ({
            archiveId: String(r[0] || ''),
            termName: String(r[1] || ''),
            archivedAt: String(r[2] || ''),
            archivedBy: String(r[3] || ''),
            personId: String(r[4] || ''),
            memberName: String(r[5] || ''),
            branch: String(r[6] || ''),
            capBac: String(r[7] || ''),
            finalScore: Number(r[8] || 0),
            totalShifts: Number(r[9] || 0),
            totalDuesPaid: Number(r[10] || 0),
            evaluationRank: String(r[11] || ''),
            notes: String(r[12] || ''),
          }))
          .reverse();

        const startNganhDefault = String(allData.CAU_HINH?.[1]?.[6] || 'Chiên').trim() || 'Chiên';
        const upcomingFeasts = computeUpcomingFeastsAndBirthdays(directory.masters);

        return NextResponse.json({
          dbVersion: '3.0.0',
          systemConfig: sysConfig,
          duesWeeklyRate: sysConfig.DUES_WEEKLY_RATE || 5000,
          danhSach,
          masterPersons: directory.masters,
          taiKhoan,
          lich,
          logTruc,
          khsh,
          thongKe,
          phanHoi,
          kyLuat,
          quanLyQuy,
          leaveRequests,
          trainingRecords,
          announcements,
          auditLogs,
          termArchives,
          upcomingFeasts,
          startNganhDefault,
        });
      }

      // =====================================================================
      // 3. THÔNG BÁO IN-APP (BELL) ĐỒNG BỘ THEO MASTER PERSON ID
      // =====================================================================
      case 'apiGetThongBao': {
        const [identifier] = args;
        const master = resolveMasterPerson(directory, identifier);
        const targetPid = master?.personId || resolvePersonId(directory, identifier);
        const targetNorms = new Set<string>([
          normalizeCompare(identifier),
          ...(master ? [normalizeCompare(master.canonicalName), ...master.linkedDisplayNames.map(normalizeCompare), ...master.linkedUsernames.map(normalizeCompare)] : []),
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
            !identifier ||
            isBroadcast ||
            (targetPid && rowPid === targetPid) ||
            targetNorms.has(recNorm);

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
        return NextResponse.json({ success: true, notifications: notifications.slice(0, 60), unreadCount });
      }

      case 'apiMarkThongBaoRead': {
        const [notificationId, identifier] = args;
        const master = resolveMasterPerson(directory, identifier);
        const targetPid = master?.personId || resolvePersonId(directory, identifier);
        const targetNorms = new Set<string>([
          normalizeCompare(identifier),
          ...(master ? [normalizeCompare(master.canonicalName), ...master.linkedDisplayNames.map(normalizeCompare), ...master.linkedUsernames.map(normalizeCompare)] : []),
        ]);

        const rows = (allData.THONG_BAO || []).slice(1);
        const updates: { range: string; values: CellValue[][] }[] = [];

        for (let i = 0; i < rows.length; i++) {
          const r = rows[i];
          const recNorm = normalizeCompare(r[2]);
          const rowPid = String(r[6] || '').trim() || resolvePersonId(directory, r[2]);
          const isMatch =
            notificationId === 'ALL'
              ? ((targetPid && rowPid === targetPid) || targetNorms.has(recNorm)) && normalizeCompare(r[5]) !== 'read'
              : String(r[0] || '').trim() === String(notificationId || '').trim();

          if (isMatch) {
            updates.push({ range: `THONG_BAO!F${i + 2}`, values: [['Read']] });
            if (notificationId !== 'ALL') break;
          }
        }

        if (updates.length > 0) {
          await batchUpdateValues(updates);
        }
        return NextResponse.json({
          success: true,
          updatedCount: updates.length,
          message: `Đã đánh dấu đã đọc ${updates.length} thông báo!`,
        });
      }

      // =====================================================================
      // 4. MASTER PERSON ID: LIÊN KẾT / TÁCH TÀI KHOẢN & GỘP QUỸ TRÙNG LẶP
      // =====================================================================
      case 'apiLinkOrSplitAccounts': {
        const [payload] = args;
        const actor = getActor([payload?.actorUsername, payload?.actorName]);
        if (!RBAC.canSuperAdmin(actor)) {
          return NextResponse.json({ success: false, message: 'Chỉ System Admin mới được liên kết hoặc tách tài khoản!' }, { status: 403 });
        }

        const mode = String(payload?.mode || '').toUpperCase();
        const updates: { range: string; values: CellValue[][] }[] = [];

        if (mode === 'LINK') {
          const targetPersonId = String(payload?.targetPersonId || '').trim();
          const dsRowIndices: number[] = Array.isArray(payload?.dsRowIndices) ? payload.dsRowIndices.map(Number) : [];
          const tkRowIndices: number[] = Array.isArray(payload?.tkRowIndices) ? payload.tkRowIndices.map(Number) : [];
          if (!targetPersonId || (dsRowIndices.length === 0 && tkRowIndices.length === 0)) {
            return NextResponse.json({ success: false, message: 'Vui lòng chọn Person_ID đích và các tài khoản cần gộp!' });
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
          return NextResponse.json({ success: false, message: 'Chế độ thao tác không hợp lệ.' });
        }

        if (updates.length > 0) {
          await batchUpdateValues(updates);
          const refreshed = await getAllSheetsData();
          const refreshedDir = buildPersonDirectory(refreshed.DANH_SACH || [], refreshed.TAI_KHOAN || []);
          await recomputeStatsAndSyncSheets(refreshed, refreshedDir, sysConfig);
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

        return NextResponse.json({
          success: true,
          message: `Đã ${mode === 'LINK' ? 'liên kết tài khoản về chung 1 Master Person ID' : 'tách tài khoản thành hồ sơ độc lập'} và đồng bộ điểm & Quỹ 5k!`,
        });
      }

      case 'apiPreviewMergeDuplicateDues': {
        const actor = getActor([]);
        if (!RBAC.canSuperAdmin(actor)) {
          return NextResponse.json({ success: false, message: 'Chỉ System Admin mới có quyền rà soát hợp nhất Quỹ 5k!' }, { status: 403 });
        }
        const preview = await previewOrExecuteMergeDuplicateDues(allData, directory, false, actor);
        return NextResponse.json({ success: true, preview });
      }

      case 'apiExecuteMergeDuplicateDues': {
        const actor = getActor([]);
        if (!RBAC.canSuperAdmin(actor)) {
          return NextResponse.json({ success: false, message: 'Chỉ System Admin mới có quyền thực thi hợp nhất Quỹ 5k!' }, { status: 403 });
        }
        const result = await previewOrExecuteMergeDuplicateDues(allData, directory, true, actor);
        const refreshed = await getAllSheetsData();
        const refreshedDir = buildPersonDirectory(refreshed.DANH_SACH || [], refreshed.TAI_KHOAN || []);
        await recomputeStatsAndSyncSheets(refreshed, refreshedDir, sysConfig);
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
        return NextResponse.json({
          success: true,
          result,
          message: `Đã hợp nhất ${result.rowsToDeleteCount} dòng trùng lặp (${result.totalGroupsAffected} nhóm) và chuẩn hóa ${result.rowsToNormalizeCount} bản ghi Quỹ 5k theo Master Person ID!`,
        });
      }

      // =====================================================================
      // 5. KỶ LUẬT, CHUYÊN CẦN (KỂ CẢ ADMIN, TÙY CHỈNH ĐIỂM, BATCH, EDIT/UNDO)
      // =====================================================================
      case 'apiThemKyLuat': {
        const [, callerArgName, payload] = args;
        const actor = getActor([callerArgName]);
        if (!RBAC.canManageDiscipline(actor)) {
          return NextResponse.json({ success: false, message: 'Bạn không có quyền ghi nhận Điểm Chuyên Cần & Kỷ luật!' }, { status: 403 });
        }

        const targetNameInput = String(payload?.name || '').trim();
        const master = resolveMasterPerson(directory, targetNameInput, payload?.personId);
        const canonicalName = master?.canonicalName || stripRoleTagsFromName(targetNameInput) || targetNameInput;
        const targetPid = master?.personId || resolvePersonId(directory, targetNameInput, payload?.personId);
        const targetNganh = String(payload?.nganh || master?.nganh || 'Chiên').trim();
        const ngayGhi = String(payload?.ngay || todayVN()).trim();
        const loai = String(payload?.loai || 'Đi trễ / Trễ ca trực').trim();

        if (master?.isExemptSystemAccount) {
          return NextResponse.json({
            success: false,
            message: `[${canonicalName}] được đánh dấu tài khoản kỹ thuật / Tuyên Úy miễn tính Điểm Chuyên Cần.`,
          });
        }

        // Chống trừ điểm kép cùng sự kiện trong cùng ngày cho 1 Person_ID (khi dùng 2 tài khoản)
        const eventKey = String(payload?.eventKey || `${targetPid}__${ngayGhi}__${normalizeCompare(loai)}`).trim();
        const alreadyLogged = (allData.KY_LUAT || []).slice(1).some((r) => {
          if (String(r[11] || 'ACTIVE').toUpperCase() === 'REVERTED') return false;
          const rPid = resolvePersonId(directory, r[3], r[9]);
          const rKey = String(r[10] || '').trim();
          return rKey === eventKey || (rPid === targetPid && String(r[2] || '').trim() === ngayGhi && normalizeCompare(r[5]) === normalizeCompare(loai));
        });
        if (alreadyLogged && !payload?.allowDuplicate) {
          return NextResponse.json({
            success: false,
            message: `Trưởng [${canonicalName}] đã có ghi nhận [${loai}] trong ngày ${ngayGhi} (chống trừ kép đa tài khoản).`,
          });
        }

        const pointsDelta =
          payload?.pointsDelta !== undefined && payload?.pointsDelta !== null && String(payload.pointsDelta).trim() !== ''
            ? Number(payload.pointsDelta)
            : getDefaultPointsForDisciplineType(loai, sysConfig);

        const id = `KL-${Date.now()}`;
        await appendSheetRow('KY_LUAT', [
          id,
          nowVNString(),
          ngayGhi,
          canonicalName,
          targetNganh,
          loai,
          payload?.lyDo || '',
          actor!.fullName,
          pointsDelta,
          targetPid,
          eventKey,
          'ACTIVE',
          actor!.fullName,
        ]);

        const ptsLabel = pointsDelta > 0 ? `+${pointsDelta}đ` : `${pointsDelta}đ`;
        const notifTitle = `[Xứ Đoàn GX Bến Siêu] Ghi nhận Chuyên Cần (${ptsLabel})`;
        const notifContent = `Chào Trưởng ${canonicalName}, Ban Chuyên Cần đã ghi nhận mục "${loai}" (${ptsLabel}) ngày ${ngayGhi}${payload?.lyDo ? ` — Lý do: ${payload.lyDo}` : ''}. Nguyện xin Chúa chúc lành cho tinh thần Phụng Sự của Trưởng!`;

        await appendSheetRow('THONG_BAO', buildNotificationRow(canonicalName, targetPid, notifTitle, notifContent));

        if (master?.email) {
          await sendTnttEmail({
            to: master.email,
            subject: notifTitle,
            heading: 'Thông Báo Điểm Chuyên Cần & Tinh Thần Phụng Sự',
            bodyLines: [
              `Thân gửi Trưởng <b>${canonicalName}</b> (Chi đoàn ${targetNganh}),`,
              `Hệ thống đã ghi nhận mục: <b>${loai}</b> (<b>${ptsLabel}</b>) vào ngày <b>${ngayGhi}</b>.`,
              payload?.lyDo ? `Ghi chú chi tiết: <i>${payload.lyDo}</i>` : '',
              `Người ghi nhận: ${actor!.fullName}.`,
            ].filter(Boolean),
            flags: sysConfig,
            categoryKey: 'EMAIL_ON_DISCIPLINE',
          });
        }

        await appendSheetRow(
          'AUDIT_LOGS',
          buildAuditLogRow(
            actor!,
            'ADD_DISCIPLINE',
            'KY_LUAT',
            id,
            `Ghi nhận [${loai}] (${ptsLabel}) cho ${canonicalName} (${targetPid})`,
            { personId: targetPid, pointsDelta, ngayGhi, lyDo: payload?.lyDo || '' }
          )
        );

        const refreshed = await getAllSheetsData();
        const refreshedDir = buildPersonDirectory(refreshed.DANH_SACH || [], refreshed.TAI_KHOAN || []);
        await recomputeStatsAndSyncSheets(refreshed, refreshedDir, sysConfig);

        return NextResponse.json({
          success: true,
          message: `Đã ghi nhận [${loai}] (${ptsLabel}) cho ${canonicalName} và cập nhật Điểm Chuyên Cần đồng bộ!`,
        });
      }

      case 'apiThemKyLuatHangLoat': {
        const [payload] = args;
        const actor = getActor([payload?.callerName]);
        if (!RBAC.canManageDiscipline(actor)) {
          return NextResponse.json({ success: false, message: 'Bạn không có quyền ghi nhận chuyên cần hàng loạt!' }, { status: 403 });
        }

        const targets: { personId?: string; name: string; nganh?: string }[] = Array.isArray(payload?.targets) ? payload.targets : [];
        if (targets.length === 0) {
          return NextResponse.json({ success: false, message: 'Vui lòng chọn ít nhất 1 Trưởng!' });
        }

        const ngayGhi = String(payload?.ngay || todayVN()).trim();
        const loai = String(payload?.loai || 'Đi trễ / Trễ ca trực').trim();
        const lyDo = String(payload?.lyDo || '').trim();
        const pointsDelta =
          payload?.pointsDelta !== undefined && String(payload.pointsDelta).trim() !== ''
            ? Number(payload.pointsDelta)
            : getDefaultPointsForDisciplineType(loai, sysConfig);
        const ptsLabel = pointsDelta > 0 ? `+${pointsDelta}đ` : `${pointsDelta}đ`;

        const klRowsToAppend: CellValue[][] = [];
        const notifRowsToAppend: CellValue[][] = [];
        const baseTs = Date.now();
        const emailTargets: string[] = [];

        targets.forEach((t, idx) => {
          const master = resolveMasterPerson(directory, t.name, t.personId);
          if (master?.isExemptSystemAccount) return;
          const canonicalName = master?.canonicalName || stripRoleTagsFromName(t.name) || t.name;
          const pid = master?.personId || resolvePersonId(directory, t.name, t.personId);
          const nganh = t.nganh || master?.nganh || 'Chiên';
          const id = `KL-${baseTs}-${idx + 1}`;
          const eventKey = `${pid}__${ngayGhi}__${normalizeCompare(loai)}`;

          klRowsToAppend.push([
            id,
            nowVNString(),
            ngayGhi,
            canonicalName,
            nganh,
            loai,
            lyDo,
            actor!.fullName,
            pointsDelta,
            pid,
            eventKey,
            'ACTIVE',
            actor!.fullName,
          ]);
          notifRowsToAppend.push(
            buildNotificationRow(
              canonicalName,
              pid,
              `[Xứ Đoàn GX Bến Siêu] Ghi nhận Chuyên Cần (${ptsLabel})`,
              `Ghi nhận "${loai}" (${ptsLabel}) ngày ${ngayGhi}${lyDo ? ` — ${lyDo}` : ''}.`,
              String(idx + 1)
            )
          );
          if (master?.email) emailTargets.push(master.email);
        });

        if (klRowsToAppend.length > 0) {
          await appendSheetRows('KY_LUAT', klRowsToAppend);
          await appendSheetRows('THONG_BAO', notifRowsToAppend);
          if (emailTargets.length > 0) {
            await sendTnttEmail({
              to: emailTargets,
              subject: `[Xứ Đoàn GX Bến Siêu] Cập nhật Chuyên Cần ngày ${ngayGhi}`,
              heading: 'Thông Báo Điểm Danh & Chuyên Cần Ban Huynh Trưởng',
              bodyLines: [
                `Hệ thống vừa ghi nhận mục <b>${loai}</b> (<b>${ptsLabel}</b>) cho ngày <b>${ngayGhi}</b>.`,
                lyDo ? `Ghi chú: <i>${lyDo}</i>` : '',
                `Vui lòng mở ứng dụng BMBS để kiểm tra Điểm Chuyên Cần cá nhân.`,
              ].filter(Boolean),
              flags: sysConfig,
              categoryKey: 'EMAIL_ON_DISCIPLINE',
            });
          }
          await appendSheetRow(
            'AUDIT_LOGS',
            buildAuditLogRow(
              actor!,
              'BATCH_DISCIPLINE',
              'KY_LUAT',
              `${klRowsToAppend.length} Trưởng`,
              `Ghi nhận hàng loạt [${loai}] (${ptsLabel}) cho ${klRowsToAppend.length} Trưởng ngày ${ngayGhi}`,
              { ngayGhi, loai, pointsDelta, count: klRowsToAppend.length }
            )
          );
          const refreshed = await getAllSheetsData();
          const refreshedDir = buildPersonDirectory(refreshed.DANH_SACH || [], refreshed.TAI_KHOAN || []);
          await recomputeStatsAndSyncSheets(refreshed, refreshedDir, sysConfig);
        }

        return NextResponse.json({
          success: true,
          message: `Đã ghi nhận hàng loạt [${loai}] (${ptsLabel}) cho ${klRowsToAppend.length} Trưởng!`,
        });
      }

      case 'apiSuaHoacThuHoiKyLuat': {
        const [payload] = args;
        const actor = getActor([payload?.callerName]);
        if (!RBAC.canEditOrUndoDiscipline(actor)) {
          return NextResponse.json({ success: false, message: 'Chỉ System Admin mới có quyền sửa hoặc thu hồi điểm chuyên cần!' }, { status: 403 });
        }

        const rowIndex = Number(payload?.rowIndex);
        const rows = allData.KY_LUAT || [];
        if (!rowIndex || rowIndex < 2 || rowIndex > rows.length) {
          return NextResponse.json({ success: false, message: 'Không tìm thấy bản ghi chuyên cần.' });
        }

        const currentRow = rows[rowIndex - 1];
        const mode = String(payload?.mode || 'EDIT').toUpperCase();
        const pid = resolvePersonId(directory, currentRow[3], currentRow[9]);

        if (mode === 'UNDO') {
          await updateSheetRange(`KY_LUAT!L${rowIndex}:M${rowIndex}`, [['REVERTED', actor!.fullName]]);
          await appendSheetRow(
            'THONG_BAO',
            buildNotificationRow(
              String(currentRow[3] || ''),
              pid,
              '[Xứ Đoàn GX Bến Siêu] Hoàn trả Điểm Chuyên Cần',
              `Bản ghi "${currentRow[5]}" ngày ${currentRow[2]} đã được System Admin thu hồi và hoàn trả điểm chuyên cần.`
            )
          );
          await appendSheetRow(
            'AUDIT_LOGS',
            buildAuditLogRow(
              actor!,
              'UNDO_DISCIPLINE',
              'KY_LUAT',
              `Row ${rowIndex}`,
              `Thu hồi bản ghi [${currentRow[5]}] của ${currentRow[3]} và hoàn trả điểm`,
              { before: currentRow }
            )
          );
        } else {
          const newLoai = String(payload?.loai || currentRow[5] || '').trim();
          const newLyDo = String(payload?.lyDo !== undefined ? payload.lyDo : currentRow[6] || '').trim();
          const newPts =
            payload?.pointsDelta !== undefined && String(payload.pointsDelta).trim() !== ''
              ? Number(payload.pointsDelta)
              : parseRowPointsDelta(currentRow, sysConfig);
          await updateSheetRange(`KY_LUAT!F${rowIndex}:M${rowIndex}`, [[
            newLoai,
            newLyDo,
            currentRow[7] || actor!.fullName,
            newPts,
            pid,
            currentRow[10] || '',
            'ACTIVE',
            actor!.fullName,
          ]]);
          await appendSheetRow(
            'AUDIT_LOGS',
            buildAuditLogRow(
              actor!,
              'EDIT_DISCIPLINE',
              'KY_LUAT',
              `Row ${rowIndex}`,
              `Chỉnh sửa bản ghi của ${currentRow[3]} thành [${newLoai}] (${newPts}đ)`,
              { before: currentRow, newLoai, newPts, newLyDo }
            )
          );
        }

        const refreshed = await getAllSheetsData();
        const refreshedDir = buildPersonDirectory(refreshed.DANH_SACH || [], refreshed.TAI_KHOAN || []);
        await recomputeStatsAndSyncSheets(refreshed, refreshedDir, sysConfig);

        return NextResponse.json({
          success: true,
          message:
            mode === 'UNDO'
              ? 'Đã thu hồi bản ghi và hoàn trả Điểm Chuyên Cần thành công!'
              : 'Đã chỉnh sửa bản ghi và tính lại Điểm Chuyên Cần!',
        });
      }

      case 'apiXoaKyLuat': {
        const [, callerArgName, rowIndex] = args;
        const actor = getActor([callerArgName]);
        if (!RBAC.canManageDiscipline(actor)) {
          return NextResponse.json({ success: false, message: 'Bạn không có quyền xóa bản ghi chuyên cần!' }, { status: 403 });
        }
        const rIdx = Number(rowIndex);
        const existingRow = (allData.KY_LUAT || [])[rIdx - 1];
        await deleteSheetRow('KY_LUAT', rIdx);
        await appendSheetRow(
          'AUDIT_LOGS',
          buildAuditLogRow(
            actor!,
            'DELETE_DISCIPLINE',
            'KY_LUAT',
            `Row ${rIdx}`,
            `Xóa bản ghi chuyên cần [${existingRow?.[5] || ''}] của ${existingRow?.[3] || ''}`,
            { deletedRow: existingRow }
          )
        );
        const refreshed = await getAllSheetsData();
        const refreshedDir = buildPersonDirectory(refreshed.DANH_SACH || [], refreshed.TAI_KHOAN || []);
        await recomputeStatsAndSyncSheets(refreshed, refreshedDir, sysConfig);
        return NextResponse.json({ success: true, message: 'Đã xóa bản ghi chuyên cần và cập nhật lại điểm!' });
      }

      // =====================================================================
      // 6. QUẢN LÝ QUỸ 5K ĐỒNG BỘ THEO MASTER PERSON ID (CHỐNG TRÙNG LẶP)
      // =====================================================================
      case 'apiGhiNhanThuQuy': {
        const [, , callerArgName, , payload] = args;
        const actor = getActor([callerArgName]);
        if (!RBAC.canManageTreasury(actor)) {
          return NextResponse.json({ success: false, message: 'Bạn không có quyền ghi nhận Quỹ 5k!' }, { status: 403 });
        }

        const master = resolveMasterPerson(directory, payload?.memberName, payload?.personId);
        const canonicalName = master?.canonicalName || stripRoleTagsFromName(payload?.memberName) || payload?.memberName;
        const targetPid = master?.personId || resolvePersonId(directory, payload?.memberName, payload?.personId);
        const targetBranch = String(payload?.branch || master?.nganh || actor!.nganh).trim();

        if (!RBAC.canManageAllTreasuryBranches(actor) && targetBranch !== actor!.nganh) {
          return NextResponse.json({ success: false, message: `Bạn chỉ được quản lý Quỹ 5k của Ngành ${actor!.nganh}!` }, { status: 403 });
        }

        const rows = (allData.QUAN_LY_QUY || []).slice(1);
        const pStatus = String(payload?.paymentStatus || 'PAID').toUpperCase();
        const amt = pStatus === 'PAID' ? Number(payload?.amountPaid ?? sysConfig.DUES_WEEKLY_RATE) : 0;

        let matchedRowIndex = -1;
        for (let i = 0; i < rows.length; i++) {
          const rowPid = resolvePersonId(directory, rows[i][3], rows[i][9]);
          if (normalizeCompare(rows[i][2]) === normalizeCompare(payload?.billingCycle) && rowPid === targetPid) {
            matchedRowIndex = i + 2;
            break;
          }
        }

        if (matchedRowIndex >= 2) {
          await updateSheetRange(`QUAN_LY_QUY!B${matchedRowIndex}:J${matchedRowIndex}`, [[
            nowVNString(),
            payload.billingCycle,
            canonicalName,
            targetBranch,
            amt,
            pStatus,
            payload.paymentMethod || 'Cash',
            actor!.fullName,
            targetPid,
          ]]);
        } else {
          await appendSheetRow('QUAN_LY_QUY', [
            `Q-${Date.now()}`,
            nowVNString(),
            payload.billingCycle,
            canonicalName,
            targetBranch,
            amt,
            pStatus,
            payload.paymentMethod || 'Cash',
            actor!.fullName,
            targetPid,
          ]);
        }

        await appendSheetRow(
          'AUDIT_LOGS',
          buildAuditLogRow(
            actor!,
            'RECORD_DUES',
            'QUAN_LY_QUY',
            `${targetPid} | ${payload.billingCycle}`,
            `Cập nhật Quỹ 5k [${payload.billingCycle}] cho ${canonicalName}: ${pStatus} (${amt}đ)`,
            { personId: targetPid, amt, pStatus }
          )
        );

        const refreshed = await getAllSheetsData();
        const refreshedDir = buildPersonDirectory(refreshed.DANH_SACH || [], refreshed.TAI_KHOAN || []);
        await recomputeStatsAndSyncSheets(refreshed, refreshedDir, sysConfig);

        return NextResponse.json({
          success: true,
          message: `Đã ghi nhận Quỹ 5k [${payload.billingCycle}] cho ${canonicalName} (${pStatus})!`,
        });
      }

      case 'apiChotThuQuyHangLoat': {
        const [, , callerArgName, , payload] = args;
        const actor = getActor([callerArgName]);
        if (!RBAC.canManageTreasury(actor)) {
          return NextResponse.json({ success: false, message: 'Bạn không có quyền chốt sổ Quỹ 5k hàng loạt!' }, { status: 403 });
        }

        const billingCycle = String(payload?.billingCycle || '').trim();
        const targetBranch = String(payload?.branch || actor!.nganh).trim();
        if (!RBAC.canManageAllTreasuryBranches(actor) && targetBranch !== 'ALL' && targetBranch !== actor!.nganh) {
          return NextResponse.json({ success: false, message: `Bạn chỉ được chốt Quỹ 5k cho Ngành ${actor!.nganh}!` }, { status: 403 });
        }

        const rawItems: any[] = Array.isArray(payload?.items) ? payload.items : [];
        // Khử trùng lặp ngay trong payload theo Person_ID
        const dedupedItemsMap = new Map<string, any>();
        rawItems.forEach((item) => {
          const master = resolveMasterPerson(directory, item.memberName, item.personId);
          if (master?.isExemptSystemAccount) return;
          const pid = master?.personId || resolvePersonId(directory, item.memberName, item.personId);
          if (!dedupedItemsMap.has(pid)) {
            dedupedItemsMap.set(pid, {
              ...item,
              personId: pid,
              memberName: master?.canonicalName || stripRoleTagsFromName(item.memberName) || item.memberName,
              branch: master?.nganh || item.branch || targetBranch,
            });
          }
        });

        const existingMap = new Map<string, number>();
        (allData.QUAN_LY_QUY || []).slice(1).forEach((r, idx) => {
          const rowPid = resolvePersonId(directory, r[3], r[9]);
          const key = `${normalizeCompare(r[2])}__${rowPid}`;
          if (!existingMap.has(key)) existingMap.set(key, idx + 2);
        });

        const updates: { range: string; values: CellValue[][] }[] = [];
        const newRows: CellValue[][] = [];
        const nowStr = nowVNString();
        const tsPrefix = `Q-${Date.now()}`;
        let idxCounter = 0;

        dedupedItemsMap.forEach((item) => {
          idxCounter++;
          const pStatus = String(item.paymentStatus || 'PAID').toUpperCase();
          const amt = pStatus === 'PAID' ? Number(item.amountPaid ?? sysConfig.DUES_WEEKLY_RATE) : 0;
          const key = `${normalizeCompare(billingCycle)}__${item.personId}`;
          const existingRow = existingMap.get(key);

          if (existingRow) {
            updates.push({
              range: `QUAN_LY_QUY!B${existingRow}:J${existingRow}`,
              values: [[
                nowStr,
                billingCycle,
                item.memberName,
                item.branch,
                amt,
                pStatus,
                item.paymentMethod || 'Cash',
                actor!.fullName,
                item.personId,
              ]],
            });
          } else {
            newRows.push([
              `${tsPrefix}-${String(idxCounter).padStart(2, '0')}`,
              nowStr,
              billingCycle,
              item.memberName,
              item.branch,
              amt,
              pStatus,
              item.paymentMethod || 'Cash',
              actor!.fullName,
              item.personId,
            ]);
          }
        });

        if (updates.length > 0) await batchUpdateValues(updates);
        if (newRows.length > 0) await appendSheetRows('QUAN_LY_QUY', newRows);

        await appendSheetRow(
          'AUDIT_LOGS',
          buildAuditLogRow(
            actor!,
            'BATCH_DUES',
            'QUAN_LY_QUY',
            `${billingCycle} | ${targetBranch}`,
            `Chốt sổ Quỹ 5k [${billingCycle}]: Cập nhật ${updates.length}, Thêm mới ${newRows.length}`,
            { billingCycle, targetBranch }
          )
        );

        const refreshed = await getAllSheetsData();
        const refreshedDir = buildPersonDirectory(refreshed.DANH_SACH || [], refreshed.TAI_KHOAN || []);
        await recomputeStatsAndSyncSheets(refreshed, refreshedDir, sysConfig);

        return NextResponse.json({
          success: true,
          message: `Đã chốt sổ Quỹ 5k [${billingCycle}] (Cập nhật: ${updates.length}, Tạo mới: ${newRows.length}, đã khử trùng lặp theo Person_ID)!`,
        });
      }

      case 'apiXoaGiaoDichQuy': {
        const [, , callerArgName, , rowIndex] = args;
        const actor = getActor([callerArgName]);
        if (!RBAC.canManageTreasury(actor)) {
          return NextResponse.json({ success: false, message: 'Bạn không có quyền xóa giao dịch Quỹ 5k!' }, { status: 403 });
        }
        const rIdx = Number(rowIndex);
        const row = (allData.QUAN_LY_QUY || [])[rIdx - 1];
        if (!row) return NextResponse.json({ success: false, message: 'Không tìm thấy giao dịch cần xóa.' });
        if (!RBAC.canManageAllTreasuryBranches(actor) && String(row[4] || '').trim() !== actor!.nganh) {
          return NextResponse.json({ success: false, message: `Bạn chỉ được xóa giao dịch thuộc Ngành ${actor!.nganh}!` }, { status: 403 });
        }
        await deleteSheetRow('QUAN_LY_QUY', rIdx);
        await appendSheetRow(
          'AUDIT_LOGS',
          buildAuditLogRow(actor!, 'DELETE_DUES', 'QUAN_LY_QUY', `Row ${rIdx}`, `Xóa giao dịch quỹ [${row[0]}] của ${row[3]}`)
        );
        const refreshed = await getAllSheetsData();
        const refreshedDir = buildPersonDirectory(refreshed.DANH_SACH || [], refreshed.TAI_KHOAN || []);
        await recomputeStatsAndSyncSheets(refreshed, refreshedDir, sysConfig);
        return NextResponse.json({ success: true, message: 'Đã xóa giao dịch quỹ và cập nhật lại số dư!' });
      }

      case 'apiGuiNhacQuy5k': {
        const [payload] = args;
        const actor = getActor([payload?.callerName]);
        if (!RBAC.canManageTreasury(actor)) {
          return NextResponse.json({ success: false, message: 'Bạn không có quyền gửi nhắc Quỹ 5k!' }, { status: 403 });
        }
        const billingCycle = String(payload?.billingCycle || '').trim();
        const targetBranch = String(payload?.branch || 'Tất cả').trim();

        const paidSet = new Set<string>();
        (allData.QUAN_LY_QUY || []).slice(1).forEach((r) => {
          if (normalizeCompare(r[2]) === normalizeCompare(billingCycle) && String(r[6] || '').toUpperCase() === 'PAID') {
            paidSet.add(resolvePersonId(directory, r[3], r[9]));
          }
        });

        const unpaidMasters = directory.masters.filter((m) => {
          if (m.isExemptSystemAccount || m.capBac === 'Huynh trưởng Đồng hành') return false;
          if (m.activityStatus !== 'Đang phục vụ') return false;
          if (targetBranch !== 'Tất cả' && m.nganh !== targetBranch) return false;
          return !paidSet.has(m.personId);
        });

        const notifRows = unpaidMasters.map((m, idx) =>
          buildNotificationRow(
            m.canonicalName,
            m.personId,
            `[Quỹ 5k Xứ Đoàn] Nhắc nhẹ kỳ ${billingCycle}`,
            `Thân gửi Trưởng ${m.canonicalName}, Ban Thủ Quỹ thân mời Trưởng hoàn tất Quỹ 5k (${sysConfig.DUES_WEEKLY_RATE.toLocaleString('vi-VN')}đ) kỳ ${billingCycle} để cùng xây dựng sinh hoạt chung cho các em Thiếu nhi. Xin cám ơn tấm lòng Phụng sự của Trưởng!`,
            String(idx + 1)
          )
        );

        if (notifRows.length > 0) {
          await appendSheetRows('THONG_BAO', notifRows);
          const emails = unpaidMasters.map((m) => m.email).filter(Boolean);
          if (emails.length > 0) {
            await sendTnttEmail({
              to: emails,
              subject: `[Xứ Đoàn GX Bến Siêu] Hiệp thông hoàn tất Quỹ 5k kỳ ${billingCycle}`,
              heading: 'Lời Nhắc Nhẹ Quỹ Sinh Hoạt Ban Huynh Trưởng',
              bodyLines: [
                `Quý Trưởng thân mến,`,
                `Để chuẩn bị tốt cho các sinh hoạt Giáo lý và Phong trào của Xứ Đoàn, Ban Thủ Quỹ thân mời các Trưởng chưa hoàn tất <b>Quỹ 5k (${sysConfig.DUES_WEEKLY_RATE.toLocaleString('vi-VN')}đ)</b> cho kỳ <b>${billingCycle}</b> vui lòng đóng trực tiếp hoặc chuyển khoản cho Thủ Quỹ Ngành nhé.`,
                `Xin Chúa chúc lành cho những hy sinh thầm lặng của quý Trưởng!`,
              ],
              flags: sysConfig,
              categoryKey: 'EMAIL_ON_DUES',
            });
          }
        }

        return NextResponse.json({
          success: true,
          message: `Đã gửi lời nhắc bác ái tới ${unpaidMasters.length} Trưởng chưa hoàn tất Quỹ 5k kỳ [${billingCycle}]!`,
        });
      }

      // =====================================================================
      // 7. ĐƠN XIN PHÉP & ĐỔI CA TRỰC / DẠY THAY (LEAVE_REQUESTS)
      // =====================================================================
      case 'apiGuiDonXinPhep': {
        const [payload] = args;
        const actor = getActor([payload?.requesterName]);
        const master = actor?.master || resolveMasterPerson(directory, payload?.requesterName, payload?.personId);
        const canonicalName = master?.canonicalName || String(payload?.requesterName || '').trim();
        const pid = master?.personId || resolvePersonId(directory, canonicalName);
        const branch = String(payload?.branch || master?.nganh || 'Chiên').trim();
        const reqType = String(payload?.requestType || 'Xin phép vắng').trim();
        const targetDate = String(payload?.targetDate || '').trim();
        const sessionSlot = String(payload?.sessionSlot || '').trim();
        const reason = String(payload?.reason || '').trim();
        const shiftRowIndex = payload?.shiftRowIndex ? String(payload.shiftRowIndex) : '';

        if (!canonicalName || !targetDate || !reason) {
          return NextResponse.json({ success: false, message: 'Vui lòng nhập đầy đủ Ngày, Loại đơn và Lý do!' });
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
            await sendTnttEmail({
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
            });
          }
        } else {
          // Thông báo Ngành Trưởng / BĐH
          directory.masters
            .filter((m) => m.roles.includes('ADMIN') || m.roles.includes('BAN_DIEU_HANH') || (m.roles.includes('TRUONG_NGANH') && m.nganh === branch))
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

        return NextResponse.json({
          success: true,
          message: subName
            ? `Đã gửi yêu cầu nhờ Trưởng [${subName}] trực thay! Sau khi Trưởng xác nhận sẽ chuyển lên Ngành Trưởng / BĐH duyệt.`
            : 'Đã gửi Đơn xin phép lên Ngành Trưởng & Ban Điều Hành!',
        });
      }

      case 'apiPhanHoiNhanTrucThay': {
        const [payload] = args;
        const actor = getActor([payload?.responderName]);
        const rowIndex = Number(payload?.rowIndex);
        const rows = allData.LEAVE_REQUESTS || [];
        if (!rowIndex || rowIndex < 2 || rowIndex > rows.length) {
          return NextResponse.json({ success: false, message: 'Không tìm thấy đơn cần phản hồi.' });
        }
        const row = rows[rowIndex - 1];
        const subPid = String(row[9] || '').trim();
        if (actor && !actor.isAdmin && actor.personId && subPid && actor.personId !== subPid) {
          return NextResponse.json({ success: false, message: 'Chỉ Trưởng được nhờ nhận thay mới có thể xác nhận đơn này!' }, { status: 403 });
        }

        const accepted = String(payload?.action || '').toUpperCase() === 'ACCEPT';
        const newSubStatus = accepted ? 'ACCEPTED' : 'DECLINED';
        const newApproverStatus = accepted ? 'PENDING' : 'REJECTED';
        await updateSheetRange(`LEAVE_REQUESTS!L${rowIndex}:M${rowIndex}`, [[newSubStatus, newApproverStatus]]);

        const reqPid = String(row[2] || '').trim();
        const reqName = String(row[3] || '').trim();
        await appendSheetRow(
          'THONG_BAO',
          buildNotificationRow(
            reqName,
            reqPid,
            accepted ? `[Nhận Thay OK] ${row[10]} đã đồng ý` : `[Từ Chối Thay] ${row[10]} chưa thể nhận thay`,
            accepted
              ? `Trưởng ${row[10]} đã đồng ý nhận thay ngày ${row[6]}. Đơn đang chờ Ngành Trưởng / BĐH phê duyệt chính thức.`
              : `Trưởng ${row[10]} bận không thể nhận thay ngày ${row[6]}. Bạn vui lòng chọn Trưởng khác nhé.`
          )
        );

        return NextResponse.json({
          success: true,
          message: accepted
            ? 'Bạn đã xác nhận nhận trực thay / dạy thay! Chờ Ngành Trưởng hoặc Ban Điều Hành duyệt hoàn tất.'
            : 'Đã phản hồi chưa thể nhận thay ca này.',
        });
      }

      case 'apiDuyetDonXinPhep': {
        const [payload] = args;
        const actor = getActor([payload?.approverName]);
        const rowIndex = Number(payload?.rowIndex);
        const rows = allData.LEAVE_REQUESTS || [];
        if (!rowIndex || rowIndex < 2 || rowIndex > rows.length) {
          return NextResponse.json({ success: false, message: 'Không tìm thấy đơn xin phép.' });
        }
        const row = rows[rowIndex - 1];
        const branch = String(row[4] || '').trim();
        if (!RBAC.canApproveLeave(actor, branch)) {
          return NextResponse.json({ success: false, message: `Chỉ Admin, BĐH hoặc Ngành Trưởng ${branch} mới có quyền duyệt đơn này!` }, { status: 403 });
        }

        const approved = String(payload?.decision || 'APPROVED').toUpperCase() === 'APPROVED';
        const note = String(payload?.note || '').trim();
        const newStatus = approved ? 'APPROVED' : 'REJECTED';
        await updateSheetRange(`LEAVE_REQUESTS!M${rowIndex}:O${rowIndex}`, [[
          newStatus,
          actor!.fullName,
          note,
        ]]);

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
            approved ? `[Đã Duyệt Đơn] ${row[5]} (${targetDate})` : `[Chưa Duyệt Đơn] ${row[5]} (${targetDate})`,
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
          const alreadyHasLeave = (allData.KY_LUAT || []).slice(1).some((r) => String(r[10] || '') === klEventKey);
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
          await sendTnttEmail({
            to: reqMaster.email,
            subject: `[BMBS] Kết quả duyệt đơn "${row[5]}" ngày ${targetDate}`,
            heading: approved ? 'Đơn Xin Phép / Đổi Trực Đã Được Phê Duyệt' : 'Phản Hồi Về Đơn Xin Phép',
            bodyLines: [
              `Thân gửi Trưởng <b>${reqName}</b>,`,
              `Đơn <b>${row[5]}</b> cho ngày <b>${targetDate}</b> đã được <b>${actor!.fullName}</b> xử lý: <b>${approved ? 'ĐỒNG Ý PHÊ DUYỆT' : 'CHƯA PHÊ DUYỆT'}</b>.`,
              subName && subStatus === 'ACCEPTED' ? `Trưởng đảm nhận thay: <b>${subName}</b>.` : '',
              note ? `Lời nhắn: <i>${note}</i>` : '',
            ].filter(Boolean),
            flags: sysConfig,
            categoryKey: 'EMAIL_ON_LEAVE',
          });
        }

        await appendSheetRow(
          'AUDIT_LOGS',
          buildAuditLogRow(actor!, 'REVIEW_LEAVE', 'LEAVE_REQUESTS', `Row ${rowIndex}`, `${newStatus} đơn của ${reqName} ngày ${targetDate}`)
        );

        return NextResponse.json({
          success: true,
          message: approved
            ? 'Đã duyệt đơn, tự động cập nhật Lịch trực (nếu có đổi ca) và ghi nhận Nghỉ phép hợp lệ!'
            : 'Đã phản hồi không duyệt đơn xin phép.',
        });
      }

      // =====================================================================
      // 8. LỊCH TRỰC: CHIA LỊCH, CHỐT LOG, ĐIỂM DANH NHANH, ĐỔI NGƯỜI & EMAIL
      // =====================================================================
      case 'apiTaoLichTuApp': {
        const [, , year, month, targetNganh, startNganh, callerName] = args;
        const actor = getActor([callerName]);
        if (!RBAC.canManageSchedule(actor)) {
          return NextResponse.json({ success: false, message: 'Bạn không có quyền chia lịch trực!' }, { status: 403 });
        }
        const effectiveTarget = RBAC.canManageAllScheduleBranches(actor) ? (targetNganh || 'Tất cả') : actor!.nganh;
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
        const refreshed = await getAllSheetsData();
        const refreshedDir = buildPersonDirectory(refreshed.DANH_SACH || [], refreshed.TAI_KHOAN || []);
        await recomputeStatsAndSyncSheets(refreshed, refreshedDir, sysConfig);
        return NextResponse.json({ success: true, message: res.message });
      }

      case 'apiChotLichTuApp': {
        const [, callerName] = args;
        const actor = getActor([callerName]);
        if (!RBAC.canManageAllScheduleBranches(actor)) {
          return NextResponse.json({ success: false, message: 'Chỉ System Admin hoặc Ban Điều Hành mới được chốt lịch vào LOG_TRUC!' }, { status: 403 });
        }

        const lichRows = (allData.LICH || []).slice(1);
        if (lichRows.length === 0) {
          return NextResponse.json({ success: false, message: 'Bảng Lịch trực đang trống.' });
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
          buildAuditLogRow(actor!, 'COMMIT_SCHEDULE', 'LOG_TRUC', `${newLogRows.length} ca`, `Chốt ${newLogRows.length} ca trực mới vào LOG_TRUC`)
        );

        const refreshed = await getAllSheetsData();
        const refreshedDir = buildPersonDirectory(refreshed.DANH_SACH || [], refreshed.TAI_KHOAN || []);
        await recomputeStatsAndSyncSheets(refreshed, refreshedDir, sysConfig);

        return NextResponse.json({
          success: true,
          message: `Đã chốt ${newLogRows.length} ca trực mới vào LOG_TRUC (tự động bỏ qua các ca đã chốt trước đó)!`,
        });
      }

      case 'apiDiemDanhCaTruc': {
        const [payload] = args;
        const actor = getActor([payload?.callerName]);
        if (!RBAC.canManageSchedule(actor) && !RBAC.canManageDiscipline(actor)) {
          return NextResponse.json({ success: false, message: 'Bạn không có quyền điểm danh ca trực!' }, { status: 403 });
        }
        const rowIndex = Number(payload?.rowIndex);
        const lichRow = (allData.LICH || [])[rowIndex - 1];
        if (!lichRow) return NextResponse.json({ success: false, message: 'Không tìm thấy ca trực.' });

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
          const dup = (allData.KY_LUAT || []).slice(1).some((r) => String(r[10] || '') === eventKey && String(r[11] || '') !== 'REVERTED');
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
            const refreshed = await getAllSheetsData();
            const refreshedDir = buildPersonDirectory(refreshed.DANH_SACH || [], refreshed.TAI_KHOAN || []);
            await recomputeStatsAndSyncSheets(refreshed, refreshedDir, sysConfig);
          }
        }

        return NextResponse.json({
          success: true,
          message: `Đã điểm danh ca trực [${congViec}] của ${nguoi}: ${status}!`,
        });
      }

      case 'apiCapNhatNguoiTruc': {
        const [, , rowIndex, tenNguoiMoi, phanHoiRowIndex, callerName] = args;
        const actor = getActor([callerName]);
        if (!RBAC.canManageSchedule(actor)) {
          return NextResponse.json({ success: false, message: 'Bạn không có quyền đổi người trực!' }, { status: 403 });
        }
        const rIdx = Number(rowIndex);
        const lichRow = (allData.LICH || [])[rIdx - 1];
        if (!lichRow) return NextResponse.json({ success: false, message: 'Không tìm thấy ca trực cần đổi.' });

        if (!RBAC.canManageAllScheduleBranches(actor) && String(lichRow[1] || '').trim() !== actor!.nganh) {
          return NextResponse.json({ success: false, message: `Bạn chỉ được điều chỉnh lịch trực của Ngành ${actor!.nganh}!` }, { status: 403 });
        }

        const newMaster = resolveMasterPerson(directory, tenNguoiMoi);
        const canonicalNewName = newMaster?.canonicalName || stripRoleTagsFromName(tenNguoiMoi) || tenNguoiMoi;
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
          await sendTnttEmail({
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
          });
        }

        const refreshed = await getAllSheetsData();
        const refreshedDir = buildPersonDirectory(refreshed.DANH_SACH || [], refreshed.TAI_KHOAN || []);
        await recomputeStatsAndSyncSheets(refreshed, refreshedDir, sysConfig);

        return NextResponse.json({ success: true, message: `Đã cập nhật người trực sang [${canonicalNewName}]!` });
      }

      case 'apiGuiEmailTuApp': {
        const [, , callerName] = args;
        const actor = getActor([callerName]);
        if (!RBAC.canManageSchedule(actor)) {
          return NextResponse.json({ success: false, message: 'Bạn không có quyền gửi Email lịch trực!' }, { status: 403 });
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

        return NextResponse.json({
          success: true,
          message: `Đã gửi thông báo chuông tới ${notifRows.length} Trưởng và gửi ${sentCount} Email lịch trực thành công!`,
        });
      }

      // =====================================================================
      // 9. PHẢN HỒI / BÁO BẬN CŨ (TƯƠNG THÍCH NGƯỢC)
      // =====================================================================
      case 'apiGuiPhanHoi': {
        const [payload] = args;
        const master = resolveMasterPerson(directory, payload?.name);
        const cleanName = master?.canonicalName || String(payload?.name || '').trim();
        await appendSheetRow('PHAN_HOI', [
          `PH-${Date.now()}`,
          nowVNString(),
          cleanName,
          payload.nganh || master?.nganh || '',
          payload.ngayTruc || '',
          payload.congViec || '',
          payload.noiDung || '',
          'Chờ xử lý',
        ]);
        if (payload?.autoAddBusyDate && payload?.ngayTruc && master) {
          const existingDates = master.busyDates ? master.busyDates.split(/[,;|]/).map((s) => s.trim()).filter(Boolean) : [];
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
        return NextResponse.json({ success: true, message: 'Đã gửi báo bận / xin đổi ca thành công!' });
      }

      case 'apiCapNhatTrangThaiPhanHoi': {
        const [, , rowIndex, trangThaiMoi, callerName] = args;
        const actor = getActor([callerName]);
        if (!RBAC.canManageSchedule(actor)) {
          return NextResponse.json({ success: false, message: 'Bạn không có quyền xử lý phản hồi!' }, { status: 403 });
        }
        await updateSheetRange(`PHAN_HOI!H${rowIndex}`, [[trangThaiMoi]]);
        return NextResponse.json({ success: true, message: `Đã cập nhật trạng thái thành [${trangThaiMoi}]!` });
      }

      // =====================================================================
      // 10. KHSH / GIÁO ÁN & LỘ TRÌNH HUẤN LUYỆN SA MẠC
      // =====================================================================
      case 'apiLuuKHSH': {
        const [, , fullName, payload] = args;
        const actor = getActor([fullName]);
        if (!RBAC.canManageKHSH(actor)) {
          return NextResponse.json({ success: false, message: 'Bạn không có quyền soạn KHSH / Giáo án!' }, { status: 403 });
        }

        const nganh = String(payload?.nganh || actor!.nganh).trim();
        if (!RBAC.canManageAllScheduleBranches(actor) && nganh !== actor!.nganh) {
          return NextResponse.json({ success: false, message: `Bạn chỉ được soạn KHSH cho Ngành ${actor!.nganh}!` }, { status: 403 });
        }

        const chiDoan = CHI_DOAN_MAP[nganh] || `${nganh} 1`;
        const tuanClean = String(payload?.tuan || 'TUẦN 1').trim().toUpperCase();
        const deadline = String(payload?.deadline || '').trim();
        const onTimeFlag = String(payload?.onTimeFlag || 'Đúng hạn').trim();

        if (payload?.rowIndex) {
          await updateSheetRange(`KH_SINH_HOAT!B${payload.rowIndex}:O${payload.rowIndex}`, [[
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
          ]]);
          return NextResponse.json({ success: true, message: `Đã cập nhật KHSH [${tuanClean} - ${chiDoan}]!` });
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
        return NextResponse.json({ success: true, message: `Đã gửi báo cáo KHSH [${tuanClean} - ${chiDoan}]!` });
      }

      case 'apiDuyetHoacXoaKHSH': {
        const [, , rowIndex, action, callerName, extraNote] = args;
        const actor = getActor([callerName]);
        const rIdx = Number(rowIndex);
        const khshRow = (allData.KH_SINH_HOAT || [])[rIdx - 1];
        if (!khshRow) return NextResponse.json({ success: false, message: 'Không tìm thấy bản ghi KHSH.' });

        if (action === 'APPROVE' || action === 'FEEDBACK') {
          if (!RBAC.canApproveKHSH(actor)) {
            return NextResponse.json({ success: false, message: 'Chỉ Cha Tuyên Úy, BĐH hoặc System Admin mới có quyền duyệt / góp ý KHSH!' }, { status: 403 });
          }
          const newStatus = action === 'APPROVE' ? 'Đã duyệt' : 'Cần chỉnh sửa';
          await updateSheetRange(`KH_SINH_HOAT!L${rIdx}:N${rIdx}`, [[
            newStatus,
            khshRow[12] || '',
            String(extraNote || khshRow[13] || ''),
          ]]);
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
          return NextResponse.json({ success: true, message: `Đã cập nhật KHSH thành [${newStatus}]!` });
        }

        if (action === 'DELETE') {
          if (!RBAC.canManageKHSH(actor)) {
            return NextResponse.json({ success: false, message: 'Bạn không có quyền xóa KHSH!' }, { status: 403 });
          }
          if (!RBAC.canManageAllScheduleBranches(actor) && String(khshRow[4] || '') !== actor!.nganh) {
            return NextResponse.json({ success: false, message: `Bạn chỉ được xóa KHSH của Ngành ${actor!.nganh}!` }, { status: 403 });
          }
          await deleteSheetRow('KH_SINH_HOAT', rIdx);
          return NextResponse.json({ success: true, message: 'Đã xóa bản ghi KHSH!' });
        }

        return NextResponse.json({ success: false, message: 'Thao tác không hợp lệ.' });
      }

      case 'apiLuuHoSoHuanLuyen': {
        const [payload] = args;
        const actor = getActor([payload?.callerName]);
        if (!RBAC.canManageTraining(actor)) {
          return NextResponse.json({ success: false, message: 'Bạn không có quyền cập nhật Hồ sơ Sa mạc Huấn luyện!' }, { status: 403 });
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
          buildAuditLogRow(actor!, 'ADD_TRAINING', 'TRAINING_RECORDS', pid, `Thêm hồ sơ [${payload?.courseName}] cho ${canonicalName}`)
        );
        return NextResponse.json({ success: true, message: `Đã lưu hồ sơ huấn luyện [${payload?.courseName}] cho Trưởng ${canonicalName}!` });
      }

      case 'apiXoaHoSoHuanLuyen': {
        const [rowIndex, callerName] = args;
        const actor = getActor([callerName]);
        if (!RBAC.canManageTraining(actor)) {
          return NextResponse.json({ success: false, message: 'Bạn không có quyền xóa hồ sơ huấn luyện!' }, { status: 403 });
        }
        await deleteSheetRow('TRAINING_RECORDS', Number(rowIndex));
        return NextResponse.json({ success: true, message: 'Đã xóa hồ sơ huấn luyện!' });
      }

      // =====================================================================
      // 11. HỒ SƠ CÁ NHÂN, LỊCH BẬN, XÉT TUYÊN HỨA & ĐỒNG BỘ TÀI KHOẢN
      // =====================================================================
      case 'apiCapNhatLichBanCaNhan': {
        const [, , callerName, payload] = args;
        const actor = getActor([callerName]);
        const targetMaster = resolveMasterPerson(directory, payload?.name || callerName, payload?.personId);
        if (!targetMaster) {
          return NextResponse.json({ success: false, message: 'Không tìm thấy hồ sơ trong DANH_SACH.' });
        }
        const isSelf = actor && actor.personId === targetMaster.personId;
        if (!isSelf && !RBAC.canManageProfiles(actor)) {
          return NextResponse.json({ success: false, message: 'Bạn không có quyền sửa lịch bận của Trưởng khác!' }, { status: 403 });
        }

        const busyFixed = String(payload?.busyFixed || '').toUpperCase();
        const busyDates = String(payload?.busyDates || '');
        const canWeekday = payload?.canWeekday === false ? false : true;

        const updates = targetMaster.linkedDsRowIndices.map((rIdx) => ({
          range: `DANH_SACH!E${rIdx}:G${rIdx}`,
          values: [[busyFixed, busyDates, canWeekday]],
        }));
        if (updates.length > 0) await batchUpdateValues(updates);
        return NextResponse.json({ success: true, message: 'Đã lưu cấu hình lịch bận đồng bộ cho hồ sơ cá nhân!' });
      }

      case 'apiCapNhatHoSoCaNhanSelfService': {
        const [callerName, payload] = args;
        const actor = getActor([callerName]);
        const targetMaster = resolveMasterPerson(directory, payload?.name || callerName, payload?.personId || actor?.personId);
        if (!targetMaster) {
          return NextResponse.json({ success: true, message: 'Đã lưu tùy chỉnh cho phiên tài khoản hiện tại!' });
        }

        const updates: { range: string; values: CellValue[][] }[] = [];
        targetMaster.linkedDsRowIndices.forEach((rIdx) => {
          if (payload.email !== undefined) updates.push({ range: `DANH_SACH!D${rIdx}`, values: [[payload.email]] });
          if (payload.baptismalName !== undefined) updates.push({ range: `DANH_SACH!J${rIdx}`, values: [[payload.baptismalName]] });
          if (payload.avatarUrl !== undefined) updates.push({ range: `DANH_SACH!O${rIdx}`, values: [[payload.avatarUrl]] });
          if (payload.phone !== undefined) updates.push({ range: `DANH_SACH!P${rIdx}`, values: [[payload.phone]] });
          if (payload.feastDay !== undefined) updates.push({ range: `DANH_SACH!T${rIdx}`, values: [[payload.feastDay]] });
          if (payload.birthDate !== undefined) updates.push({ range: `DANH_SACH!U${rIdx}`, values: [[payload.birthDate]] });
          if (payload.promiseDate !== undefined) updates.push({ range: `DANH_SACH!V${rIdx}`, values: [[payload.promiseDate]] });
          if (payload.catechismClass !== undefined) updates.push({ range: `DANH_SACH!W${rIdx}`, values: [[payload.catechismClass]] });
        });

        if (updates.length > 0) await batchUpdateValues(updates);
        return NextResponse.json({ success: true, message: 'Đã cập nhật thông tin Trang cá nhân đồng bộ trên mọi tài khoản liên kết!' });
      }

      case 'apiUploadAvatarToDrive': {
        const [callerName, base64Data, mimeType, fileName] = args;
        const upRes = await uploadImageToDrive(callerName || 'Truong', base64Data, mimeType, fileName);
        if (upRes.success && upRes.avatarUrl) {
          const master = resolveMasterPerson(directory, callerName);
          if (master && master.linkedDsRowIndices.length > 0) {
            await batchUpdateValues(
              master.linkedDsRowIndices.map((rIdx) => ({
                range: `DANH_SACH!O${rIdx}`,
                values: [[upRes.avatarUrl!]],
              }))
            );
          }
        }
        return NextResponse.json(upRes);
      }

      case 'apiCapNhatHoSoVaXetTuyenHua': {
        const [, , callerName, payload] = args;
        const actor = getActor([callerName]);
        if (!RBAC.canManageProfiles(actor)) {
          return NextResponse.json({ success: false, message: 'Bạn không có quyền cập nhật hồ sơ & xét tuyên hứa!' }, { status: 403 });
        }

        const rIdx = Number(payload?.rowIndex);
        const existingRow = (allData.DANH_SACH || [])[rIdx - 1];
        if (!existingRow) return NextResponse.json({ success: false, message: 'Không tìm thấy dòng hồ sơ.' });

        const currentNganh = String(existingRow[1] || '').trim();
        if (!RBAC.canManageAllScheduleBranches(actor) && currentNganh !== actor!.nganh) {
          return NextResponse.json({ success: false, message: `Bạn chỉ được cập nhật hồ sơ thuộc Ngành ${actor!.nganh}!` }, { status: 403 });
        }

        const newName = String(payload.name || existingRow[0]).trim();
        const newNganh = RBAC.canManageAllScheduleBranches(actor) ? String(payload.nganh || currentNganh) : currentNganh;
        const newCapBac = RBAC.canManageAllScheduleBranches(actor) ? String(payload.capBac || existingRow[10] || 'Dự trưởng') : String(existingRow[10] || 'Dự trưởng');
        const newStatus = String(payload.status || existingRow[11] || 'Tốt');
        const newActStatus = String(payload.activityStatus || existingRow[23] || 'Đang phục vụ');
        const newActive = newCapBac !== 'Huynh trưởng Đồng hành' && newStatus !== 'Tạm ngưng' && newActStatus === 'Đang phục vụ';
        const exemptVal = actor!.isAdmin
          ? (payload.isExemptSystemAccount ? 'TRUE' : 'FALSE')
          : String(existingRow[24] || 'FALSE');
        const pid = String(payload.personId || existingRow[18] || resolvePersonId(directory, newName)).trim();

        const updates: { range: string; values: CellValue[][] }[] = [
          { range: `DANH_SACH!A${rIdx}:D${rIdx}`, values: [[newName, newNganh, newActive, payload.email ?? existingRow[3] ?? '']] },
          { range: `DANH_SACH!H${rIdx}`, values: [[payload.roleTitle ?? existingRow[7] ?? 'Dự trưởng']] },
          { range: `DANH_SACH!J${rIdx}:M${rIdx}`, values: [[payload.baptismalName ?? existingRow[9] ?? '', newCapBac, newStatus, payload.promotionNotes ?? existingRow[12] ?? '']] },
          { range: `DANH_SACH!P${rIdx}`, values: [[payload.phone ?? existingRow[15] ?? '']] },
          {
            range: `DANH_SACH!S${rIdx}:Y${rIdx}`,
            values: [[
              pid,
              payload.feastDay ?? existingRow[19] ?? '',
              payload.birthDate ?? existingRow[20] ?? '',
              payload.promiseDate ?? existingRow[21] ?? '',
              payload.catechismClass ?? existingRow[22] ?? '',
              newActStatus,
              exemptVal,
            ]],
          },
        ];

        await batchUpdateValues(updates);
        await appendSheetRow(
          'AUDIT_LOGS',
          buildAuditLogRow(actor!, 'UPDATE_PROFILE', 'DANH_SACH', `Row ${rIdx} (${pid})`, `Cập nhật hồ sơ Trưởng ${newName} (${newCapBac} • ${newStatus})`)
        );

        const refreshed = await getAllSheetsData();
        const refreshedDir = buildPersonDirectory(refreshed.DANH_SACH || [], refreshed.TAI_KHOAN || []);
        await recomputeStatsAndSyncSheets(refreshed, refreshedDir, sysConfig);

        return NextResponse.json({
          success: true,
          message: `Đã cập nhật Hồ sơ TNTT & Lượng giá Tuyên hứa cho [${newName}]!`,
        });
      }

      case 'apiCapPhatTaiKhoanTuApp': {
        const [, callerName, payload] = args;
        const actor = getActor([callerName]);
        if (!RBAC.canSuperAdmin(actor)) {
          return NextResponse.json({ success: false, message: 'Chỉ System Admin mới có quyền cấp phát và đồng bộ tài khoản!' }, { status: 403 });
        }

        if (payload?.mode === 'SYNC_ALL') {
          await recomputeStatsAndSyncSheets(allData, directory, sysConfig);
          const tkSet = new Set((allData.TAI_KHOAN || []).slice(1).map((r) => String(r[0] || '').trim().toLowerCase()));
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
            newTkRows.push([uname, pin, name, sysRole, nganh, true, `${capBac} • ${roleTitle}`, pid, String(r[24] || 'FALSE')]);
          });
          if (newTkRows.length > 0) await appendSheetRows('TAI_KHOAN', newTkRows);
          await appendSheetRow(
            'AUDIT_LOGS',
            buildAuditLogRow(actor!, 'SYNC_ACCOUNTS', 'DANH_SACH/TAI_KHOAN', 'ALL', `Đồng bộ ${directory.masters.length} Master Persons & bổ sung ${newTkRows.length} tài khoản`)
          );
          return NextResponse.json({
            success: true,
            message: `Đã đồng bộ Zero-Loss ${directory.masters.length} hồ sơ duy nhất (Master Person ID) & bổ sung ${newTkRows.length} tài khoản mới vào TAI_KHOAN!`,
          });
        }

        const fullName = String(payload?.name || '').trim();
        const username = String(payload?.username || '').trim().toLowerCase();
        if (!fullName || !username) {
          return NextResponse.json({ success: false, message: 'Vui lòng nhập đầy đủ Họ tên và Mã tài khoản!' });
        }
        const nganh = String(payload?.nganh || 'Chiên').trim();
        const capBac = String(payload?.capBac || 'Dự trưởng').trim();
        const roleTitle = String(payload?.roleTitle || capBac).trim();
        const sysRole = payload?.sysRole || inferRoleFromTitle('', roleTitle, capBac);
        const pin = String(payload?.pin || '0000').trim();
        const pid = resolvePersonId(directory, fullName, payload?.personId);
        const isExempt = Boolean(payload?.isExemptSystemAccount) || sysRole === 'TUYEN_UY' || sysRole === 'TRO_UY';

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
        ]);
        await appendSheetRow(
          'AUDIT_LOGS',
          buildAuditLogRow(actor!, 'PROVISION_ACCOUNT', 'TAI_KHOAN', username, `Cấp phát tài khoản [${username}] (${sysRole}) gắn với ${pid}`)
        );
        return NextResponse.json({
          success: true,
          message: `Đã cấp phát tài khoản [${username}] (Role: ${sysRole} • Person_ID: ${pid})!`,
        });
      }

      case 'apiDoiMatKhau': {
        const [username, fullName, oldPin, newPin] = args;
        const uClean = String(username || '').trim().toLowerCase();
        const fNorm = normalizeCompare(fullName);
        const dsRows = (allData.DANH_SACH || []).slice(1);
        const tkRows = (allData.TAI_KHOAN || []).slice(1);
        const updates: { range: string; values: CellValue[][] }[] = [];

        for (let i = 0; i < tkRows.length; i++) {
          const r = tkRows[i];
          if (String(r[0] || '').trim().toLowerCase() === uClean) {
            if (String(r[1] || '').trim() !== String(oldPin).trim()) {
              return NextResponse.json({ success: false, message: 'Mật khẩu (PIN) hiện tại không đúng!' });
            }
            updates.push({ range: `TAI_KHOAN!B${i + 2}`, values: [[String(newPin).trim()]] });
          }
        }
        for (let i = 0; i < dsRows.length; i++) {
          const r = dsRows[i];
          if (String(r[13] || '').trim().toLowerCase() === uClean || normalizeCompare(r[0]) === fNorm) {
            const curPin = String(r[8] || '0000').trim() || '0000';
            if (updates.length === 0 && curPin !== String(oldPin).trim()) {
              return NextResponse.json({ success: false, message: 'Mật khẩu (PIN) hiện tại không đúng!' });
            }
            updates.push({ range: `DANH_SACH!I${i + 2}`, values: [[String(newPin).trim()]] });
          }
        }
        if (updates.length > 0) await batchUpdateValues(updates);
        return NextResponse.json({
          success: updates.length > 0,
          message: updates.length > 0 ? 'Đã đổi mật khẩu (PIN) thành công!' : 'Không tìm thấy tài khoản cá nhân!',
        });
      }

      // =====================================================================
      // 12. SUPER ADMIN CONSOLE: SYSTEM CONFIG, KHÓA SỔ HỌC KỲ, THÔNG BÁO ĐOÀN & BACKUP
      // =====================================================================
      case 'apiCapNhatCauHinhHeThong': {
        const [payload] = args;
        const actor = getActor([payload?.callerName]);
        if (!RBAC.canSuperAdmin(actor)) {
          return NextResponse.json({ success: false, message: 'Chỉ System Admin mới có quyền thay đổi Cấu hình Hệ thống!' }, { status: 403 });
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
            updates.push({ range: `SYSTEM_CONFIG!E${rowIdx}:F${rowIdx}`, values: [[nowStr, actor!.fullName]] });
          } else {
            newRows.push([keyUpper, String(val), 'CUSTOM', keyUpper, nowStr, actor!.fullName]);
          }
        });

        if (updates.length > 0) await batchUpdateValues(updates);
        if (newRows.length > 0) await appendSheetRows('SYSTEM_CONFIG', newRows);

        const refreshed = await getAllSheetsData();
        const newCfg = parseSystemConfig(refreshed.SYSTEM_CONFIG || []);
        const refreshedDir = buildPersonDirectory(refreshed.DANH_SACH || [], refreshed.TAI_KHOAN || []);
        await recomputeStatsAndSyncSheets(refreshed, refreshedDir, newCfg);

        await appendSheetRow(
          'AUDIT_LOGS',
          buildAuditLogRow(actor!, 'UPDATE_CONFIG', 'SYSTEM_CONFIG', `${Object.keys(entries).length} keys`, 'Cập nhật tham số động Hệ thống', entries)
        );

        return NextResponse.json({
          success: true,
          message: 'Đã lưu Cấu hình Hệ thống và đồng bộ lại toàn bộ Điểm Chuyên Cần & Quỹ 5k!',
        });
      }

      case 'apiKhoaSoHocKyMoi': {
        const [payload] = args;
        const actor = getActor([payload?.callerName]);
        if (!RBAC.canSuperAdmin(actor)) {
          return NextResponse.json({ success: false, message: 'Chỉ System Admin mới được thực hiện Khóa sổ Học kỳ Giáo lý!' }, { status: 403 });
        }

        const oldTermName = String(payload?.oldTermName || sysConfig.CURRENT_TERM).trim();
        const newTermName = String(payload?.newTermName || '').trim();
        if (!newTermName) {
          return NextResponse.json({ success: false, message: 'Vui lòng nhập tên Học kỳ mới!' });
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
            klUpdates.push({ range: `KY_LUAT!L${idx + 2}:M${idx + 2}`, values: [['ARCHIVED', actor!.fullName]] });
          }
        });
        if (klUpdates.length > 0) await batchUpdateValues(klUpdates);

        // Cập nhật CURRENT_TERM trong SYSTEM_CONFIG
        const sysRows = (allData.SYSTEM_CONFIG || []).slice(1);
        const termIdx = sysRows.findIndex((r) => String(r[0] || '').trim().toUpperCase() === 'CURRENT_TERM');
        if (termIdx >= 0) {
          await updateSheetRange(`SYSTEM_CONFIG!B${termIdx + 2}:F${termIdx + 2}`, [[
            newTermName,
            'TERM',
            'Học kỳ Giáo lý hiện hành',
            nowStr,
            actor!.fullName,
          ]]);
        }

        await appendSheetRow(
          'AUDIT_LOGS',
          buildAuditLogRow(actor!, 'TERM_ROLLOVER', 'TERM_ARCHIVES', newTermName, `Khóa sổ [${oldTermName}] (${archiveRows.length} hồ sơ) & mở [${newTermName}]`)
        );

        const refreshed = await getAllSheetsData();
        const newCfg = parseSystemConfig(refreshed.SYSTEM_CONFIG || []);
        const refreshedDir = buildPersonDirectory(refreshed.DANH_SACH || [], refreshed.TAI_KHOAN || []);
        await recomputeStatsAndSyncSheets(refreshed, refreshedDir, newCfg);

        return NextResponse.json({
          success: true,
          message: `Đã lưu trữ ${archiveRows.length} hồ sơ của [${oldTermName}] vào TERM_ARCHIVES và khởi tạo [${newTermName}]!`,
        });
      }

      case 'apiDangThongBaoDoan': {
        const [payload] = args;
        const actor = getActor([payload?.authorName]);
        if (!RBAC.canPostAnnouncement(actor)) {
          return NextResponse.json({ success: false, message: 'Bạn không có quyền đăng Bảng tin Hiệp thông!' }, { status: 403 });
        }
        const title = String(payload?.title || '').trim();
        const content = String(payload?.content || '').trim();
        if (!title || !content) {
          return NextResponse.json({ success: false, message: 'Vui lòng nhập Tiêu đề và Nội dung thông báo!' });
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
            await sendTnttEmail({
              to: recipients,
              subject: `[Xứ Đoàn GX Bến Siêu] ${title}`,
              heading: `${category}: ${title}`,
              bodyLines: [content.replace(/\n/g, '<br/>'), `<i>Đăng bởi: ${actor!.fullName} (Phạm vi: ${targetBranch})</i>`],
              flags: sysConfig,
              categoryKey: 'EMAIL_ON_ANNOUNCEMENT',
            });
          }
        }

        return NextResponse.json({ success: true, message: 'Đã đăng Thông báo Hiệp thông lên Bảng tin Xứ Đoàn!' });
      }

      case 'apiXacNhanDaDocThongBaoDoan': {
        const [rowIndex, callerIdentifier] = args;
        const actor = getActor([callerIdentifier]);
        const master = actor?.master || resolveMasterPerson(directory, callerIdentifier);
        const pid = master?.personId || resolvePersonId(directory, callerIdentifier);
        const rIdx = Number(rowIndex);
        const row = (allData.ANNOUNCEMENTS || [])[rIdx - 1];
        if (!row) return NextResponse.json({ success: false, message: 'Không tìm thấy thông báo.' });

        const currentReaders = String(row[8] || '')
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
        if (!currentReaders.includes(pid)) {
          currentReaders.push(pid);
          await updateSheetRange(`ANNOUNCEMENTS!I${rIdx}`, [[currentReaders.join(',')]]);
        }
        return NextResponse.json({ success: true, readCount: currentReaders.length });
      }

      case 'apiTaoBanSaoLuuDrive': {
        const [, callerName] = args;
        const actor = getActor([callerName]);
        if (!RBAC.canSuperAdmin(actor) && !actor?.isBdh) {
          return NextResponse.json({ success: false, message: 'Chỉ System Admin hoặc Ban Điều Hành mới có quyền sao lưu Drive!' }, { status: 403 });
        }
        const backupRes = await createDriveBackupCopy();
        if (backupRes.success) {
          await appendSheetRow(
            'AUDIT_LOGS',
            buildAuditLogRow(actor!, 'DRIVE_BACKUP', 'ALL', backupRes.fileName || '', backupRes.message)
          );
        }
        return NextResponse.json(backupRes);
      }

      default:
        return NextResponse.json(
          { success: false, message: `Chức năng [${fn}] không được hỗ trợ.` },
          { status: 400 }
        );
    }
  } catch (error: any) {
    return NextResponse.json({ success: false, message: error.message }, { status: 500 });
  }
}
