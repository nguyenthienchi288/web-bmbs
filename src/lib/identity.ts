import {
  buildHeaderIndexMap,
  getCellByHeader,
  type CellValue,
} from './googleSheets';

export function normalizeCompare(str: unknown): string {
  return String(str ?? '')
    .normalize('NFC')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/\s+/g, ' ');
}

/**
 * Loại bỏ các hậu tố vai trò trong ngoặc như (AD), (Admin), (BĐH), (DT), (HT), (ĐH)...
 */
export function stripRoleTagsFromName(rawName: unknown): string {
  return String(rawName ?? '')
    .normalize('NFC')
    .replace(/\s*\([^)]*\)\s*/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizeSaintAndFullName(rawName: unknown): string {
  return normalizeCompare(stripRoleTagsFromName(rawName));
}

export function generateCanonicalPersonId(rawName: unknown, manualSplitKey?: unknown): string {
  const baseSlug = normalizeSaintAndFullName(rawName)
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  const splitSlug = normalizeCompare(manualSplitKey)
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  if (!baseSlug) return splitSlug ? `P_USER_${splitSlug}` : 'P_UNKNOWN';
  return splitSlug ? `P_${baseSlug}__${splitSlug}` : `P_${baseSlug}`;
}

const TECHNICAL_ALIAS_NAMES = new Set([
  'ban thu ky - thu quy xu doan',
  'ban thu ky thu quy xu doan',
  'tai khoan ky thuat',
  'system account',
]);

export function isTechnicalOnlyName(rawName: unknown): boolean {
  const norm = normalizeSaintAndFullName(rawName);
  return TECHNICAL_ALIAS_NAMES.has(norm);
}

const REAL_BRANCHES = new Set(['Chiên', 'Ấu', 'Thiếu', 'Nghĩa', 'Hiệp', 'Ban Điều Hành']);

export function isRealBranch(branch: unknown): boolean {
  return REAL_BRANCHES.has(String(branch ?? '').trim());
}

export interface LinkedAccountRef {
  source: 'DANH_SACH' | 'TAI_KHOAN';
  rowIndex: number;
  username: string;
  displayName: string;
  role: string;
  nganh: string;
  roleTitle: string;
  active: boolean;
  personId: string;
  manualSplitKey: string;
  isExemptSystemAccount: boolean;
}

export interface MasterPerson {
  personId: string;
  canonicalName: string;
  baptismalName: string;
  nganh: string;
  capBac: string;
  roleTitle: string;
  roles: string[];
  email: string;
  phone: string;
  avatarUrl: string;
  feastDay: string;
  birthDate: string;
  promiseDate: string;
  catechismClass: string;
  activityStatus: string;
  gender: string;
  address: string;
  emergencyPhone: string;
  emergencyContactName: string;
  trainingLevel: string;
  talents: string;
  personalBio: string;
  isExemptSystemAccount: boolean;
  active: boolean;
  canWeekday: boolean;
  busyFixed: string;
  busyDates: string;
  status: string;
  promotionNotes: string;
  diligenceScore: number;
  totalDuesPaid: number;
  linkedUsernames: string[];
  linkedDisplayNames: string[];
  linkedDsRowIndices: number[];
  linkedTkRowIndices: number[];
  primaryDsRowIndex: number | null;
  primaryUsername: string;
}

export interface PersonDirectory {
  masters: MasterPerson[];
  byPersonId: Map<string, MasterPerson>;
  byUsername: Map<string, MasterPerson>;
  byNormalizedName: Map<string, MasterPerson>;
  byExactName: Map<string, MasterPerson>;
  accountRefs: LinkedAccountRef[];
}

function isClergyRoleOrTitle(role: string, roleTitle: string, capBac: string): boolean {
  const r = role.toUpperCase();
  const normTitle = normalizeCompare(roleTitle);
  const normCap = normalizeCompare(capBac);
  return (
    r === 'TUYEN_UY' ||
    r === 'TRO_UY' ||
    normTitle.includes('tuyen uy') ||
    normTitle.includes('tro uy') ||
    normCap.includes('tuyen uy') ||
    normCap.includes('tro uy')
  );
}

export function buildPersonDirectory(
  dsRowsWithHeader: CellValue[][],
  tkRowsWithHeader: CellValue[][]
): PersonDirectory {
  const dsHeaderMap = buildHeaderIndexMap(dsRowsWithHeader);
  const tkHeaderMap = buildHeaderIndexMap(tkRowsWithHeader);
  const dsRows = (dsRowsWithHeader || []).slice(1);
  const tkRows = (tkRowsWithHeader || []).slice(1);

  const byPersonId = new Map<string, MasterPerson>();
  const byUsername = new Map<string, MasterPerson>();
  const byNormalizedName = new Map<string, MasterPerson>();
  const byExactName = new Map<string, MasterPerson>();
  const accountRefs: LinkedAccountRef[] = [];

  const ensureMaster = (
    personId: string,
    rawName: string,
    seed?: Partial<MasterPerson>
  ): MasterPerson => {
    let existing = byPersonId.get(personId);
    if (!existing) {
      const cleanName = stripRoleTagsFromName(rawName) || rawName.trim();
      existing = {
        personId,
        canonicalName: cleanName,
        baptismalName: seed?.baptismalName || '',
        nganh: seed?.nganh || 'Chiên',
        capBac: seed?.capBac || 'Dự trưởng',
        roleTitle: seed?.roleTitle || 'Dự trưởng',
        roles: seed?.roles ? [...seed.roles] : [],
        email: seed?.email || '',
        phone: seed?.phone || '',
        avatarUrl: seed?.avatarUrl || '',
        feastDay: seed?.feastDay || '',
        birthDate: seed?.birthDate || '',
        promiseDate: seed?.promiseDate || '',
        catechismClass: seed?.catechismClass || '',
        activityStatus: seed?.activityStatus || 'Đang phục vụ',
        gender: seed?.gender || '',
        address: seed?.address || '',
        emergencyPhone: seed?.emergencyPhone || '',
        emergencyContactName: seed?.emergencyContactName || '',
        trainingLevel: seed?.trainingLevel || '',
        talents: seed?.talents || '',
        personalBio: seed?.personalBio || '',
        isExemptSystemAccount: Boolean(seed?.isExemptSystemAccount),
        active: seed?.active !== undefined ? seed.active : true,
        canWeekday: seed?.canWeekday !== undefined ? seed.canWeekday : true,
        busyFixed: seed?.busyFixed || '',
        busyDates: seed?.busyDates || '',
        status: seed?.status || 'Tốt',
        promotionNotes: seed?.promotionNotes || '',
        diligenceScore: seed?.diligenceScore ?? 90,
        totalDuesPaid: seed?.totalDuesPaid ?? 0,
        linkedUsernames: [],
        linkedDisplayNames: [],
        linkedDsRowIndices: [],
        linkedTkRowIndices: [],
        primaryDsRowIndex: seed?.primaryDsRowIndex ?? null,
        primaryUsername: seed?.primaryUsername || '',
      };
      byPersonId.set(personId, existing);
    }
    return existing;
  };

  // Pass 1: DANH_SACH (source of truth for member profiles)
  dsRows.forEach((r, idx) => {
    const rowIndex = idx + 2;
    const rawName = String(r[0] || '').trim();
    if (!rawName) return;

    const cleanName = stripRoleTagsFromName(rawName) || rawName;
    const manualSplitKey = String(r[25] || '').trim();
    const explicitPersonId = String(r[18] || '').trim();
    const personId = explicitPersonId || generateCanonicalPersonId(rawName, manualSplitKey);

    const username = String(r[13] || '').trim().toLowerCase();
    const nganh = String(r[1] || '').trim() || 'Chiên';
    const active = String(r[2]).toUpperCase() === 'TRUE';
    const email = String(r[3] || '').trim();
    const busyFixed = String(r[4] || '').trim();
    const busyDates = String(r[5] || '').trim();
    const canWeekday = String(r[6]).toUpperCase() !== 'FALSE';
    const roleTitle = String(r[7] || 'Dự trưởng').trim();
    const baptismalName = String(r[9] || '').trim();
    const capBac = String(r[10] || 'Dự trưởng').trim();
    const status = String(r[11] || 'Tốt').trim() || 'Tốt';
    const promotionNotes = String(r[12] || '').trim();
    const avatarUrl = String(r[14] || '').trim();
    const phone = String(r[15] || '').trim();
    const diligenceScore = r[16] !== undefined && r[16] !== '' ? Number(r[16]) : 90;
    const totalDuesPaid = r[17] !== undefined && r[17] !== '' ? Number(r[17]) : 0;
    const feastDay = String(r[19] || '').trim();
    const birthDate = String(r[20] || '').trim();
    const promiseDate = String(r[21] || '').trim();
    const catechismClass = String(r[22] || '').trim();
    const activityStatus = String(r[23] || '').trim() || (status === 'Tạm ngưng' ? 'Tạm nghỉ có phép' : 'Đang phục vụ');
    const explicitExempt = String(r[24] || '').toUpperCase() === 'TRUE';
    const gender = String(getCellByHeader(r, dsHeaderMap, 'Gioi_Tinh', 26) || '').trim();
    const address = String(getCellByHeader(r, dsHeaderMap, 'Dia_Chi', 27) || '').trim();
    const emergencyPhone = String(
      getCellByHeader(r, dsHeaderMap, 'SDT_Phu_Huynh_Khan_Cap', 28) || ''
    ).trim();
    const emergencyContactName = String(
      getCellByHeader(r, dsHeaderMap, 'Ten_Lien_He_Khan_Cap', 29) || ''
    ).trim();
    const trainingLevel = String(
      getCellByHeader(r, dsHeaderMap, 'Cap_Bac_Huan_Luyen', 30) || ''
    ).trim();
    const talents = String(
      getCellByHeader(r, dsHeaderMap, 'Nang_Khieu_Phung_Vu', 31) || ''
    ).trim();
    const personalBio = String(
      getCellByHeader(r, dsHeaderMap, 'Ghi_Chu_Ca_Nhan', 32) || ''
    ).trim();
    const clergyExempt = isClergyRoleOrTitle('', roleTitle, capBac);
    const isExempt = explicitExempt || clergyExempt || isTechnicalOnlyName(rawName);

    const master = ensureMaster(personId, cleanName);
    master.linkedDsRowIndices.push(rowIndex);
    if (master.primaryDsRowIndex === null || rawName === cleanName) {
      master.primaryDsRowIndex = rowIndex;
    }

    // Prefer clean name without "(AD)" suffix as canonical display name
    if (rawName === cleanName) {
      master.canonicalName = cleanName;
    }

    if (!master.linkedDisplayNames.includes(rawName)) {
      master.linkedDisplayNames.push(rawName);
    }
    if (username && !master.linkedUsernames.includes(username)) {
      master.linkedUsernames.push(username);
      if (!master.primaryUsername || username !== 'admin') {
        master.primaryUsername = username;
      }
    }

    if (isRealBranch(nganh) && (!isRealBranch(master.nganh) || rawName === cleanName)) {
      master.nganh = nganh;
    } else if (!master.nganh) {
      master.nganh = nganh;
    }

    if (!master.baptismalName && baptismalName) master.baptismalName = baptismalName;
    if (!master.email && email) master.email = email;
    if (!master.phone && phone) master.phone = phone;
    if (!master.avatarUrl && avatarUrl) master.avatarUrl = avatarUrl;
    if (!master.feastDay && feastDay) master.feastDay = feastDay;
    if (!master.birthDate && birthDate) master.birthDate = birthDate;
    if (!master.promiseDate && promiseDate) master.promiseDate = promiseDate;
    if (!master.catechismClass && catechismClass) master.catechismClass = catechismClass;
    if (activityStatus && activityStatus !== 'Đang phục vụ') master.activityStatus = activityStatus;
    if (!master.gender && gender) master.gender = gender;
    if (!master.address && address) master.address = address;
    if (!master.emergencyPhone && emergencyPhone) master.emergencyPhone = emergencyPhone;
    if (!master.emergencyContactName && emergencyContactName) master.emergencyContactName = emergencyContactName;
    if (!master.trainingLevel && trainingLevel) master.trainingLevel = trainingLevel;
    if (!master.talents && talents) master.talents = talents;
    if (!master.personalBio && personalBio) master.personalBio = personalBio;
    if (!master.busyFixed && busyFixed) master.busyFixed = busyFixed;
    if (!master.busyDates && busyDates) master.busyDates = busyDates;
    if (!canWeekday) master.canWeekday = false;
    if (active) master.active = true;
    if (isExempt) master.isExemptSystemAccount = true;
    if (capBac && (capBac !== 'Dự trưởng' || !master.capBac)) master.capBac = capBac;
    if (roleTitle && (!normalizeCompare(roleTitle).includes('admin he thong') || !master.roleTitle)) {
      master.roleTitle = roleTitle;
    }
    if (promotionNotes && !master.promotionNotes) master.promotionNotes = promotionNotes;
    master.status = status;
    master.diligenceScore = diligenceScore;
    master.totalDuesPaid = Math.max(master.totalDuesPaid, totalDuesPaid);

    accountRefs.push({
      source: 'DANH_SACH',
      rowIndex,
      username,
      displayName: rawName,
      role: '',
      nganh,
      roleTitle,
      active,
      personId,
      manualSplitKey,
      isExemptSystemAccount: isExempt,
    });
  });

  // Pass 2: TAI_KHOAN (link roles & standalone accounts like admin / thuquy / tuyenuy)
  tkRows.forEach((r, idx) => {
    const rowIndex = idx + 2;
    const username = String(r[0] || '').trim().toLowerCase();
    const rawName = String(r[2] || '').trim();
    const role = String(r[3] || 'MEMBER').trim().toUpperCase();
    const nganh = String(r[4] || 'Tất cả').trim();
    const statusTk = String(
      getCellByHeader(r, tkHeaderMap, 'Trang_Thai_TK', 11) || ''
    )
      .trim()
      .toUpperCase();
    const active = String(r[5]).toUpperCase() === 'TRUE' && statusTk !== 'LOCKED';
    const note = String(r[6] || '').trim();
    const explicitPersonId = String(r[7] || '').trim();
    const explicitExempt = String(r[8] || '').toUpperCase() === 'TRUE';

    if (!username && !rawName) return;

    const cleanName = stripRoleTagsFromName(rawName) || rawName || username;
    let personId = explicitPersonId;

    if (!personId) {
      // Check if an existing Master matches this username or normalized Saint+FullName (unless split exists)
      const byUser = username ? Array.from(byPersonId.values()).find((m) => m.linkedUsernames.includes(username)) : undefined;
      if (byUser) {
        personId = byUser.personId;
      } else {
        const normClean = normalizeSaintAndFullName(cleanName);
        const sameNameMasters = Array.from(byPersonId.values()).filter(
          (m) => normalizeSaintAndFullName(m.canonicalName) === normClean
        );
        personId = sameNameMasters.length === 1
          ? sameNameMasters[0].personId
          : generateCanonicalPersonId(cleanName);
      }
    }

    const clergyExempt = isClergyRoleOrTitle(role, note, note);
    const isExempt = explicitExempt || clergyExempt || isTechnicalOnlyName(cleanName);

    const master = ensureMaster(personId, cleanName, {
      nganh,
      capBac: role === 'ADMIN' ? 'Huynh trưởng' : role === 'HT_DONG_HANH' ? 'Huynh trưởng Đồng hành' : 'Dự trưởng',
      roleTitle: note,
      isExemptSystemAccount: isExempt,
      active,
    });

    master.linkedTkRowIndices.push(rowIndex);
    if (username && !master.linkedUsernames.includes(username)) {
      master.linkedUsernames.push(username);
      if (!master.primaryUsername) master.primaryUsername = username;
    }
    if (rawName && !master.linkedDisplayNames.includes(rawName)) {
      master.linkedDisplayNames.push(rawName);
    }
    if (role && !master.roles.includes(role)) {
      master.roles.push(role);
    }
    if (isExempt) master.isExemptSystemAccount = true;
    if (isRealBranch(nganh) && !isRealBranch(master.nganh)) {
      master.nganh = nganh;
    }

    accountRefs.push({
      source: 'TAI_KHOAN',
      rowIndex,
      username,
      displayName: rawName,
      role,
      nganh,
      roleTitle: note,
      active,
      personId,
      manualSplitKey: '',
      isExemptSystemAccount: isExempt,
    });
  });

  const masters = Array.from(byPersonId.values());
  masters.forEach((m) => {
    m.linkedUsernames.forEach((u) => {
      if (u) byUsername.set(u.toLowerCase(), m);
    });
    m.linkedDisplayNames.forEach((d) => {
      if (d) {
        byExactName.set(normalizeCompare(d), m);
        const cleanNorm = normalizeSaintAndFullName(d);
        if (cleanNorm && !byNormalizedName.has(cleanNorm)) {
          byNormalizedName.set(cleanNorm, m);
        }
      }
    });
    const canonicalNorm = normalizeSaintAndFullName(m.canonicalName);
    if (canonicalNorm) {
      byNormalizedName.set(canonicalNorm, m);
    }
  });

  return {
    masters,
    byPersonId,
    byUsername,
    byNormalizedName,
    byExactName,
    accountRefs,
  };
}

export function resolveMasterPerson(
  directory: PersonDirectory,
  identifier: unknown,
  explicitPersonId?: unknown
): MasterPerson | undefined {
  const pid = String(explicitPersonId ?? '').trim();
  if (pid && directory.byPersonId.has(pid)) {
    return directory.byPersonId.get(pid);
  }
  const raw = String(identifier ?? '').trim();
  if (!raw) return undefined;

  const lower = raw.toLowerCase();
  if (directory.byUsername.has(lower)) return directory.byUsername.get(lower);

  const exactNorm = normalizeCompare(raw);
  if (directory.byExactName.has(exactNorm)) return directory.byExactName.get(exactNorm);

  const saintNorm = normalizeSaintAndFullName(raw);
  if (directory.byNormalizedName.has(saintNorm)) return directory.byNormalizedName.get(saintNorm);

  return undefined;
}

export function resolvePersonId(
  directory: PersonDirectory,
  identifier: unknown,
  explicitPersonId?: unknown
): string {
  const explicit = String(explicitPersonId ?? '').trim();
  if (explicit) return explicit;
  const master = resolveMasterPerson(directory, identifier);
  if (master) return master.personId;
  return generateCanonicalPersonId(identifier);
}
