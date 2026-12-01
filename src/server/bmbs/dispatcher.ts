import type { NextResponse } from 'next/server';
import {
  isLegacyHeaderAuthAllowed,
  verifySessionToken,
} from '@/src/lib/rbac';
import {
  buildBmbsContext,
  parseBmbsPostBody,
  type BmbsHandler,
} from './context';
import {
  handleRouteError,
  jsonError,
  jsonUnauthorized,
} from './http';
import {
  handleApiGetAppData,
  handleApiLogin,
  handleHealthCheck,
} from './handlers/authAndBootstrap';
import {
  handleApiGetThongBao,
  handleApiMarkThongBaoRead,
} from './handlers/notifications';
import {
  handleApiExecuteMergeDuplicateDues,
  handleApiLinkOrSplitAccounts,
  handleApiPreviewMergeDuplicateDues,
} from './handlers/identityAndMerge';
import {
  handleApiSuaHoacThuHoiKyLuat,
  handleApiThemKyLuat,
  handleApiThemKyLuatHangLoat,
  handleApiXoaKyLuat,
} from './handlers/discipline';
import {
  handleApiChotThuQuyHangLoat,
  handleApiGhiNhanThuQuy,
  handleApiGuiNhacQuy5k,
  handleApiXoaGiaoDichQuy,
} from './handlers/treasury';
import {
  handleApiDuyetDonXinPhep,
  handleApiGuiDonXinPhep,
  handleApiPhanHoiNhanTrucThay,
} from './handlers/leaveRequests';
import {
  handleApiCapNhatNguoiTruc,
  handleApiCapNhatTrangThaiPhanHoi,
  handleApiChotLichTuApp,
  handleApiDiemDanhCaTruc,
  handleApiGuiEmailTuApp,
  handleApiGuiPhanHoi,
  handleApiTaoLichTuApp,
} from './handlers/scheduleAndFeedback';
import {
  handleApiDuyetHoacXoaKHSH,
  handleApiLuuHoSoHuanLuyen,
  handleApiLuuKHSH,
  handleApiXoaHoSoHuanLuyen,
} from './handlers/khshAndTraining';
import {
  handleApiCapNhatHoSoCaNhanSelfService,
  handleApiCapNhatHoSoVaXetTuyenHua,
  handleApiCapNhatLichBanCaNhan,
  handleApiCapPhatTaiKhoanTuApp,
  handleApiDoiMatKhau,
  handleApiUploadAvatarToDrive,
} from './handlers/profilesAndAccounts';
import {
  handleApiCapNhatCauHinhHeThong,
  handleApiDangThongBaoDoan,
  handleApiKhoaSoHocKyMoi,
  handleApiTaoBanSaoLuuDrive,
  handleApiXacNhanDaDocThongBaoDoan,
} from './handlers/superAdminAndCommunion';

