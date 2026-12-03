import crypto from 'crypto';
import {
  buildHeaderIndexMap,
  getCellByHeader,
  type CellValue,
} from './googleSheets';
import {
  normalizeCompare,
  resolveMasterPerson,
  type MasterPerson,
  type PersonDirectory,
} from './identity';

export type TnttRole =
  | 'SUPER_ADMIN'
  | 'ADMIN'
  | 'TUYEN_UY'
  | 'TRO_UY'
  | 'BAN_DIEU_HANH'
  | 'THU_KY'
  | 'THU_QUY'
  | 'TRUONG_NGANH'
  | 'KY_LUAT'
  | 'HT_DONG_HANH'
  | 'THANH_VIEN'
  | 'MEMBER';

export const ALL_CUSTOM_PERMISSIONS = [
  'PERM_SCHEDULE',
  'PERM_DISCIPLINE',
  'PERM_TREASURY',
  'PERM_APPROVE_LEAVE',
  'PERM_KHSH_TRAINING',
  'PERM_DOCUMENTS',
  'PERM_PROFILES',
] as const;

export type CustomPermissionCode = (typeof ALL_CUSTOM_PERMISSIONS)[number];

const VALID_CUSTOM_PERM_SET = new Set<string>(ALL_CUSTOM_PERMISSIONS);

export function parseCustomPermissions(raw: unknown): CustomPermissionCode[] {
  if (Array.isArray(raw)) {
    const out = new Set<CustomPermissionCode>();
    raw.forEach((item) => {
      const code = String(item ?? '').trim().toUpperCase();
      if (VALID_CUSTOM_PERM_SET.has(code)) out.add(code as CustomPermissionCode);
    });
    return Array.from(out);
  }
  const str = String(raw ?? '').trim();
  if (!str) return [];
  if (str.startsWith('[')) {
    try {
      const parsed = JSON.parse(str);
      if (Array.isArray(parsed)) return parseCustomPermissions(parsed);
    } catch {
      // Fallback to delimited parsing
    }
  }
  const out = new Set<CustomPermissionCode>();
  str
    .split(/[,;|]+/)
    .map((s) => s.trim().toUpperCase())
    .filter(Boolean)
    .forEach((code) => {
      if (VALID_CUSTOM_PERM_SET.has(code)) out.add(code as CustomPermissionCode);
    });
  return Array.from(out);
}

