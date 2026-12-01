import crypto from 'crypto';
import type { CellValue } from './googleSheets';
import {
  normalizeCompare,
  resolveMasterPerson,
  type MasterPerson,
  type PersonDirectory,
} from './identity';

export type TnttRole =
  | 'ADMIN'
  | 'TUYEN_UY'
  | 'TRO_UY'
  | 'BAN_DIEU_HANH'
  | 'THU_QUY'
  | 'TRUONG_NGANH'
  | 'KY_LUAT'
  | 'HT_DONG_HANH'
  | 'MEMBER';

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
  isTreasurer: boolean;
  isBranchLeader: boolean;
  isDisciplineOfficer: boolean;
  isAccompanyingLeader: boolean;
  master?: MasterPerson;
}

const SESSION_SECRET =
  process.env.GOOGLE_PRIVATE_KEY || process.env.SPREADSHEET_ID || 'bmbs-tntt-ben-sieu-secret';

export function signSessionToken(payload: {
  username: string;
  fullName: string;
  personId: string;
  role: string;
}): string {
  const data = Buffer.from(
    JSON.stringify({ ...payload, iat: Date.now() }),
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
  if (!token || !token.includes('.')) return null;
  const [data, sig] = token.split('.');
  if (!data || !sig) return null;
  const expected = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(data)
    .digest('base64url');
  if (sig.length !== expected.length) return null;
  if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  try {
    return JSON.parse(Buffer.from(data, 'base64url').toString('utf8'));
  } catch {
    return null;
  }
}

export function inferRoleFromTitle(rawRole: string, roleTitle: string, capBac: string): TnttRole {
  const r = String(rawRole || '').trim().toUpperCase();
  const titleNorm = normalizeCompare(roleTitle);
  const capNorm = normalizeCompare(capBac);

  if (r === 'ADMIN' || titleNorm.includes('system admin') || titleNorm.includes('admin he thong')) {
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
  const tkRows = (tkRowsWithHeader || []).slice(1);

  const matchedTk = tkRows.find((r) => {
    const active = String(r[5]).toUpperCase() === 'TRUE';
    if (!active) return false;
    const tkU = String(r[0] || '').trim().toLowerCase();
    const tkF = normalizeCompare(r[2]);
    return (uClean && tkU === uClean) || (fNorm && tkF === fNorm);
  });

  const master = resolveMasterPerson(directory, uClean || fullName) || resolveMasterPerson(directory, fullName);
  if (!matchedTk && !master) return null;

  const tkRole = matchedTk ? String(matchedTk[3] || '').trim() : '';
  const tkNganh = matchedTk ? String(matchedTk[4] || '').trim() : '';
  const tkNote = matchedTk ? String(matchedTk[6] || '').trim() : '';
  const resolvedName = master?.canonicalName || (matchedTk ? String(matchedTk[2] || '').trim() : fullName);
  const roleTitle = master?.roleTitle || tkNote || 'Trưởng';
  const capBac = master?.capBac || 'Dự trưởng';
  const primaryRole = inferRoleFromTitle(tkRole || master?.roles?.[0] || '', roleTitle, capBac);

  const allRoles = new Set<string>([primaryRole, ...(master?.roles || [])]);
  if (tkRole) allRoles.add(tkRole.toUpperCase());

  const isAdmin = allRoles.has('ADMIN') || normalizeCompare(resolvedName) === 'phero nguyen thien chi';
  const isClergy = allRoles.has('TUYEN_UY') || allRoles.has('TRO_UY');
  const isSupervisor =
    normalizeCompare(resolvedName).includes('maria huynh thi ngoc linh') ||
    normalizeCompare(roleTitle).includes('dieu hanh') ||
    normalizeCompare(roleTitle).includes('dieu phoi');
  const isBdh = allRoles.has('BAN_DIEU_HANH') || isSupervisor;
  const isTreasurer = allRoles.has('THU_QUY') || normalizeCompare(roleTitle).includes('thu quy') || normalizeCompare(roleTitle).includes('thu ky');
  const isBranchLeader = allRoles.has('TRUONG_NGANH');
  const isDisciplineOfficer = allRoles.has('KY_LUAT');
  const isAccompanyingLeader = primaryRole === 'HT_DONG_HANH';

  return {
    username: uClean || master?.primaryUsername || '',
    fullName: resolvedName,
    personId: master?.personId || '',
    role: isAdmin ? 'ADMIN' : primaryRole,
    roles: Array.from(allRoles),
    nganh: master?.nganh || tkNganh || 'Chiên',
    roleTitle,
    isAdmin,
    isClergy,
    isBdh,
    isSupervisor,
    isTreasurer,
    isBranchLeader,
    isDisciplineOfficer,
    isAccompanyingLeader,
    master,
  };
}

export function resolveVerifiedActor(
  request: Request,
  tkRowsWithHeader: CellValue[][],
  directory: PersonDirectory,
  candidateIdentifiers: unknown[]
): VerifiedActor | null {
  const token = request.headers.get('x-bmbs-token');
  const verified = verifySessionToken(token);
  if (verified) {
    const actor = buildActorFromMasterOrRows(verified.username, verified.fullName, tkRowsWithHeader, directory);
    if (actor) return actor;
  }

  const headerUser = request.headers.get('x-bmbs-user');
  if (headerUser) {
    const actor = buildActorFromMasterOrRows(headerUser, headerUser, tkRowsWithHeader, directory);
    if (actor) return actor;
  }

  for (const id of candidateIdentifiers) {
    const val = String(id ?? '').trim();
    if (!val) continue;
    const actor = buildActorFromMasterOrRows(val, val, tkRowsWithHeader, directory);
    if (actor) return actor;
  }

  return null;
}

export const RBAC = {
  canSuperAdmin: (a: VerifiedActor | null) => Boolean(a?.isAdmin),
  canManageDiscipline: (a: VerifiedActor | null) =>
    Boolean(a && (a.isAdmin || a.isBdh || a.isDisciplineOfficer)),
  canEditOrUndoDiscipline: (a: VerifiedActor | null) => Boolean(a?.isAdmin),
  canManageKHSH: (a: VerifiedActor | null) =>
    Boolean(a && (a.isAdmin || a.isBdh || a.isBranchLeader)),
  canApproveKHSH: (a: VerifiedActor | null) =>
    Boolean(a && (a.isAdmin || a.isBdh || a.isClergy)),
  canManageSchedule: (a: VerifiedActor | null) =>
    Boolean(a && (a.isAdmin || a.isBdh || a.isBranchLeader)),
  canManageAllScheduleBranches: (a: VerifiedActor | null) =>
    Boolean(a && (a.isAdmin || a.isBdh)),
  canManageProfiles: (a: VerifiedActor | null) =>
    Boolean(a && (a.isAdmin || a.isBdh || a.isBranchLeader)),
  canManageTreasury: (a: VerifiedActor | null) =>
    Boolean(a && (a.isAdmin || a.isBdh || a.isTreasurer || a.isBranchLeader)),
  canManageAllTreasuryBranches: (a: VerifiedActor | null) =>
    Boolean(a && (a.isAdmin || a.isBdh || a.isTreasurer || a.nganh === 'Tất cả')),
  canApproveLeave: (a: VerifiedActor | null, branch: string) =>
    Boolean(a && (a.isAdmin || a.isBdh || (a.isBranchLeader && a.nganh === branch))),
  canManageTraining: (a: VerifiedActor | null) =>
    Boolean(a && (a.isAdmin || a.isBdh || a.isBranchLeader)),
  canPostAnnouncement: (a: VerifiedActor | null) =>
    Boolean(a && (a.isAdmin || a.isBdh || a.isClergy || a.isBranchLeader)),
  canViewUnitReports: (a: VerifiedActor | null) =>
    Boolean(a && (a.isAdmin || a.isBdh || a.isClergy || a.isTreasurer || a.isBranchLeader)),
};