export const BMBS_ACTION_HANDLERS: Record<string, BmbsHandler> = {
  // 1. Đăng nhập & Khởi tạo dữ liệu
  apiLogin: handleApiLogin,
  apiGetAppData: handleApiGetAppData,

  // 2. Thông báo In-App (Bell)
  apiGetThongBao: handleApiGetThongBao,
  apiMarkThongBaoRead: handleApiMarkThongBaoRead,

  // 3. Master Person ID & Hợp nhất Quỹ trùng lặp
  apiLinkOrSplitAccounts: handleApiLinkOrSplitAccounts,
  apiPreviewMergeDuplicateDues: handleApiPreviewMergeDuplicateDues,
  apiExecuteMergeDuplicateDues: handleApiExecuteMergeDuplicateDues,

  // 4. Kỷ luật & Chuyên cần
  apiThemKyLuat: handleApiThemKyLuat,
  apiThemKyLuatHangLoat: handleApiThemKyLuatHangLoat,
  apiSuaHoacThuHoiKyLuat: handleApiSuaHoacThuHoiKyLuat,
  apiXoaKyLuat: handleApiXoaKyLuat,

  // 5. Quản lý Quỹ 5k
  apiGhiNhanThuQuy: handleApiGhiNhanThuQuy,
  apiChotThuQuyHangLoat: handleApiChotThuQuyHangLoat,
  apiXoaGiaoDichQuy: handleApiXoaGiaoDichQuy,
  apiGuiNhacQuy5k: handleApiGuiNhacQuy5k,

  // 6. Đơn Xin Phép & Đổi ca trực
  apiGuiDonXinPhep: handleApiGuiDonXinPhep,
  apiPhanHoiNhanTrucThay: handleApiPhanHoiNhanTrucThay,
  apiDuyetDonXinPhep: handleApiDuyetDonXinPhep,

  // 7. Lịch trực, Điểm danh & Phản hồi
  apiTaoLichTuApp: handleApiTaoLichTuApp,
  apiChotLichTuApp: handleApiChotLichTuApp,
  apiDiemDanhCaTruc: handleApiDiemDanhCaTruc,
  apiCapNhatNguoiTruc: handleApiCapNhatNguoiTruc,
  apiGuiEmailTuApp: handleApiGuiEmailTuApp,
  apiGuiPhanHoi: handleApiGuiPhanHoi,
  apiCapNhatTrangThaiPhanHoi: handleApiCapNhatTrangThaiPhanHoi,

  // 8. KHSH & Sa mạc Huấn luyện
  apiLuuKHSH: handleApiLuuKHSH,
  apiDuyetHoacXoaKHSH: handleApiDuyetHoacXoaKHSH,
  apiLuuHoSoHuanLuyen: handleApiLuuHoSoHuanLuyen,
  apiXoaHoSoHuanLuyen: handleApiXoaHoSoHuanLuyen,

  // 9. Hồ sơ cá nhân, Tuyên hứa & Tài khoản
  apiCapNhatLichBanCaNhan: handleApiCapNhatLichBanCaNhan,
  apiCapNhatHoSoCaNhanSelfService: handleApiCapNhatHoSoCaNhanSelfService,
  apiUploadAvatarToDrive: handleApiUploadAvatarToDrive,
  apiCapNhatHoSoVaXetTuyenHua: handleApiCapNhatHoSoVaXetTuyenHua,
  apiCapPhatTaiKhoanTuApp: handleApiCapPhatTaiKhoanTuApp,
  apiDoiMatKhau: handleApiDoiMatKhau,

  // 10. Super Admin Console, Bảng tin Hiệp thông & Backup
  apiCapNhatCauHinhHeThong: handleApiCapNhatCauHinhHeThong,
  apiKhoaSoHocKyMoi: handleApiKhoaSoHocKyMoi,
  apiDangThongBaoDoan: handleApiDangThongBaoDoan,
  apiXacNhanDaDocThongBaoDoan: handleApiXacNhanDaDocThongBaoDoan,
  apiTaoBanSaoLuuDrive: handleApiTaoBanSaoLuuDrive,
};

export { handleHealthCheck };

export async function dispatchBmbsAction(request: Request): Promise<NextResponse> {
  try {
    const { fn, args } = await parseBmbsPostBody(request);
    const handler = BMBS_ACTION_HANDLERS[fn];
    if (!handler) {
      return jsonError(`Chức năng [${fn}] không được hỗ trợ.`, 400);
    }

    // Cổng kiểm tra token trước khi đọc Google Sheets để bảo vệ quota & dữ liệu
    if (fn !== 'apiLogin' && !isLegacyHeaderAuthAllowed()) {
      const rawToken = request.headers.get('x-bmbs-token')?.trim();
      if (!rawToken || !verifySessionToken(rawToken)) {
        return jsonUnauthorized();
      }
    }

    const ctx = await buildBmbsContext(request, fn, args);

    // Xác minh lại trạng thái tài khoản đang kích hoạt từ Google Sheets
    if (fn !== 'apiLogin') {
      const verifiedActor = ctx.getActor([]);
      if (!verifiedActor) {
        return jsonUnauthorized();
      }
    }

    return await handler(ctx);
  } catch (error) {
    return handleRouteError(error);
  }
}