export function parseScopeBranches(
  rawScope: unknown,
  fallbackNganh: unknown
): { scopeBranches: string[]; hasAllBranchScope: boolean } {
  const tokens = String(rawScope ?? '')
    .split(/[,;|]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const effectiveTokens =
    tokens.length > 0
      ? tokens
      : String(fallbackNganh ?? '')
          .split(/[,;|]+/)
          .map((s) => s.trim())
          .filter(Boolean);

  let hasAllBranchScope = false;
  const branches: string[] = [];
  effectiveTokens.forEach((tok) => {
    const norm = normalizeCompare(tok);
    if (norm === 'all' || norm === 'tat ca' || norm === 'toan doan' || norm === 'toan xu doan') {
      hasAllBranchScope = true;
    } else if (!branches.includes(tok)) {
      branches.push(tok);
    }
  });
  return { scopeBranches: branches, hasAllBranchScope };
}

export interface VerifiedActor {
  username: string;
  fullName: string;
  personId: string;
  role: TnttRole;
  roles: string[];
  nganh: string;
  roleTitle: string;
  isAdmin: boolean;
  isClergy: boolean;
  isBdh: boolean;
  isSupervisor: boolean;
  isSecretary: boolean;
  isTreasurer: boolean;
  isBranchLeader: boolean;
  isDisciplineOfficer: boolean;
  isAccompanyingLeader: boolean;
  customPermissions: CustomPermissionCode[];
  scopeBranches: string[];
  hasAllBranchScope: boolean;
  accountStatus: 'ACTIVE' | 'LOCKED';
  master?: MasterPerson;
}

const SESSION_SECRET =
  process.env.GOOGLE_PRIVATE_KEY || process.env.SPREADSHEET_ID || 'bmbs-tntt-ben-sieu-secret';

const DEFAULT_SESSION_TOKEN_TTL_DAYS = 30;

export function getSessionTokenTtlMs(): number {
  const rawDays = Number(process.env.SESSION_TOKEN_TTL_DAYS);
  const days =
    Number.isFinite(rawDays) && rawDays > 0 ? rawDays : DEFAULT_SESSION_TOKEN_TTL_DAYS;
  return Math.floor(days * 24 * 60 * 60 * 1000);
}

export function isLegacyHeaderAuthAllowed(): boolean {
  return String(process.env.ALLOW_LEGACY_HEADER_AUTH || '').trim().toLowerCase() === 'true';
}

export function signSessionToken(payload: {
  username: string;
  fullName: string;
  personId: string;
  role: string;
}): string {
  const now = Date.now();
  const data = Buffer.from(
    JSON.stringify({
      ...payload,
      iat: now,
      exp: now + getSessionTokenTtlMs(),
    }),
    'utf8'
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(data)
    .digest('base64url');
  return `${data}.${sig}`;
}

export function verifySessionToken(
  token: string | null | undefined
): { username: string; fullName: string; personId: string; role: string } | null {
  if (!token) return null;
  const parts = token.trim().split('.');
  if (parts.length !== 2) return null;
  const [data, sig] = parts;
  if (!data || !sig) return null;

  const expected = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(data)
    .digest('base64url');
  if (sig.length !== expected.length) return null;
  if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;

  try {
    const parsed = JSON.parse(Buffer.from(data, 'base64url').toString('utf8')) as {
      username?: string;
      fullName?: string;
      personId?: string;
      role?: string;
      iat?: unknown;
      exp?: unknown;
    };
    const now = Date.now();
    if (typeof parsed.exp === 'number') {
      if (now > parsed.exp) return null;
    } else if (typeof parsed.iat === 'number') {
      // Tương thích ngược cho token v3.0.0 đã phát hành (chỉ có iat, chưa có exp) trong thời hạn TTL
      if (now - parsed.iat > getSessionTokenTtlMs()) return null;
    }

    return {
      username: String(parsed.username || ''),
      fullName: String(parsed.fullName || ''),
      personId: String(parsed.personId || ''),
      role: String(parsed.role || 'MEMBER'),
    };
  } catch {
    return null;
  }
}

export function inferRoleFromTitle(rawRole: string, roleTitle: string, capBac: string): TnttRole {
  const r = String(rawRole || '').trim().toUpperCase();
  const titleNorm = normalizeCompare(roleTitle);
  const capNorm = normalizeCompare(capBac);

  if (
    r === 'ADMIN' ||
    r === 'SUPER_ADMIN' ||
    titleNorm.includes('system admin') ||
    titleNorm.includes('admin he thong')
  ) {
    return 'ADMIN';
  }
  if (r === 'TUYEN_UY' || titleNorm.includes('tuyen uy')) return 'TUYEN_UY';
  if (r === 'TRO_UY' || titleNorm.includes('tro uy')) return 'TRO_UY';
  if (
    r === 'BAN_DIEU_HANH' ||
    r === 'BĐH' ||
    titleNorm.includes('doan truong') ||
    titleNorm.includes('doan pho') ||
    titleNorm.includes('dieu hanh') ||
    titleNorm.includes('dieu phoi') ||
    titleNorm.includes('ban dieu hanh')
  ) {
    return 'BAN_DIEU_HANH';
  }
  if (r === 'THU_KY' || (titleNorm.includes('thu ky') && !titleNorm.includes('thu quy'))) {
    return 'THU_KY';
  }
  if (r === 'THU_QUY' || titleNorm.includes('thu quy') || titleNorm.includes('thu ky')) {
    return 'THU_QUY';
  }
  if (r === 'KY_LUAT' || titleNorm.includes('ky luat')) return 'KY_LUAT';
  if (
    r === 'TRUONG_NGANH' ||
    titleNorm.includes('truong nganh') ||
    titleNorm.includes('truong nhom') ||
    titleNorm.includes('phan doan truong')
  ) {
    return 'TRUONG_NGANH';
  }
  if (r === 'HT_DONG_HANH' || capNorm.includes('dong hanh')) return 'HT_DONG_HANH';
  return 'MEMBER';
}

export function buildActorFromMasterOrRows(
  username: string,
  fullName: string,
  tkRowsWithHeader: CellValue[][],
  directory: PersonDirectory
): VerifiedActor | null {
  const uClean = String(username || '').trim().toLowerCase();
  const fNorm = normalizeCompare(fullName);
  const tkHeaderMap = buildHeaderIndexMap(tkRowsWithHeader);
  const tkRows = (tkRowsWithHeader || []).slice(1);

  const matchedTk = tkRows.find((r) => {
    const tkU = String(r[0] || '').trim().toLowerCase();
    const tkF = normalizeCompare(r[2]);
    return (uClean && tkU === uClean) || (fNorm && tkF === fNorm);
  });

  if (matchedTk) {
    const tkStatus = String(
      getCellByHeader(matchedTk, tkHeaderMap, 'Trang_Thai_TK', 11) || ''
    )
      .trim()
      .toUpperCase();
    const isEnabled = String(matchedTk[5]).toUpperCase() === 'TRUE' && tkStatus !== 'LOCKED';
    if (!isEnabled) return null;
  }

  const master =
    resolveMasterPerson(directory, uClean || fullName) || resolveMasterPerson(directory, fullName);
  if (!matchedTk && !master) return null;

  const tkRole = matchedTk ? String(matchedTk[3] || '').trim() : '';
  const tkNganh = matchedTk ? String(matchedTk[4] || '').trim() : '';
  const tkNote = matchedTk ? String(matchedTk[6] || '').trim() : '';
  const rawScope = matchedTk
    ? getCellByHeader(matchedTk, tkHeaderMap, 'Pham_Vi_Nganh', 9)
    : '';
  const rawPerms = matchedTk
    ? getCellByHeader(matchedTk, tkHeaderMap, 'Quyen_Bo_Sung', 10)
    : '';

  const resolvedName = master?.canonicalName || (matchedTk ? String(matchedTk[2] || '').trim() : fullName);
  const roleTitle = master?.roleTitle || tkNote || 'Trưởng';
  const capBac = master?.capBac || 'Dự trưởng';
  const primaryRole = inferRoleFromTitle(tkRole || master?.roles?.[0] || '', roleTitle, capBac);

  const allRoles = new Set<string>([primaryRole, ...(master?.roles || [])]);
  if (tkRole) allRoles.add(tkRole.toUpperCase());

  const isAdmin =
    allRoles.has('ADMIN') ||
    allRoles.has('SUPER_ADMIN') ||
    normalizeCompare(resolvedName) === 'phero nguyen thien chi';
  const isClergy = allRoles.has('TUYEN_UY') || allRoles.has('TRO_UY');
  const isSupervisor =
    normalizeCompare(resolvedName).includes('maria huynh thi ngoc linh') ||
    normalizeCompare(roleTitle).includes('dieu hanh') ||
    normalizeCompare(roleTitle).includes('dieu phoi');
  const isBdh = allRoles.has('BAN_DIEU_HANH') || isSupervisor;
  const isSecretary =
    allRoles.has('THU_KY') || normalizeCompare(roleTitle).includes('thu ky');
  const isTreasurer =
    allRoles.has('THU_QUY') ||
    normalizeCompare(roleTitle).includes('thu quy') ||
    normalizeCompare(roleTitle).includes('thu ky');
  const isBranchLeader = allRoles.has('TRUONG_NGANH');
  const isDisciplineOfficer = allRoles.has('KY_LUAT');
  const isAccompanyingLeader = primaryRole === 'HT_DONG_HANH';

  const customPermissions = parseCustomPermissions(rawPerms);
  const { scopeBranches, hasAllBranchScope } = parseScopeBranches(
    rawScope,
    tkNganh || master?.nganh || 'Chiên'
  );

  return {
    username: uClean || master?.primaryUsername || '',
    fullName: resolvedName,
    personId: master?.personId || '',
    role: isAdmin ? 'ADMIN' : primaryRole,
    roles: Array.from(allRoles),
    nganh: master?.nganh || (tkNganh && tkNganh !== 'Tất cả' ? tkNganh : scopeBranches[0]) || 'Chiên',
    roleTitle,
    isAdmin,
    isClergy,
    isBdh,
    isSupervisor,
    isSecretary,
    isTreasurer,
    isBranchLeader,
    isDisciplineOfficer,
    isAccompanyingLeader,
    customPermissions,
    scopeBranches,
    hasAllBranchScope: isAdmin || isBdh || hasAllBranchScope,
    accountStatus: 'ACTIVE',
    master,
  };
}

export function resolveVerifiedActor(
  request: Request,
  tkRowsWithHeader: CellValue[][],
  directory: PersonDirectory,
  _candidateIdentifiers: unknown[] = []
): VerifiedActor | null {
  const rawToken = request.headers.get('x-bmbs-token')?.trim();
  if (rawToken) {
    const verified = verifySessionToken(rawToken);
    if (!verified) {
      // Tuyệt đối không fallback khi client gửi token sai hoặc hết hạn
      return null;
    }
    return buildActorFromMasterOrRows(
      verified.username,
      verified.fullName,
      tkRowsWithHeader,
      directory
    );
  }

  // Mặc định ALLOW_LEGACY_HEADER_AUTH=false: bắt buộc phải có X-BMBS-Token hợp lệ
  if (!isLegacyHeaderAuthAllowed()) {
    return null;
  }

  const rawHeaderUser = request.headers.get('x-bmbs-user')?.trim();
  if (rawHeaderUser) {
    let decodedUser = rawHeaderUser;
    try {
      decodedUser = decodeURIComponent(rawHeaderUser);
    } catch {
      decodedUser = rawHeaderUser;
    }
    return buildActorFromMasterOrRows(decodedUser, decodedUser, tkRowsWithHeader, directory);
  }

  return null;
}

function hasPerm(a: VerifiedActor | null, code: CustomPermissionCode): boolean {
  return Boolean(a?.customPermissions?.includes(code));
}

function matchesActorBranch(a: VerifiedActor | null, branch: string): boolean {
  if (!a) return false;
  if (a.isAdmin || a.isBdh || a.hasAllBranchScope) return true;
  const normBranch = normalizeCompare(branch);
  if (!normBranch || normBranch === 'all' || normBranch === 'tat ca' || normBranch === 'toan doan') {
    return false;
  }
  if (normalizeCompare(a.nganh) === normBranch) return true;
  return a.scopeBranches.some((b) => normalizeCompare(b) === normBranch);
}

export const RBAC = {
  canSuperAdmin: (a: VerifiedActor | null) => Boolean(a?.isAdmin),
  canManagePermissions: (a: VerifiedActor | null) => Boolean(a?.isAdmin),
  canAccessBranch: (a: VerifiedActor | null, branch: string) => matchesActorBranch(a, branch),
  canManageDiscipline: (a: VerifiedActor | null) =>
    Boolean(a && (a.isAdmin || a.isBdh || a.isDisciplineOfficer || hasPerm(a, 'PERM_DISCIPLINE'))),
  canEditOrUndoDiscipline: (a: VerifiedActor | null) => Boolean(a?.isAdmin),
  canManageKHSH: (a: VerifiedActor | null) =>
    Boolean(a && (a.isAdmin || a.isBdh || a.isBranchLeader || hasPerm(a, 'PERM_KHSH_TRAINING'))),
  canApproveKHSH: (a: VerifiedActor | null) =>
    Boolean(a && (a.isAdmin || a.isBdh || a.isClergy)),
  canManageSchedule: (a: VerifiedActor | null) =>
    Boolean(a && (a.isAdmin || a.isBdh || a.isBranchLeader || hasPerm(a, 'PERM_SCHEDULE'))),
  canManageAllScheduleBranches: (a: VerifiedActor | null) =>
    Boolean(a && (a.isAdmin || a.isBdh || (a.hasAllBranchScope && hasPerm(a, 'PERM_SCHEDULE')))),
  canManageProfiles: (a: VerifiedActor | null) =>
    Boolean(a && (a.isAdmin || a.isBdh || a.isBranchLeader || hasPerm(a, 'PERM_PROFILES'))),
  canManageTreasury: (a: VerifiedActor | null) =>
    Boolean(a && (a.isAdmin || a.isBdh || a.isTreasurer || a.isBranchLeader || hasPerm(a, 'PERM_TREASURY'))),
  canManageAllTreasuryBranches: (a: VerifiedActor | null) =>
    Boolean(
      a &&
        (a.isAdmin ||
          a.isBdh ||
          a.isTreasurer ||
          a.nganh === 'Tất cả' ||
          (a.hasAllBranchScope && hasPerm(a, 'PERM_TREASURY')))
    ),
  canApproveLeave: (a: VerifiedActor | null, branch: string) =>
    Boolean(
      a &&
        (a.isAdmin ||
          a.isBdh ||
          ((a.isBranchLeader || hasPerm(a, 'PERM_APPROVE_LEAVE')) && matchesActorBranch(a, branch)))
    ),
  canManageTraining: (a: VerifiedActor | null) =>
    Boolean(a && (a.isAdmin || a.isBdh || a.isBranchLeader || hasPerm(a, 'PERM_KHSH_TRAINING'))),
  canManageDocuments: (a: VerifiedActor | null) =>
    Boolean(
      a &&
        (a.isAdmin ||
          a.isBdh ||
          a.isSecretary ||
          a.isTreasurer ||
          a.isBranchLeader ||
          a.isClergy ||
          hasPerm(a, 'PERM_DOCUMENTS'))
    ),
  canApproveDocuments: (a: VerifiedActor | null) =>
    Boolean(a && (a.isAdmin || a.isBdh || a.isClergy)),
  canPostAnnouncement: (a: VerifiedActor | null) =>
    Boolean(a && (a.isAdmin || a.isBdh || a.isClergy || a.isSecretary || a.isBranchLeader)),
  canViewUnitReports: (a: VerifiedActor | null) =>
    Boolean(
      a &&
        (a.isAdmin ||
          a.isBdh ||
          a.isClergy ||
          a.isTreasurer ||
          a.isSecretary ||
          a.isBranchLeader ||
          hasPerm(a, 'PERM_DOCUMENTS') ||
          hasPerm(a, 'PERM_TREASURY'))
    ),
};

export function buildActorPermissionFlags(actor: VerifiedActor | null) {
  return {
    role: actor?.role || 'MEMBER',
    roles: actor?.roles || ['MEMBER'],
    nganh: actor?.nganh || 'Chiên',
    scopeBranches: actor?.scopeBranches || [],
    hasAllBranchScope: Boolean(actor?.hasAllBranchScope),
    customPermissions: actor?.customPermissions || [],
    isAdmin: Boolean(actor?.isAdmin),
    isClergy: Boolean(actor?.isClergy),
    isBdh: Boolean(actor?.isBdh),
    isSupervisor: Boolean(actor?.isSupervisor),
    isSecretary: Boolean(actor?.isSecretary),
    isTreasurer: Boolean(actor?.isTreasurer),
    isBranchLeader: Boolean(actor?.isBranchLeader),
    canManagePermissions: RBAC.canManagePermissions(actor),
    canManageDiscipline: RBAC.canManageDiscipline(actor),
    canEditOrUndoDiscipline: RBAC.canEditOrUndoDiscipline(actor),
    canManageKHSH: RBAC.canManageKHSH(actor),
    canApproveKHSH: RBAC.canApproveKHSH(actor),
    canManageSchedule: RBAC.canManageSchedule(actor),
    canManageAllScheduleBranches: RBAC.canManageAllScheduleBranches(actor),
    canManageProfiles: RBAC.canManageProfiles(actor),
    canManageTreasury: RBAC.canManageTreasury(actor),
    canManageAllTreasuryBranches: RBAC.canManageAllTreasuryBranches(actor),
    canManageTraining: RBAC.canManageTraining(actor),
    canManageDocuments: RBAC.canManageDocuments(actor),
    canApproveDocuments: RBAC.canApproveDocuments(actor),
    canPostAnnouncement: RBAC.canPostAnnouncement(actor),
    canViewUnitReports: RBAC.canViewUnitReports(actor),
    canSubmitShiftSwap: !actor?.isAccompanyingLeader && !actor?.isClergy,
  };
}
