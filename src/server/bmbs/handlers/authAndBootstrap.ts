import { NextResponse } from 'next/server';
import {
  buildHeaderIndexMap,
  getAllSheetsData,
  getCellByHeader,
} from '@/src/lib/googleSheets';
import {
  buildPersonDirectory,
  normalizeCompare,
  resolveMasterPerson,
  resolvePersonId,
  stripRoleTagsFromName,
} from '@/src/lib/identity';
import {
  buildActorFromMasterOrRows,
  buildActorPermissionFlags,
  inferRoleFromTitle,
  parseCustomPermissions,
  RBAC,
  signSessionToken,
} from '@/src/lib/rbac';
import {
  computeUpcomingFeastsAndBirthdays,
  parseRowPointsDelta,
} from '@/src/lib/domainEngine';
import {
  computeActualTreasurySummary,
  parseSoThuChiRows,
} from '@/src/lib/treasuryEngine';
import { parseVanBanRows } from './documents';
import type { BmbsRequestContext } from '../context';
import { jsonError, jsonOk, jsonUnauthorized } from '../http';

export async function handleHealthCheck(): Promise<NextResponse> {
  try {
    const data = await getAllSheetsData();
    const directory = buildPersonDirectory(data.DANH_SACH || [], data.TAI_KHOAN || []);
    return jsonOk({
      success: true,
      dbVersion: '4.0.0',
      soNhanSu: (data.DANH_SACH?.length || 1) - 1,
      soTruongDuyNhat: directory.masters.length,
      soCaTruc: (data.LICH?.length || 1) - 1,
      sheetsLoaded: Object.keys(data),
    });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}

export async function handleApiLogin(ctx: BmbsRequestContext): Promise<NextResponse> {
  const { args, allData, directory } = ctx;
  const [username, password] = args;
  const uClean = String(username || '').trim().toLowerCase();
  const uNorm = normalizeCompare(username);
  const pClean = String(password || '').trim();

  const tkHeaderMap = buildHeaderIndexMap(allData.TAI_KHOAN || []);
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
    const statusTk = String(getCellByHeader(r, tkHeaderMap, 'Trang_Thai_TK', 11) || '')
      .trim()
      .toUpperCase();
    const active = String(r[5]).toUpperCase() === 'TRUE' && statusTk !== 'LOCKED';

    if ((tkUser === uClean || normalizeCompare(tkName) === uNorm) && tkPass === pClean) {
      if (!active) {
        return jsonError('Tài khoản của bạn hiện đang bị tạm khóa. Vui lòng liên hệ System Admin!');
      }
      const actor = buildActorFromMasterOrRows(tkUser, tkName, allData.TAI_KHOAN || [], directory);
      const master =
        actor?.master ||
        resolveMasterPerson(directory, tkUser) ||
        resolveMasterPerson(directory, tkName);
      const personId = master?.personId || resolvePersonId(directory, tkName);
      const permFlags = buildActorPermissionFlags(actor);
      const sessionToken = signSessionToken({
        username: tkUser,
        fullName: master?.canonicalName || tkName,
        personId,
        role: actor?.role || String(r[3] || 'MEMBER'),
      });

      return jsonOk({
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
          gender: master?.gender || '',
          address: master?.address || '',
          emergencyPhone: master?.emergencyPhone || '',
          emergencyContactName: master?.emergencyContactName || '',
          trainingLevel: master?.trainingLevel || '',
          talents: master?.talents || '',
          personalBio: master?.personalBio || '',
          isExemptSystemAccount: Boolean(master?.isExemptSystemAccount),
          note: String(r[6] || '').trim(),
          sessionToken,
          ...permFlags,
        },
      });
    }
  }

  // Kiểm tra trực tiếp trên DANH_SACH (dự phòng khi chưa có dòng trong TAI_KHOAN)
  if (matchedMember) {
    const pin = String(matchedMember[8] || '0000').trim() || '0000';
    if (pin === pClean) {
      const mUsername = String(matchedMember[13] || matchedMember[3] || matchedMember[0])
        .trim()
        .toLowerCase();
      const mName = String(matchedMember[0] || '').trim();
      const roleTitle = String(matchedMember[7] || 'Dự trưởng').trim();
      const capBac = String(matchedMember[10] || 'Dự trưởng').trim();
      const inferredRole = inferRoleFromTitle('', roleTitle, capBac);
      const master = resolveMasterPerson(directory, mName);
      const personId = master?.personId || resolvePersonId(directory, mName, matchedMember[18]);
      const actor = buildActorFromMasterOrRows(mUsername, mName, allData.TAI_KHOAN || [], directory);
      const permFlags = buildActorPermissionFlags(actor);
      const sessionToken = signSessionToken({
        username: mUsername,
        fullName: master?.canonicalName || mName,
        personId,
        role: actor?.role || inferredRole,
      });

      return jsonOk({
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
          gender: master?.gender || '',
          address: master?.address || '',
          emergencyPhone: master?.emergencyPhone || '',
          emergencyContactName: master?.emergencyContactName || '',
          trainingLevel: master?.trainingLevel || '',
          talents: master?.talents || '',
          personalBio: master?.personalBio || '',
          isExemptSystemAccount: Boolean(master?.isExemptSystemAccount),
          note: roleTitle,
          sessionToken,
          ...permFlags,
          role: actor?.role || inferredRole,
          roles: actor?.roles || [inferredRole],
          nganh: master?.nganh || String(matchedMember[1] || '').trim(),
        },
      });
    }
  }

  return jsonError('Sai Mã tài khoản / Họ tên hoặc Mật khẩu (PIN)!');
}

