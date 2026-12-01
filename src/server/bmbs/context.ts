import { after, type NextResponse } from 'next/server';
import {
  getAllSheetsData,
  type CellValue,
  type SheetName,
} from '@/src/lib/googleSheets';
import {
  buildPersonDirectory,
  type PersonDirectory,
} from '@/src/lib/identity';
import {
  resolveVerifiedActor,
  type VerifiedActor,
} from '@/src/lib/rbac';
import { sendTnttEmail } from '@/src/lib/mailer';
import {
  parseSystemConfig,
  recomputeStatsAndSyncSheets,
  type SystemConfig,
} from '@/src/lib/domainEngine';

export function todayVN(): string {
  return new Date().toLocaleDateString('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
  });
}

export const CHI_DOAN_MAP: Record<string, string> = {
  Chiên: 'Chiên 1',
  Ấu: 'Ấu 1',
  Thiếu: 'Thiếu 1',
  Nghĩa: 'Nghĩa 1',
  Hiệp: 'Hiệp 1',
};

export interface BmbsRequestContext {
  request: Request;
  fn: string;
  args: any[];
  allData: Record<SheetName, CellValue[][]>;
  directory: PersonDirectory;
  sysConfig: SystemConfig;
  getActor: (fallbackIds?: unknown[]) => VerifiedActor | null;
}

export type BmbsHandler = (ctx: BmbsRequestContext) => Promise<NextResponse>;

export async function parseBmbsPostBody(request: Request): Promise<{ fn: string; args: any[] }> {
  const body = await request.json();
  const fn: string = body.functionName || body.action || '';
  const args: any[] = Array.isArray(body.args)
    ? body.args
    : body.payload
      ? [body.payload]
      : [];
  return { fn, args };
}

export async function buildBmbsContext(
  request: Request,
  fn: string,
  args: any[]
): Promise<BmbsRequestContext> {
  const allData = await getAllSheetsData();
  const directory = buildPersonDirectory(allData.DANH_SACH || [], allData.TAI_KHOAN || []);
  const sysConfig = parseSystemConfig(allData.SYSTEM_CONFIG || []);

  const getActor = (fallbackIds: unknown[] = []) =>
    resolveVerifiedActor(request, allData.TAI_KHOAN || [], directory, fallbackIds);

  return {
    request,
    fn,
    args,
    allData,
    directory,
    sysConfig,
    getActor,
  };
}

export async function refreshAndRecomputeStats(
  sysConfig: SystemConfig,
  reparseConfig = false
): Promise<{
  refreshed: Record<SheetName, CellValue[][]>;
  refreshedDir: PersonDirectory;
  effectiveConfig: SystemConfig;
}> {
  const refreshed = await getAllSheetsData();
  const effectiveConfig = reparseConfig
    ? parseSystemConfig(refreshed.SYSTEM_CONFIG || [])
    : sysConfig;
  const refreshedDir = buildPersonDirectory(
    refreshed.DANH_SACH || [],
    refreshed.TAI_KHOAN || []
  );
  await recomputeStatsAndSyncSheets(refreshed, refreshedDir, effectiveConfig);
  return { refreshed, refreshedDir, effectiveConfig };
}

export function scheduleBackgroundEmail(
  params: Parameters<typeof sendTnttEmail>[0],
  tag: string
): void {
  const runTask = async () => {
    try {
      const res = await sendTnttEmail(params);
      if (!res.sent) {
        console.warn(`[BMBS Email:${tag}] skipped/failed:`, res.reason);
      }
    } catch (err) {
      console.error(`[BMBS Email:${tag}] unexpected error:`, err);
    }
  };

  try {
    after(runTask);
  } catch {
    void runTask();
  }
}