export async function handleApiGetAppData(ctx: BmbsRequestContext): Promise<NextResponse> {
  const { allData, directory, sysConfig, getActor } = ctx;
  const callerActor = getActor([]);
  if (!callerActor) {
    return jsonUnauthorized();
  }

  const dsHeaderMap = buildHeaderIndexMap(allData.DANH_SACH || []);
  const tkHeaderMap = buildHeaderIndexMap(allData.TAI_KHOAN || []);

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
      diligenceScore:
        r[16] !== undefined && r[16] !== '' ? Number(r[16]) : (master?.diligenceScore ?? 90),
      totalDuesPaid:
        r[17] !== undefined && r[17] !== '' ? Number(r[17]) : (master?.totalDuesPaid ?? 0),
      feastDay: String(r[19] || master?.feastDay || '').trim(),
      birthDate: String(r[20] || master?.birthDate || '').trim(),
      promiseDate: String(r[21] || master?.promiseDate || '').trim(),
      catechismClass: String(r[22] || master?.catechismClass || '').trim(),
      activityStatus: String(r[23] || master?.activityStatus || 'Đang phục vụ').trim(),
      isExemptSystemAccount:
        String(r[24]).toUpperCase() === 'TRUE' || Boolean(master?.isExemptSystemAccount),
      manualSplitKey: String(r[25] || '').trim(),
      gender: String(getCellByHeader(r, dsHeaderMap, 'Gioi_Tinh', 26) || master?.gender || '').trim(),
      address: String(getCellByHeader(r, dsHeaderMap, 'Dia_Chi', 27) || master?.address || '').trim(),
      emergencyPhone: String(
        getCellByHeader(r, dsHeaderMap, 'SDT_Phu_Huynh_Khan_Cap', 28) || master?.emergencyPhone || ''
      ).trim(),
      emergencyContactName: String(
        getCellByHeader(r, dsHeaderMap, 'Ten_Lien_He_Khan_Cap', 29) || master?.emergencyContactName || ''
      ).trim(),
      trainingLevel: String(
        getCellByHeader(r, dsHeaderMap, 'Cap_Bac_Huan_Luyen', 30) || master?.trainingLevel || ''
      ).trim(),
      talents: String(
        getCellByHeader(r, dsHeaderMap, 'Nang_Khieu_Phung_Vu', 31) || master?.talents || ''
      ).trim(),
      personalBio: String(
        getCellByHeader(r, dsHeaderMap, 'Ghi_Chu_Ca_Nhan', 32) || master?.personalBio || ''
      ).trim(),
    };
  });

  const taiKhoan = (allData.TAI_KHOAN || []).slice(1).map((r, idx) => {
    const uname = String(r[0] || '').trim().toLowerCase();
    const dispName = String(r[2] || '').trim();
    const pid = resolvePersonId(directory, uname || dispName, r[7]);
    const rawStatusTk = String(getCellByHeader(r, tkHeaderMap, 'Trang_Thai_TK', 11) || '')
      .trim()
      .toUpperCase();
    const activeBool = String(r[5]).toUpperCase() === 'TRUE';
    const trangThaiTk = rawStatusTk === 'LOCKED' || !activeBool ? 'LOCKED' : 'ACTIVE';
    return {
      rowIndex: idx + 2,
      username: uname,
      fullName: dispName,
      role: String(r[3] || 'MEMBER').trim(),
      nganh: String(r[4] || 'Tất cả').trim(),
      active: trangThaiTk === 'ACTIVE',
      trangThaiTk,
      note: String(r[6] || '').trim(),
      personId: pid,
      exemptSystemAccount: String(r[8]).toUpperCase() === 'TRUE',
      phamViNganh: String(
        getCellByHeader(r, tkHeaderMap, 'Pham_Vi_Nganh', 9) || r[4] || 'Tất cả'
      ).trim(),
      quyenBoSung: parseCustomPermissions(
        getCellByHeader(r, tkHeaderMap, 'Quyen_Bo_Sung', 10)
      ),
      capNhatBoi: String(getCellByHeader(r, tkHeaderMap, 'Cap_Nhat_Boi', 12) || '').trim(),
      capNhatLuc: String(getCellByHeader(r, tkHeaderMap, 'Cap_Nhat_Luc', 13) || '').trim(),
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

  const auditLogs =
    callerActor.isAdmin || callerActor.isBdh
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
  const soThuChi = parseSoThuChiRows(allData.SO_THU_CHI || []);
  const tongHopQuyThucTe = computeActualTreasurySummary(
    allData.QUAN_LY_QUY || [],
    allData.SO_THU_CHI || [],
    allData.SYSTEM_CONFIG || [],
    directory
  );
  const allDocs = parseVanBanRows(allData.VAN_BAN_HANH_CHINH || []);
  const canManageDocs = RBAC.canManageDocuments(callerActor);
  const vanBanHanhChinh = (canManageDocs
    ? allDocs
    : allDocs.filter((d) => d.trangThai === 'DA_BAN_HANH')
  ).map((d) => ({
    rowIndex: d.rowIndex,
    docId: d.docId,
    soHieuVb: d.soHieuVb,
    loaiVb: d.loaiVb,
    tieuDe: d.tieuDe,
    ngayLap: d.ngayLap,
    phamViNganh: d.phamViNganh,
    trangThai: d.trangThai,
    lienKetRefId: d.lienKetRefId,
    nguoiLap: d.nguoiLap,
    nguoiDuyet: d.nguoiDuyet,
    createdAt: d.createdAt,
    updatedAt: d.updatedAt,
    duLieuFormJson: canManageDocs ? d.duLieuFormJson : '{}',
    noiDungHtml: d.noiDungHtml,
  }));

  return jsonOk({
    dbVersion: '4.0.0',
    systemConfig: sysConfig,
    duesWeeklyRate: sysConfig.DUES_WEEKLY_RATE || 5000,
    currentUserPermissions: buildActorPermissionFlags(callerActor),
    danhSach,
    masterPersons: directory.masters,
    taiKhoan: RBAC.canManagePermissions(callerActor) ? taiKhoan : [],
    lich,
    logTruc,
    khsh,
    thongKe,
    phanHoi,
    kyLuat,
    quanLyQuy,
    soThuChi,
    tongHopQuyThucTe,
    vanBanHanhChinh,
    leaveRequests,
    trainingRecords,
    announcements,
    auditLogs,
    termArchives,
    upcomingFeasts,
    startNganhDefault,
  });
}
