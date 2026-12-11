/**
 * ============================================================================
 * TỪ ĐIỂN CHỮ GIAO DIỆN & CẤU HÌNH ẨN/HIỆN CHUẨN TNTT - HỆ THỐNG BMBS
 * ============================================================================
 *
 * HƯỚNG DẪN CHỈNH SỬA NHANH (KHÔNG CẦN BIẾT CODE):
 *
 * 1. CÁCH SỬA CHỮ HIỂN THỊ TRÊN GIAO DIỆN:
 *    - Mỗi dòng có dạng: "Chữ gốc trong hệ thống": "Chữ bạn muốn hiển thị",
 *    - Bạn CHỈ CẦN SỬA PHẦN BÊN PHẢI DẤU HAI CHẤM (:), giữ nguyên phần bên trái
 *      và giữ nguyên dấu ngoặc kép "..." cùng dấu phẩy , ở cuối dòng.
 *    - Ví dụ muốn đổi chữ Tab: "Lịch trực": "Lịch Phụng Vụ",
 *
 * 2. CÁCH ẨN / HIỆN NÚT HOẶC KHỐI GIAO DIỆN KHÔNG CẦN THIẾT:
 *    - Kéo xuống mục `10_TU_DIEN_CUM_TU_DONG_VA_TOAST -> AN_PHAN_TU_TUY_CHON`.
 *    - Đổi `show: true` thành `show: false` ở mục bạn muốn ẩn (hệ thống chỉ ẩn
 *      bằng CSS nên hoàn toàn không gây lỗi chạy app).
 *
 * 3. CÁCH BẬT / TẮT GIAO DIỆN GIÁNG SINH:
 *    - Tại mục `0_CAU_HINH_GIANG_SINH` bên dưới:
 *      + Đổi `enabled: true` thành `enabled: false` để trả về giao diện gốc.
 *      + Có thể sửa trực tiếp lời chúc Giáng Sinh, mật độ tuyết ('light' | 'medium' | 'heavy'),
 *        hoặc thời gian tự đóng thiệp (`greetingAutoCloseMs`).
 *
 * 4. TỰ ĐỘNG CẬP NHẬT KHÔNG BỊ CACHE CŨ:
 *    - Khi bạn lưu file này và deploy lên Vercel, hệ thống tự tính mã phiên bản
 *      mới để điện thoại của mọi Trưởng tự nhận chữ mới ngay, không cần Ctrl+F5.
 * ============================================================================
 */

window.TNTT_UI_CONFIG = {
  // ==========================================================================
  // 0. CẤU HÌNH MÙA VỌNG & MỪNG CHÚA GIÁNG SINH TNTT
  // ==========================================================================
  '0_CAU_HINH_GIANG_SINH': {
    enabled: true, // true = Bật giao diện Giáng Sinh | false = Giao diện gốc
    desktopBentoEnabled: true, // true = Bật giao diện Desktop Bento Grid (>= 1024px) | false = Giữ bố cục gốc
    desktopBentoMaxWidth: '1380px', // Chiều rộng tối đa khung làm việc Desktop Bento (VD: '1380px', '1440px')
    snowDensity: 'medium', // 'light' (nhẹ) | 'medium' (vừa) | 'heavy' (nhiều)
    showSnowOnLogin: true, // Tuyết rơi & bụi sao ở màn hình Đăng nhập
    showSnowInApp: true, // Tuyết rơi nhẹ sau khi vào bên trong ứng dụng
    enableClickSparkles: true, // Bung hạt tuyết / sao vàng nhỏ khi chạm nút
    showFloatingControl: true, // Nút nhỏ góc dưới phải để xem lại thiệp hoặc bật/tắt tuyết
    greetingAutoCloseMs: 4500, // Tự thu gọn thiệp chào mừng sau 4.5 giây (0 = chỉ đóng khi bấm)
    greetingShowOncePerSession: true, // Mỗi phiên đăng nhập hiện thiệp trang trọng 1 lần

    // Nội dung Giáng Sinh chuẩn Công giáo & UI hiện đại (có thể sửa trực tiếp bên phải)
    loginRibbonText: '✦ Merry Christmas ✦',
    loginSubWish: '', // Gợi ý: 'Glory to God in the highest, and on earth peace.'
    headerBadgeText: '🎄 Merry Christmas',
    greetingSubtitle: 'PEACE & JOY IN CHRIST', // Gợi ý đổi nhanh: 'EMMANUEL • GOD WITH US' | 'GLORIA IN EXCELSIS DEO'
    greetingTitleTemplate: 'Merry Christmas, {name}!',
    greetingTitleFallback: 'Merry Christmas!',
    greetingBody:
      'Wishing you a blessed Christmas season filled with Christ’s peace, joy, and grace.', // Gợi ý đổi nhanh: 'May the peace and love of the Newborn King be with you always.' | 'May the light of Bethlehem guide your service and fill your heart with peace.'
    greetingButtonText: 'Continue',
    floatingCardLabel: 'Christmas Card',
    snowStatusOnLabel: 'Snowfall: On',
    snowStatusOffLabel: 'Snowfall: Off',

    // Cấu hình nhạc nền Giáng Sinh (tệp cục bộ trong public/, tối ưu iOS Safari)
    bgmEnabled: true, // true = Bật tính năng nhạc nền | false = Tắt hoàn toàn
    bgmSrc: '/christmas-bgm.mp3', // Khớp chính xác tên file thực tế trong public/
    bgmVolume: 0.35, // Âm lượng nền dịu nhẹ (0.0 -> 1.0)
    bgmLoop: true, // Lặp lại liên tục mượt mà
    bgmAutoPlayOnInteraction: true, // Tự phát êm khi chạm lần đầu nếu người dùng chưa chủ động tắt
    bgmTooltipOn: 'Music: On',
    bgmTooltipOff: 'Music: Off',
  },

  // ==========================================================================
  // 1. MÀN HÌNH ĐĂNG NHẬP (#loginScreen)
  // ==========================================================================
  '1_MAN_HINH_DANG_NHAP': {
    TEXTS: {
      'Hệ thống BMBS • TNTT': 'Hệ thống BMBS ',
      'XỨ ĐOÀN LÒNG CHÚA THƯƠNG XÓT - GX BẾN SIÊU':
        'XỨ ĐOÀN LÒNG CHÚA THƯƠNG XÓT - GX BẾN SIÊU',
      'Mã Tài khoản / Tên Thánh + Họ tên': 'Mã Tài khoản',
      'Mật khẩu (PIN)': 'Mật khẩu',
      'Duy trì đăng nhập': 'Duy trì đăng nhập',
      'Châm ngôn: Phụng Sự': '',
      'Đăng nhập Ban Huynh Trưởng': 'Đăng nhập ',
      'Cầu nguyện - Rước lễ - Hy sinh - Làm việc Tông đồ':
        '',
    },
    PLACEHOLDERS: {
      'VD: dt.ngoclinh, admin, thuquy...': '',
      'Nhập mật khẩu cá nhân...': '',
    },
  },

  // ==========================================================================
  // 2. HEADER, CHUÔNG THÔNG BÁO, THANH ĐIỀU HƯỚNG 6 TAB & LOADING/CONFIRM
  // ==========================================================================
  '2_HEADER_VA_THANH_DIEU_HUONG': {
    TEXTS: {
      // 6 Tab điều hướng dưới đáy
      'Lịch trực': 'Lịch trực',
      'KHSH': 'KHSH',
      'Chuyên cần': 'Chuyên cần',
      'Quỹ 5k': 'Quỹ 5k',
      'Quản lý': 'Quản lý',
      'Cá nhân': 'Cá nhân',

      // Chữ mặc định trước khi đồng bộ Header
      'Họ và Tên': 'Họ và Tên',
      'Vai trò': 'Vai trò',

      // Overlay Loading & Confirm Alert chung
      'Đang xử lý...': 'Đang xử lý...',
      'Xác nhận thao tác': 'Xác nhận thao tác',
      'Hủy': 'Hủy',
      'Đồng ý': 'Đồng ý',
    },
    TITLES: {
      'Mở Trang cá nhân của Trưởng': 'Trang cá nhân',
      'Trung tâm Thông báo Hiệp thông': 'Trung tâm Thông báo',
      'Đơn xin phép & Đổi trực': 'Đơn xin phép & Đổi trực',
      'Đổi mật khẩu (PIN)': 'Đổi mật khẩu (PIN)',
      'Làm mới dữ liệu': 'Làm mới dữ liệu',
      'Đăng xuất': 'Đăng xuất',
    },
  },

  // ==========================================================================
  // 3. TAB 1: LỊCH TRỰC & BẢNG TIN HIỆP THÔNG (#tabLich)
  // ==========================================================================
  '3_TAB_LICH_TRUC': {
    TEXTS: {
      'Lịch Trực & Phụng Vụ Tuần (T2 ➔ CN)': 'Lịch Trực Tuần (T2 ➔ CN)',
      'Copy Zalo': 'Copy Zalo',
      'Tải Ảnh': 'Tải Ảnh',
      'Ca của tôi': 'Ca của tôi',
      'Ca của bạn': 'Ca của bạn',
      'Điểm danh': 'Điểm danh',
      '✓ Đúng giờ': '✓ Đúng giờ',
      '⏰ Đi trễ (-5đ)': 'Đi trễ (-5đ)',
      '✗ Vắng (-10đ)': 'Vắng (-10đ)',
      'Hôm nay': 'Hôm nay',
      'Gần nhất:': 'Gần nhất:',
      'Đăng bởi:': 'Đăng bởi:',
      '✓ Đã đọc': 'Đã đọc',
      'Đổi': 'Đổi',
      'Không tìm thấy ca trực nào phù hợp bộ lọc.':
        'Không tìm thấy ca trực nào phù hợp bộ lọc.',
      'Chưa có thông báo nào': 'Chưa có thông báo nào',
    },
    PLACEHOLDERS: {
      'Tìm tên Trưởng, ngày (VD: 15/11) hoặc nhiệm vụ...':
        'Tìm tên Trưởng, ngày (VD: 15/11) hoặc nhiệm vụ...',
    },
    TITLES: {
      'Copy văn bản gửi nhóm Zalo/Messenger': 'Copy văn bản gửi nhóm Zalo/Messenger',
      'Tải lịch ra hình ảnh PNG': 'Tải lịch ra hình ảnh PNG',
    },
  },

  // ==========================================================================
  // 4. TAB 2: KẾ HOẠCH SINH HOẠT (KHSH) & SA MẠC HUẤN LUYỆN (#tabKHSH)
  // ==========================================================================
  '4_TAB_KHSH': {
    TEXTS: {
      // Sub-tab
      'Giáo án & KHSH': 'Giáo án & KHSH',
      'Sa mạc & Lượng giá': 'Lượng giá',

      // Panel 2A: Giáo án & KHSH
      'Chương Trình Sinh Hoạt & Giáo Án Tuần': 'Chương Trình Sinh Hoạt',
      'Phong trào - Giáo lý - Kỹ năng - Bầu khí - Phân công Trưởng':
        '',
      'Soạn KHSH': 'Soạn KHSH',
      'Soạn Kế Hoạch Sinh Hoạt / Giáo Án': 'Soạn Kế Hoạch Sinh Hoạt',
      'Tuần': 'Tuần',
      'Phân đoàn / Ngành': 'Phân đoàn / Ngành',
      'Chiên Con (Chiên 1)': 'Chiên Con (Chiên 1)',
      'Ấu Nhi (Ấu 1)': 'Ấu Nhi (Ấu 1)',
      'Thiếu Nhi (Thiếu 1)': 'Thiếu Nhi (Thiếu 1)',
      'Nghĩa Sĩ (Nghĩa 1)': 'Nghĩa Sĩ (Nghĩa 1)',
      'Hiệp Sĩ (Hiệp 1)': 'Hiệp Sĩ (Hiệp 1)',
      'Ngày Chúa Nhật': 'Ngày Chúa Nhật',
      'Hạn nộp (Deadline)': 'Hạn nộp (Deadline)',
      'Tiến độ nộp': 'Tiến độ nộp',
      'Đúng hạn': 'Đúng hạn',
      'Nộp trễ': 'Nộp trễ',
      '1. Nội dung (Phong trào, Giáo lý, Kỹ năng, Sinh hoạt, Vị trí)':
        '1. Nội dung (Phong trào, Kỹ năng, Sinh hoạt, Vị trí)',
      '+ Khung mẫu': '+ Khung mẫu',
      '2. Kế hoạch chi tiết (Thời lượng & Các bước)':
        '2. Kế hoạch chi tiết (Thời lượng & Các bước)',
      '3. Phân công Trưởng phụ trách chi tiết': '3. Phân công Trưởng phụ trách chi tiết',
      '+ Chèn khung mẫu': '+ Chèn khung mẫu',
      'Chạm vào tên Trưởng bên dưới để chèn nhanh vào ô phân công:':
        'Chạm vào tên Trưởng bên dưới để chèn nhanh vào ô phân công:',
      '4. Vật dụng - Thiết bị': '4. Vật dụng - Thiết bị',
      'Đóng': 'Đóng',
      'Lưu & Gửi Giáo Án KHSH': 'Lưu & Gửi KHSH',
      'Tất cả các Tuần': 'Tất cả các Tuần',
      'Tất cả': 'Tất cả',
      'Chiên': 'Chiên',
      'Ấu': 'Ấu',
      'Thiếu': 'Thiếu',
      'Nghĩa': 'Nghĩa',
      'Hiệp': 'Hiệp',

      // Card KHSH render từ JS
      'Copy': 'Copy',
      'Hạn nộp:': 'Hạn nộp:',
      '• Tiến độ:': 'Tiến độ:',
      'I. Nội dung & Vị trí': 'I. Nội dung & Vị trí',
      'II. Kế hoạch chi tiết & Thời lượng': 'II. Kế hoạch chi tiết & Thời lượng',
      'III. Phân công Trưởng phụ trách': 'III. Phân công Trưởng phụ trách',
      'Góp ý Ban Nghiên Huấn / BĐH:': 'Góp ý Ban Nghiên Huấn / BĐH:',
      'Soạn:': 'Soạn:',
      '✓ Duyệt': 'Duyệt',
      'Sửa': 'Sửa',
      'Xóa': 'Xóa',
      'Chưa có Giáo án / KHSH nào cho bộ lọc này.':
        'Chưa có KHSH nào cho bộ lọc này.',

      // Panel 2B: Sa mạc Huấn luyện & Tĩnh tâm
      'Lộ Trình Huấn Luyện Sa Mạc & Tĩnh Tâm': 'Lộ Trình Huấn Luyện ',
      'Dự Trưởng • Vươn Lên • Đất Hứa • Xuất Hành • Tibêria • Tĩnh Tâm Năm':
        '',
      '+ Ghi Sa Mạc': '',
      'Chưa có dữ liệu Sa mạc Huấn luyện / Tĩnh tâm nào được ghi nhận.':
        'Chưa có dữ liệu  nào được ghi nhận.',
      '• KQ:': '• KQ:',
    },
    PLACEHOLDERS: {
      'VD: TUẦN 10': 'VD: TUẦN 10',
      'VD: 15/11': 'VD: 15/11',
      'VD: Thứ 6, 20:00': 'VD: Thứ 6, 20:00',
      'VD: Loa kéo, bong bóng, dây dù, khăn bịt mắt...':
        'VD: Loa kéo, bong bóng, dây dù, khăn bịt mắt...',
    },
  },

  // ==========================================================================
  // 5. TAB 3: ĐIỂM DANH PHỤNG VỤ, CHUYÊN CẦN & ĐƠN XIN PHÉP (#tabKyLuat)
  // ==========================================================================
  '5_TAB_CHUYEN_CAN': {
    TEXTS: {
      // Sub-tab
      'Chuyên cần & Phụng sự': 'Chuyên cần ',
      'Đơn Phép & Đổi Trực': 'Đơn Phép & Đổi Trực',

      // 4 Thẻ thống kê đầu tab
      'Đi trễ / Ca': 'Đi trễ / Ca',
      'Khăn quàng': 'Đồng phục',
      'Nghỉ phép': 'Nghỉ phép',
      'Tông đồ (+)': 'Hy sinh(+)',

      // Form Chấm điểm Chuyên cần
      'Chấm Điểm Chuyên Cần & Phụng Sự': 'Chấm Điểm Chuyên Cần',
      'Chọn nhiều Trưởng': 'Chọn nhiều Trưởng',
      'Ngành / Khối': 'Ngành / Khối',
      'Tất cả Ban HT (Gồm BĐH & Admin)': 'Tất cả Ban HT (Gồm BĐH & Admin)',
      'Ngành Nghĩa': 'Ngành Nghĩa',
      'Ngành Thiếu': 'Ngành Thiếu',
      'Ngành Ấu': 'Ngành Ấu',
      'Ngành Chiên': 'Ngành Chiên',
      'Ngành Hiệp': 'Ngành Hiệp',
      'Ban Điều Hành': 'Ban Điều Hành',
      'Ngày sinh hoạt': 'Ngày sinh hoạt',
      'Trưởng (đã gộp theo Person_ID, bao gồm cả tài khoản Admin)':
        'Chọn Huynh trưởng / Dự trưởng',
      'Chấm hàng loạt sau Chúa Nhật (Chọn nhiều Trưởng):':
        'Chấm hàng loạt sau Chúa Nhật (Chọn nhiều Trưởng):',
      'Chọn / Bỏ hết': 'Chọn / Bỏ hết',
      'Chọn nhanh mục phổ biến hoặc danh mục TNTT chi tiết:':
        'Chọn nhanh mục phổ biến hoặc danh mục TNTT chi tiết:',
      'Đi trễ / Trễ ca (-5đ)': 'Đi trễ / Trễ ca (-5đ)',
      'Khăn quàng / ĐP (-5đ)': 'Đồng phục (-5đ)',
      'Nghỉ phép (0đ)': 'Nghỉ phép (0đ)',
      'Thành tích Tông đồ (+5đ)': 'Thành tích (+5đ)',
      'Danh mục chi tiết chuẩn TNTT': 'Danh mục chi tiết chuẩn TNTT',
      'Trễ/Bỏ ca trực (-5đ)': 'Trễ/Bỏ ca trực (-5đ)',
      'Thiếu khăn quàng / Đồng phục (-5đ)': 'Thiếu đồng phục (-5đ)',
      'Vắng Thánh Lễ Thiếu Nhi không phép (-10đ)': 'Vắng Thánh Lễ Thiếu Nhi không phép (-10đ)',
      'Vắng dạy Giáo lý / Sinh hoạt không phép (-10đ)':
        'Vắng Sinh hoạt không phép (-10đ)',
      'Vắng họp Ban Huynh Trưởng (-8đ)': 'Vắng họp (-8đ)',
      'Nộp trễ KHSH / Giáo án (-5đ)': 'Nộp trễ KHSH (-5đ)',
      'Nghỉ phép có lý do (0đ)': 'Nghỉ phép có lý do (0đ)',
      'Dạy thay / Trực thay nhiệt thành (+5đ)': 'Trực thay  (+5đ)',
      'Hỗ trợ trại / Chiến dịch xuất sắc (+5đ)': 'Hỗ trợ  (+5đ)',
      'Ghi nhận đặc biệt / Tuyên dương (+10đ)': 'Ghi nhận đặc biệt (+10đ)',
      'Điểm (+/-)': 'Điểm (+/-)',
      'Ghi nhận Điểm Chuyên Cần & Gửi Thông Báo': 'Ghi nhận Điểm Chuyên Cần & Gửi Thông Báo',
      'Lọc mọi hạng mục': 'Lọc  hạng mục',
      'Đi trễ / Trễ ca': 'Đi trễ ',
      'Vắng Lễ / Giáo lý': 'Vắng Lễ ',
      'Thiếu khăn quàng / ĐP': 'Thiếu đồng phục',
      'Nghỉ phép có lý do': 'Nghỉ phép có lý do',
      'Khen thưởng / Tông đồ': 'Khen thưởng',
      'Mọi ngành': 'Mọi ngành',
      'Chưa có ghi nhận chuyên cần nào phù hợp.':
        'Chưa có ghi nhận chuyên cần nào phù hợp.',
      'Đã thu hồi / Hoàn điểm': 'Đã thu hồi / Hoàn điểm',
      'Kỳ trước': 'Kỳ trước',

      // Panel 3B: Đơn Xin Phép & Đổi Trực
      'Gửi Đơn Xin Phép / Nhờ Trưởng Trực Thay': 'Gửi Đơn Xin Phép / Nhờ Trưởng Trực Thay',
      'Tự động cập nhật Lịch': 'Tự động cập nhật Lịch',
      'Loại đơn từ TNTT': 'Loại đơn từ TNTT',
      'Xin phép vắng Thánh Lễ': 'Xin phép vắng Thánh Lễ',
      'Xin phép vắng dạy Giáo lý / Sinh hoạt': 'Xin phép vắng dạy Giáo lý / Sinh hoạt',
      'Xin phép vắng họp BHT': 'Xin phép vắng họp BHT',
      'Xin đi trễ có lý do': 'Xin đi trễ có lý do',
      'Đổi ca trực / Nhờ Trưởng dạy thay': 'Đổi ca trực',
      'Ngày dự kiến': 'Ngày dự kiến',
      'Ca trực tháng này (nếu có)': 'Ca trực tháng này (nếu có)',
      '-- Không gắn ca trực --': '-- Không gắn ca trực --',
      'Nhờ Trưởng trực/dạy thay': 'Nhờ Trưởng trực thay',
      '-- Không cần người thay --': '-- Không cần người thay --',
      'Buổi / Tiết sinh hoạt': 'Buổi / Tiết sinh hoạt',
      'Gửi Đơn Xin Phép / Nhờ Thay': 'Gửi Đơn Xin Phép / Nhờ Thay',
      'Danh sách Đơn Xin Phép & Đổi Trực': 'Danh sách Đơn Xin Phép & Đổi Trực',
      'Tất cả đơn': 'Tất cả đơn',
      'Đang chờ xử lý': 'Đang chờ xử lý',
      'Đã phê duyệt': 'Đã phê duyệt',
      'Chưa duyệt / Từ chối': 'Chưa duyệt / Từ chối',
      'Chưa có đơn xin phép hoặc đổi ca trực nào.':
        'Chưa có đơn xin phép hoặc đổi ca trực nào.',
      'Chưa thể nhận': 'Chưa thể nhận',
      '✓ Đồng ý nhận thay': 'Đồng ý nhận thay',
      'Không duyệt': 'Không duyệt',
      '✓ Phê duyệt đơn': 'Phê duyệt đơn',
    },
    PLACEHOLDERS: {
      'Ghi chú huynh đệ (VD: Vắng Lễ 7h30 không phép, trực thay Chúa Nhật...)':
        'Ghi chú',
      'Tìm tên Trưởng...': 'Tìm tên Trưởng...',
      'VD: Thánh Lễ 7h30 & Lớp Giáo lý Rước Lễ 1...':
        '',
      'Trình bày lý do xin phép (VD: Bận lịch thi Đại học, việc gia đình chính đáng...)':
        '',
    },
  },

  // ==========================================================================
  // 6. TAB 4: SỔ THU QUỸ 5K (#tabQuy)
  // ==========================================================================
  '6_TAB_QUY_5K': {
    TEXTS: {
      'Sổ Quỹ Cá Nhân (Person_ID) • ': 'Sổ Quỹ Cá Nhân • ',
      'SỔ QUỸ CÁ NHÂN (PERSON_ID) • 5.000Đ/TUẦN':
        'SỔ QUỸ CÁ NHÂN • 5.000Đ/TUẦN',
      'Sổ Thu Quỹ 5k (1 Trưởng = 1 Suất Duy Nhất)':
        'Sổ Thu Quỹ 5k ',
      'Đã khử trùng lặp theo Master Person ID': 'Đã khử trùng lặp theo ID',
      'Nhắc Quỹ': 'Nhắc Quỹ',
      'Copy': 'Copy',
      'CSV': 'CSV',
      'Công cụ Hợp nhất Quỹ 5k Trùng Lặp': 'Công cụ Hợp nhất Trùng Lặp',
      'Rà soát và gộp các dòng dữ liệu cũ giữa 2 tài khoản cùng 1 Trưởng (VD: dt.ngoclinh & admin)':
        'Rà soát và gộp các dòng dữ liệu cũ giữa 2 tài khoản cùng 1 Trưởng',
      'Rà soát & Gộp': 'Rà soát & Gộp',
      'Kỳ thu quỹ': 'Kỳ thu quỹ',
      'Ngành': 'Ngành',
      'Chiên 1': 'Chiên 1',
      'Ấu 1': 'Ấu 1',
      'Thiếu 1': 'Thiếu 1',
      'Nghĩa 1': 'Nghĩa 1',
      'Hiệp 1': 'Hiệp 1',
      'Phương thức:': 'Phương thức:',
      'Tiền mặt': 'Tiền mặt',
      'Chuyển khoản': 'Chuyển khoản',
      'Ví MoMo': 'Ví MoMo',
      'Ghi chú': 'Ghi chú',
      'Tất cả Đã đóng': 'Tất cả Đã đóng',
      'Chưa đóng': 'Chưa đóng',
      'Chốt Sổ Thu Quỹ Ngành (Đồng bộ Person_ID)':
        'Chốt Sổ Thu Quỹ Ngành',
      'Lịch Sử Giao Dịch Sổ Quỹ 5k': 'Lịch Sử Giao Dịch Sổ Quỹ 5k',
      'Mọi trạng thái': 'Mọi trạng thái',
      'Đã đóng': 'Đã đóng',
      'Quá hạn': 'Quá hạn',
      'Tất cả các ngành': 'Tất cả các ngành',
      'Đã đóng tích lũy': 'Đã đóng tích lũy',
      'Tuần chưa đóng': 'Tuần chưa đóng',
      'Đóng trước': 'Đóng trước',
      'Tổng thu thực tế & tỷ lệ hoàn thành (đã khử trùng lặp)':
        'Tổng thu thực tế & tỷ lệ hoàn thành (đã khử trùng lặp)',
      'Đã lưu': 'Đã lưu',
      'PAID (Đã đóng)': 'Đã đóng',
      'UNPAID (Chưa đóng)': 'Chưa đóng',
      'OVERDUE (Quá hạn)': 'Quá hạn',
      '5.000đ (1 tuần)': '5.000đ (1 tuần)',
      '10.000đ (2 tuần)': '10.000đ (2 tuần)',
      '15.000đ (3 tuần)': '15.000đ (3 tuần)',
      '20.000đ (1 tháng)': '20.000đ (1 tháng)',
      'Chưa có giao dịch Quỹ 5k nào khớp bộ lọc.': 'Chưa có giao dịch Quỹ 5k nào khớp bộ lọc.',
      'Kỳ:': 'Kỳ:',
      '• Số tiền:': '• Số tiền:',
      'Mã GD:': 'Mã GD:',
    },
    PLACEHOLDERS: {
      'Nhập kỳ thu quỹ (VD: Tuần 2 - Tháng 12/2026)':
        'Nhập kỳ thu quỹ (VD: Tuần 2 - Tháng 12/2026)',
      'Tìm tên Trưởng hoặc kỳ thu...': 'Tìm tên Trưởng hoặc kỳ thu...',
    },
    TITLES: {
      'Gửi lời nhắc nhẹ qua Chuông & Email': 'Gửi lời nhắc  Chuông & Email',
      'Copy báo cáo quỹ gửi nhóm Chúa Nhật': 'Copy báo cáo quỹ',
      'Xuất file CSV Sổ Quỹ': 'Xuất file CSV Sổ Quỹ',
    },
  },

  // ==========================================================================
  // 7. TAB 5: QUẢN LÝ XỨ ĐOÀN, CHIA LỊCH, BÁO CÁO & SUPER ADMIN (#tabThongKe)
  // ==========================================================================
  '7_TAB_QUAN_LY': {
    TEXTS: {
      // 4 Sub-tab Quản lý
      'Hồ sơ & Cơ cấu': 'Hồ sơ & Cơ cấu',
      'Chia lịch & Backup': 'Chia lịch & Backup',
      'Báo cáo Đoàn': 'Báo cáo Đoàn',
      'Super Admin': 'Super Admin',

      // Sub-tab 5A: Hồ sơ & Cơ cấu
      'Danh Sách Ban Huynh Trưởng (Đã gộp Master Person ID)':
        'Danh Sách Huynh Trưởng ',
      'Theo dõi Khăn quàng, Lớp Giáo lý, Điểm Chuyên cần & Quỹ 5k':
        'Theo dõi Đồng phục, KHSH, Điểm Chuyên cần & Quỹ 5k',
      'Tất cả ngành': 'Tất cả ngành',
      'Trưởng đang phục vụ': 'Trưởng đang phục vụ',
      'Dự trưởng': 'Dự trưởng',
      'Huynh trưởng': 'Huynh trưởng',
      'HT Đồng hành / Cố vấn': 'HT Đồng hành / Cố vấn',
      'Đủ ĐK Tuyên hứa': 'Đủ ĐK Tuyên hứa',
      'Tất cả hồ sơ': 'Tất cả hồ sơ',
      'Theo Ngành & Ca': 'Theo Ngành & Ca',
      'Điểm CC cao nhất': 'Điểm CC cao nhất',
      'Điểm CC thấp nhất': 'Điểm CC thấp nhất',
      'Ít ca nhất trước': 'Ít ca nhất trước',
      'Nhiều ca nhất trước': 'Nhiều ca nhất trước',
      'Chưa có hồ sơ Trưởng nào phù hợp bộ lọc.': 'Chưa có hồ sơ Trưởng nào phù hợp bộ lọc.',
      'Tổng Ca': 'Tổng Ca',
      'Điểm CC TB': 'Điểm CC TB',
      'Đạt Chuẩn': 'Đạt Chuẩn',
      'Hệ ĐH': 'Hệ ĐH',
      'Miễn CC & Quỹ': 'Miễn CC & Quỹ',
      'Lịch bận': 'Lịch bận',
      'Hồ sơ': 'Hồ sơ',

      // Sub-tab 5B: Chia lịch & Backup
      'Chia Lịch Trực Đa Tiêu Chí (T2 ➔ CN)': 'Chia Lịch Trực Đa Tiêu Chí (T2 ➔ CN)',
      'Liên thông Đơn Phép': 'Liên thông Đơn Phép',
      'Tự động phân bổ đều ca trực theo Person_ID, tránh xếp trùng hoặc 2 ngày liên tiếp, tự động né ngày bận và Đơn xin phép đã được duyệt.':
        'Tự động phân bổ đều ca trực theo Person_ID, tránh xếp trùng hoặc 2 ngày liên tiếp, tự động né ngày bận và Đơn xin phép đã được duyệt.',
      'Tháng': 'Tháng',
      'Năm': 'Năm',
      'Ngành trực Tuần 1': 'Ngành trực Tuần 1',
      'Khởi đầu: Chiên': 'Khởi đầu: Chiên',
      'Khởi đầu: Ấu': 'Khởi đầu: Ấu',
      'Khởi đầu: Thiếu': 'Khởi đầu: Thiếu',
      'Khởi đầu: Nghĩa': 'Khởi đầu: Nghĩa',
      'Phạm vi chia': 'Phạm vi chia',
      'Cả 4 Ngành': 'Cả 4 Ngành',
      'Chỉ Ngành Chiên': 'Chỉ Ngành Chiên',
      'Chỉ Ngành Ấu': 'Chỉ Ngành Ấu',
      'Chỉ Ngành Thiếu': 'Chỉ Ngành Thiếu',
      'Chỉ Ngành Nghĩa': 'Chỉ Ngành Nghĩa',
      'Chia Lịch Tự Động': 'Chia Lịch Tự Động',
      'Chốt & Báo': 'Chốt & Báo',
      'Đồng Bộ Master Person & Zero-Loss Backup': 'Đồng Bộ ',
      'Schema DB': 'Schema DB',
      '- Đối soát Person_ID & Tài khoản': '- Đối soát Person_ID & Tài khoản',
      'Backup Drive': 'Backup Drive',
      'Đồng bộ DS': 'Đồng bộ DS',
      '+ Cấp TK': '+ Cấp TK',

      // Sub-tab 5C: Báo cáo Đoàn
      'Báo Cáo Tổng Kết Xứ Đoàn': 'Báo Cáo Tổng Kết Xứ Đoàn',
      'Xuất CSV': 'Xuất CSV',
      'In PDF': 'In PDF',
      'Tổng Ban HT': 'Tổng Ban HT',
      'TB Chuyên Cần': 'TB Chuyên Cần',
      'Tổng Quỹ 5k': 'Tổng Quỹ 5k',

      // Sub-tab 5D: Super Admin Console
      '1. Quản Trị Master Person ID (Liên Kết / Tách Tài Khoản)':
        '1. Quản Trị Master Person ID',
      'Chưa có hồ sơ đa tài khoản.': 'Chưa có hồ sơ đa tài khoản.',
      'Gộp tài khoản vào Master Person ID hoặc Tách riêng:':
        'Gộp tài khoản vào Master Person ID hoặc Tách riêng:',
      'Gộp vào Person_ID đích': 'Gộp vào Person_ID đích',
      'Tách riêng người mới': 'Tách riêng người mới',
      '2. Cấu Hình Tham Số Hệ Thống Động': '2. Cấu Hình Tham Số Hệ Thống Động',
      'Học kỳ Giáo lý hiện hành': 'Học kỳ Giáo lý hiện hành',
      'Điểm CC khởi đầu': 'Điểm CC khởi đầu',
      'Định mức Quỹ 5k (VNĐ)': 'Định mức Quỹ 5k (VNĐ)',
      'Trừ Vắng Lễ / GL': 'Trừ Vắng Lễ ',
      'Trừ Trễ / Khăn quàng': 'Trừ Trễ / Đồng phục',
      'Bật Auto Email (Gmail)': 'Bật Auto Email (Gmail)',
      'Email Chuyên cần': 'Email Chuyên cần',
      'Email Quỹ 5k': 'Email Quỹ 5k',
      'Lưu Cấu Hình Hệ Thống': 'Lưu Cấu Hình Hệ Thống',
      '3. Khóa Sổ & Kết Chuyển Học Kỳ Giáo Lý': '3. Khóa Sổ & Kết Chuyển Học Kỳ Giáo Lý',
      'Lưu trữ điểm, ca trực, Quỹ 5k vào TERM_ARCHIVES và mở Học kỳ mới không mất dữ liệu cũ.':
        'Lưu trữ điểm, ca trực, Quỹ 5k vào TERM_ARCHIVES và mở Học kỳ mới không mất dữ liệu cũ.',
      'Khóa Sổ & Khởi Tạo Học Kỳ Mới': 'Khóa Sổ & Khởi Tạo Học Kỳ Mới',
      'Chưa có nhật ký kiểm soát.': 'Chưa có nhật ký kiểm soát.',
    },
    PLACEHOLDERS: {
      'Tìm tên / TK / Lớp GL...': 'Tìm tên / TK / Lớp GL...',
    },
    TITLES: {
      'Chốt lịch vào LOG_TRUC & Gửi Thông báo': 'Chốt lịch vào LOG_TRUC & Gửi Thông báo',
      'Gửi Thông báo & Email lịch trực cho Trưởng': 'Gửi Thông báo & Email lịch trực cho Trưởng',
      'Sao lưu Spreadsheet sang thư mục /Backups trên Google Drive':
        'Sao lưu Spreadsheet sang thư mục /Backups trên Google Drive',
      'Đối soát & cấp phát tài khoản từ DANH_SACH sang TAI_KHOAN':
        'Đối soát & cấp phát tài khoản từ DANH_SACH sang TAI_KHOAN',
    },
  },

  // ==========================================================================
  // 8. TAB 6: TRANG CÁ NHÂN & BÁO BẬN CŨ (#tabCaNhan & #tabPhanHoi)
  // ==========================================================================
  '8_TAB_CA_NHAN': {
    TEXTS: {
      'GOOD - TỐT': 'GOOD - TỐT',
      'Chi đoàn': 'Chi đoàn',
      'Đổi PIN': 'Đổi PIN',
      'Tùy chỉnh trang cá nhân': 'Tùy chỉnh trang cá nhân',
      'Chức vụ • Mã TK': 'Chức vụ • Mã TK',
      'Sửa Hồ sơ & Bổn mạng': 'Sửa Hồ sơ & Bổn mạng',
      'Cài Lịch bận & Chế độ ĐH': 'Cài Lịch bận & Chế độ ĐH',
      'Tùy Chỉnh Hồ Sơ Trưởng': 'Tùy Chỉnh Hồ Sơ Trưởng',
      'Đồng bộ xuyên suốt mọi tài khoản thuộc cùng Person_ID':
        'Đồng bộ xuyên suốt mọi tài khoản thuộc cùng Person_ID',
      '1. Hồ sơ & Bổn mạng': '1. Hồ sơ & Bổn mạng',
      '2. Lịch bận & Chế độ ĐH': '2. Lịch bận & Chế độ ĐH',
      'Ảnh đại diện cá nhân (Avatar)': 'Ảnh đại diện cá nhân (Avatar)',
      'Tải ảnh từ máy': 'Tải ảnh từ máy',
      'Mặc định': 'Mặc định',
      'Hoặc chọn nhanh Avatar theo màu Khăn Quàng TNTT:':
        'Hoặc chọn nhanh Avatar theo màu Đồng phục TNTT:',
      'Huynh Trưởng': 'Huynh Trưởng',
      'Thủ quỹ': 'Thủ quỹ',
      'Link Ảnh đại diện trực tiếp (URL):': 'Link Ảnh đại diện trực tiếp (URL):',
      'Tên Thánh Bổn Mạng': 'Tên Thánh Bổn Mạng',
      'Chạm tên bên dưới để điền nhanh': 'Chạm tên bên dưới để điền nhanh',
      'Lễ Quan Thầy / Bổn Mạng': 'Bổn Mạng',
      'Ngày sinh': 'Ngày sinh',
      'Ngày Tuyên Hứa': 'Ngày Tuyên Hứa',
      'Lớp Giáo Lý đang đứng lớp': 'Lớp Giáo Lý đang đứng lớp',
      'Số điện thoại liên hệ': 'Số điện thoại liên hệ',
      'Email nhận thông báo': 'Email nhận thông báo',
      'Lưu Tùy Chỉnh Hồ Sơ': 'Lưu Tùy Chỉnh Hồ Sơ',
      '1. Thứ bận cố định hàng tuần (Chạm để bật/tắt):':
        '1. Thứ bận cố định hàng tuần (Chạm để bật/tắt):',
      'Gửi Đơn Xin Phép / Đổi Ca': 'Gửi Đơn Xin Phép / Đổi Ca',
      '2. Các ngày bận đột xuất trong tháng:': '2. Các ngày bận đột xuất trong tháng:',
      '+ Thêm ngày bận': '+ Thêm ngày bận',
      '3. Chế độ phân công ca trực trong tuần:': '3. Chế độ phân công ca trực trong tuần:',
      'Trực cả tuần (T2 ➔ CN)': 'Trực cả tuần (T2 ➔ CN)',
      'Tham gia đầy đủ ca ngày thường & Chúa Nhật':
        'Tham gia đầy đủ ca ngày thường & Chúa Nhật',
      'Hệ ĐH (Chỉ trực CN)': 'Hệ ĐH (Chỉ trực CN)',
      'Miễn xếp lịch Thứ 2 – Thứ 6 cho SV học xa':
        'Miễn xếp lịch Thứ 2 – Thứ 6 cho SV học xa',
      'Lưu Cấu Hình Lịch Bận': 'Lưu Cấu Hình Lịch Bận',

      // Thẻ Hồ sơ thiêng liêng & Lượng giá
      'Tên Thánh & Bổn Mạng': 'Tên Thánh & Bổn Mạng',
      'Lớp Giáo Lý phụ trách': 'Lớp Giáo Lý phụ trách',
      'SĐT & Ngày Tuyên Hứa': 'SĐT & Ngày Tuyên Hứa',
      'Chế độ trực': 'Chế độ trực',
      'Lượng Giá Tinh Thần Phụng Sự': 'Lượng Giá ',
      'Đồng bộ Điểm Chuyên Cần & Quỹ 5k theo Master Person ID':
        'Đồng bộ Điểm Chuyên Cần & Quỹ 5k ',
      'Điểm Chuyên Cần': 'Điểm Chuyên Cần',
      'Ca trực tích lũy': 'Ca trực tích lũy',
      'Quỹ 5k đã đóng': 'Quỹ 5k đã đóng',
      'Nhận xét BĐH:': 'Nhận xét BĐH:',

      // 5 sub-tab lịch sử cá nhân
      'Ca sắp tới': 'Ca sắp tới',
      'Lịch sử trực': 'Lịch sử trực',
      'Sa mạc': 'Sa mạc',
      'Chưa có ngày bận đột xuất nào trong tháng.':
        'Chưa có ngày bận đột xuất nào trong tháng.',
      'Bạn chưa có ca trực nào trong lịch hiện tại.':
        'Bạn chưa có ca trực nào trong lịch hiện tại.',
      'Xin đổi / Phép': 'Xin đổi / Phép',
      'Chưa có lịch sử ca trực đã chốt.': 'Chưa có lịch sử ca trực đã chốt.',
      '+2đ CC': '+2đ CC',
      '🎉 Tuyệt vời! Không có ghi nhận trừ điểm nào.':
        'Tuyệt vời! Không có ghi nhận trừ điểm nào.',
      'Chưa có lịch sử giao dịch Quỹ 5k.': 'Chưa có lịch sử giao dịch Quỹ 5k.',
      'Chưa có lịch sử Sa mạc Huấn luyện / Tĩnh tâm.':
        'Chưa có lịch sử Sa mạc Huấn luyện / Tĩnh tâm.',

      // Tab Báo bận cũ (#tabPhanHoi)
      'Gửi Báo Bận Nhanh / Xin Đổi Lịch': 'Gửi Báo Bận Nhanh / Xin Đổi Lịch',
      'Cài đặt ngày bận cố định': 'Cài đặt ngày bận cố định',
      'Chọn nhanh ca trực của Trưởng trong tháng:':
        'Chọn nhanh ca trực của Trưởng trong tháng:',
      '-- Hoặc tự nhập ngày bất kỳ bên dưới --': '-- Hoặc tự nhập ngày bất kỳ bên dưới --',
      'Tự động thêm vào danh sách "Ngày bận tháng này" của tôi':
        'Tự động thêm vào danh sách "Ngày bận tháng này" của tôi',
      'Gửi Báo Bận / Xin Đổi Ca': 'Gửi Báo Bận / Xin Đổi Ca',
      'Danh sách phản hồi & xin đổi ca': 'Danh sách phản hồi & xin đổi ca',
      'Tất cả trạng thái': 'Tất cả trạng thái',
      'Chờ xử lý': 'Chờ xử lý',
      'Đã xử lý': 'Đã xử lý',
      'Chưa có phản hồi nào.': 'Chưa có phản hồi nào.',
      'Đổi người thay': 'Đổi người thay',
      '✓ Đã xử lý': '✓ Đã xử lý',
    },
    PLACEHOLDERS: {
      'Dán link ảnh hoặc chọn tải ảnh ở trên...': 'Dán link ảnh hoặc chọn tải ảnh ở trên...',
      'VD: Phêrô, Maria, Têrêsa...': '',
      'VD: 29/06 hoặc 15/08': '',
      'VD: Rước Lễ 2A, Bao Đồng 1...': '',
      'VD: 0901234567': '',
      'Hoặc nhập các ngày cách nhau dấu phẩy (VD: 12/11, 20/11)':
        'H',
      'Họ tên': 'Họ tên',
      'Ngày bận (VD: 17/11/2026)': '',
      'Ca trực (nếu có)': 'Ca trực (nếu có)',
      'Lý do bận hoặc tên Trưởng muốn nhờ trực thay...':
        'Lý do bận hoặc tên Trưởng muốn nhờ trực thay...',
    },
    TITLES: {
      'Tải ảnh đại diện từ máy lên Google Drive':
        'Tải ảnh đại diện từ máy lên Google Drive',
      'Thu gọn': 'Thu gọn',
    },
  },

  // ==========================================================================
  // 9. TOÀN BỘ MODAL & POPUP (#notificationCenterModal ... #pinModal)
  // ==========================================================================
  '9_MODAL_VA_POPUP': {
    TEXTS: {
      // 1. Trung tâm thông báo
      'Trung Tâm Thông Báo': 'Trung Tâm Thông Báo',
      'Đồng bộ thời gian thực theo Master Person ID':
        'Đồng bộ thời gian thực ',
      'Chưa đọc': 'Chưa đọc',
      'Đọc tất cả': 'Đọc tất cả',

      // 2. Đổi người trực
      'Đổi Trưởng Trực Thông Minh': 'Đổi Trưởng Trực Thông Minh',
      'Gợi ý Trưởng phù hợp nhất (Ưu tiên ít ca & đang rảnh):':
        'Gợi ý Trưởng phù hợp nhất (Ưu tiên ít ca & đang rảnh):',
      'Lưu & Gửi Báo': 'Lưu & Gửi Báo',

      // 3. Hồ sơ Trưởng & Xét Tuyên hứa
      'Hồ Sơ Trưởng & Xét Tuyên Hứa': 'Hồ Sơ Trưởng & Xét Tuyên Hứa',
      'Tên Thánh': 'Tên Thánh',
      'Họ và tên đầy đủ': 'Họ và tên đầy đủ',
      'Ngành / Đơn vị': 'Ngành / Đơn vị',
      'Chiên Con': 'Chiên Con',
      'Ấu Nhi': 'Ấu Nhi',
      'Thiếu Nhi': 'Thiếu Nhi',
      'Nghĩa Sĩ': 'Nghĩa Sĩ',
      'Hiệp Sĩ': 'Hiệp Sĩ',
      'Cấp bậc / Khăn quàng': 'Cấp bậc / Đồng phục',
      'Đội Trưởng / Tông Đồ': 'Đội Trưởng / Tông Đồ',
      'Huynh trưởng (Đã Tuyên hứa)': 'Huynh trưởng (Đã Tuyên hứa)',
      'Huynh trưởng Cấp I': 'Huynh trưởng Cấp I',
      'Huynh trưởng Cấp II': 'Huynh trưởng Cấp II',
      'Huynh trưởng Cấp III': 'Huynh trưởng Cấp III',
      'Huấn Luyện Viên': 'Huấn Luyện Viên',
      'Trợ Tá': 'Trợ Tá',
      'Trợ Úy': 'Trợ Úy',
      'Cha Tuyên Úy': 'Cha Tuyên Úy',
      'Huynh trưởng Đồng hành': 'Huynh trưởng Đồng hành',
      'Chức vụ / Ban chuyên trách': 'Chức vụ / Ban chuyên trách',
      'Lượng giá trạng thái': 'Lượng giá trạng thái',
      'Tốt': 'Tốt',
      'Đạt': 'Đạt',
      'Cần cố gắng': 'Cần cố gắng',
      'Tạm ngưng': 'Tạm ngưng',
      'Lễ Bổn Mạng': 'Lễ Bổn Mạng',
      'Ngày tuyên hứa': 'Ngày tuyên hứa',
      'Lớp Giáo lý đứng lớp': 'Lớp Giáo lý đứng lớp',
      'Trạng thái sinh hoạt': 'Trạng thái sinh hoạt',
      'Đang phục vụ': 'Đang phục vụ',
      'Tạm nghỉ có phép / Đi học xa': 'Tạm nghỉ có phép / Đi học xa',
      'Cựu Trưởng': 'Cựu Trưởng',
      'Số điện thoại': 'Số điện thoại',
      'Email': 'Email',
      'Tài khoản hệ thống kỹ thuật - Không tính chuyên cần & Quỹ 5k':
        'Tài khoản hệ thống kỹ thuật - Không tính chuyên cần & Quỹ 5k',
      'Nhận xét & Lượng giá Xét Tuyên hứa (Đạo đức - Phụng sự - Đời sống đạo):':
        'Nhận xét & Lượng giá Xét Tuyên hứa:',
      'Lưu Hồ Sơ & Lượng Giá': 'Lưu Hồ Sơ & Lượng Giá',

      // 4. Cấp phát tài khoản mới
      'Cấp Phát Tài Khoản Trưởng Mới': 'Cấp Phát Tài Khoản Trưởng Mới',
      'Họ tên đầy đủ': 'Họ tên đầy đủ',
      'Nhóm Tài khoản / Vai trò': 'Nhóm Tài khoản ',
      'Thư ký - Thủ quỹ (Quỹ 5k)': 'Thư ký - Thủ quỹ ',
      'Ban Điều Hành Xứ Đoàn': 'Ban Điều Hành Xứ Đoàn',
      'Cha Tuyên Úy / Trợ Úy': 'Cha Tuyên Úy / Trợ Úy',
      'HT Đồng hành': 'HT Đồng hành',
      'Toàn Xứ Đoàn': 'Toàn Xứ Đoàn',
      'Mã TK (Username)': 'Mã TK (Username)',
      'PIN mặc định': 'PIN mặc định',
      'Chức vụ cụ thể': 'Chức vụ cụ thể',
      'Tạo Tài Khoản': 'Tạo Tài Khoản',

      // 5. Chỉnh sửa / Thu hồi điểm Chuyên cần
      'Chỉnh Sửa / Thu Hồi Điểm Chuyên Cần': 'Chỉnh Sửa / Thu Hồi Điểm Chuyên Cần',
      'Loại ghi nhận': 'Loại ghi nhận',
      'Lý do / Ghi chú': 'Lý do / Ghi chú',
      'Thu hồi & Hoàn điểm': 'Thu hồi & Hoàn điểm',
      'Lưu chỉnh sửa': 'Lưu chỉnh sửa',

      // 6. Rà soát & Hợp nhất Quỹ 5k
      'Rà Soát & Hợp Nhất Quỹ 5k Trùng Lặp': 'Rà Soát & Hợp Nhất Quỹ 5k Trùng Lặp',
      'Xác nhận Hợp nhất': 'Xác nhận Hợp nhất',
      'Kết quả rà soát:': 'Kết quả rà soát:',
      '• Nhóm bị tách đôi cùng người & kỳ:': '• Nhóm bị tách đôi cùng người & kỳ:',
      '• Số dòng trùng sẽ hợp nhất (xóa dòng dư, giữ lịch sử):':
        '• Số dòng trùng sẽ hợp nhất (xóa dòng dư, giữ lịch sử):',
      '• Tổng số dòng cần gắn/chuẩn hóa Person_ID:':
        '• Tổng số dòng cần gắn/chuẩn hóa Person_ID:',

      // 7. Ghi nhận Sa mạc Huấn luyện
      'Ghi Nhận Sa Mạc Huấn Luyện / Tĩnh Tâm': 'Ghi Nhận',
      'Trưởng tham dự': 'Trưởng tham dự',
      'Loại hình': 'Loại hình',
      'Sa mạc Huấn luyện': 'Sa mạc Huấn luyện',
      'Tĩnh tâm Huynh Trưởng': 'Tĩnh tâm Huynh Trưởng',
      'Nâng cấp khăn / Tuyên hứa': 'Nâng cấp khăn / Tuyên hứa',
      'Khóa / Tên kỳ': 'Khóa / Tên kỳ',
      'Sa mạc Dự Trưởng': 'Sa mạc Dự Trưởng',
      'Sa mạc Vươn Lên (Cấp I)': 'Sa mạc Horeb (Cấp I)',
      'Sa mạc Đất Hứa (Cấp II)': 'Sa mạc Tabor (Cấp II)',
      'Sa mạc Xuất Hành (Cấp III)': 'Sa mạc Golgotha (Cấp III)',
      'Sa mạc Tibêria': 'Sa mạc Tibêria',
      'Tĩnh tâm Mùa Vọng / Mùa Chay': 'Tĩnh tâm Mùa Vọng / Mùa Chay',
      'Tĩnh tâm Năm': 'Tĩnh tâm Năm',
      'Ngày / Thời gian': 'Ngày / Thời gian',
      'Kết quả': 'Kết quả',
      'Trúng tuyển / Đạt': 'Trúng tuyển / Đạt',
      'Đang theo học': 'Đang theo học',
      'Đã tham dự': 'Đã tham dự',
      'Lưu Hồ Sơ': 'Lưu Hồ Sơ',

      // 8. Đăng Thông báo Hiệp thông
      'Đăng Thông Báo Hiệp Thông Xứ Đoàn': 'Đăng Thông Báo Hiệp Thông Xứ Đoàn',
      'Thông báo chung': 'Thông báo chung',
      'Họp Ban Huynh Trưởng': 'Họp Huynh Trưởng',
      'Chiến dịch Hoa Thiêng': 'Chiến dịch Hoa Thiêng',
      'Sự kiện Lễ Hội / Trại': 'Sự kiện Lễ Hội / Trại',
      'Ghim thông báo lên đầu Bảng tin': 'Ghim thông báo lên đầu Bảng tin',
      'Gửi thông báo vào Chuông (Bell)': 'Gửi thông báo vào Chuông (Bell)',
      'Gửi Auto Email tới các Trưởng trong phạm vi':
        'Gửi Auto Email tới các Trưởng trong phạm vi',
      'Đăng Thông Báo': 'Đăng Thông Báo',

      // 9. Cấu hình Lịch bận Modal
      'Cấu Hình Lịch Bận & Ngày Trực': 'Cấu Hình Lịch Bận & Ngày Trực',
      'Đang thiết lập cho Trưởng:': 'Đang thiết lập cho Trưởng:',
      '1. Thứ bận cố định hàng tuần (Chạm để chọn):':
        '1. Thứ bận cố định hàng tuần (Chạm để chọn):',
      '2. Các ngày bận cụ thể trong tháng (Cách nhau dấu phẩy):':
        '2. Các ngày bận cụ thể trong tháng (Cách nhau dấu phẩy):',
      'Trực được ngày thường (Thứ 2 ➔ Thứ 6)': 'Trực được ngày thường (Thứ 2 ➔ Thứ 6)',
      'Bỏ chọn nếu đi học xa (Hệ ĐH - chỉ trực Chúa Nhật)':
        'Bỏ chọn nếu đi học xa (Hệ ĐH - chỉ trực Chúa Nhật)',
      'Lưu cấu hình': 'Lưu cấu hình',

      // 10. Đổi PIN Modal
      'Đổi Mật Khẩu (PIN)': 'Đổi Mật Khẩu (PIN)',
      'Đổi mật khẩu đăng nhập riêng cho Trưởng:': 'Đổi mật khẩu đăng nhập riêng cho Trưởng:',
      'Cập nhật': 'Cập nhật',
    },
    PLACEHOLDERS: {
      'VD: Phêrô': '',
      'VD: Ngành trưởng, Thủ quỹ...': '.',
      'VD: 29/06': 'VD: 29/06',
      'VD: 09/09/2005': '',
      'VD: 15/08/2025': '',
      'VD: Rước Lễ 1A': '',
      'Số điện thoại...': '',
      'Nhập email...': '',
      'Nhận xét về đời sống đạo đức, tinh thần phục vụ và dấn thân trước khi nâng cấp khăn...':
        'Nhận xét về đời sống đạo đức, tinh thần phục vụ và dấn thân trước khi nâng cấp khăn...',
      'Phêrô': '',
      'Phêrô Nguyễn Văn A': '',
      'VD: dt.vana': '',
      'Dự trưởng / Đoàn phó...': '',
      'email@gmail.com': '',
      'VD: 15/07/2026': '',
      'Địa điểm (VD: Giáo phận)': '',
      'Số chứng chỉ (nếu có)': '',
      'Ghi chú thêm...': '',
      'Tiêu đề thông báo (VD: Họp Ban Huynh Trưởng tháng 12)...':
        'Tiêu đề thông báo ',
      'Nội dung chi tiết thông báo...': 'Nội dung chi tiết thông báo...',
      'VD: 12/11, 20/11/2026': '',
      'Mật khẩu (PIN) hiện tại': 'Mật khẩu (PIN) hiện tại',
      'Mật khẩu mới (tối thiểu 4 ký tự)': 'Mật khẩu mới (tối thiểu 4 ký tự)',
      'Nhập lại mật khẩu mới': 'Nhập lại mật khẩu mới',
    },
    TITLES: {
      'Tải lại thông báo': 'Tải lại thông báo',
    },
  },

  // ==========================================================================
  // 10. TỪ ĐIỂN CỤM TỪ ĐỘNG (TOAST / LOADING / VAI TRÒ) & CÔNG TẮC ẨN PHẦN TỬ
  // ==========================================================================
  '10_TU_DIEN_CUM_TU_DONG_VA_TOAST': {
    // Từ điển cụm từ động xuất hiện trong Toast, Loading, Huy hiệu & Popup Xác nhận
    TOAST_VA_THONG_BAO: {
      // Vai trò hiển thị trên Header
      'System Admin • Ban Điều Hành': 'System Admin ',
      'Tuyên Úy / Trợ Úy Xứ Đoàn': 'Tuyên Úy / Trợ Úy Xứ Đoàn',
      'Ban Điều Hành Xứ Đoàn': 'Ban Điều Hành Xứ Đoàn',
      'Ban Chuyên Cần & Kỷ Luật': 'Đặc trách ban',

      // Loading Overlay
      'Đang xác thực tài khoản Huynh Trưởng...':
        'Đang xác thực tài khoản',
      'Đang đồng bộ dữ liệu Xứ Đoàn...': 'Đang đồng bộ dữ liệu Xứ Đoàn...',
      'Đang đăng Bảng tin Hiệp thông...': 'Đang đăng Bảng tin',
      'Đang điểm danh ca trực & đồng bộ Chuyên Cần...':
        'Đang điểm danh ca trực & đồng bộ Chuyên Cần...',
      'Đang tạo hình ảnh lịch trực...': 'Đang tạo hình ảnh lịch trực...',
      'Đang lưu cấu hình lịch bận...': 'Đang lưu cấu hình lịch bận...',
      'Đang lưu Giáo án / KHSH...': 'Đang lưu KHSH...',
      'Đang xử lý KHSH...': 'Đang xử lý KHSH...',
      'Đang lưu hồ sơ Sa mạc Huấn luyện...': 'Đang lưu hồ sơ ',
      'Đang xóa...': 'Đang xóa...',
      'Đang ghi nhận Điểm Chuyên Cần & đồng bộ hồ sơ...':
        'Đang ghi nhận Điểm Chuyên Cần & đồng bộ hồ sơ...',
      'Đang cập nhật & tính lại Điểm Chuyên Cần...':
        'Đang cập nhật & tính lại Điểm Chuyên Cần...',
      'Đang thu hồi bản ghi...': 'Đang thu hồi bản ghi...',
      'Đang gửi đơn xin phép...': 'Đang gửi đơn xin phép...',
      'Đang gửi phản hồi nhận trực thay...': 'Đang gửi phản hồi nhận trực thay...',
      'Đang xử lý phê duyệt & đồng bộ Lịch/Chuyên cần...':
        'Đang xử lý phê duyệt & đồng bộ Lịch/Chuyên cần...',
      'Đang chốt sổ Quỹ 5k hàng loạt...': 'Đang chốt sổ Quỹ 5k hàng loạt...',
      'Đang gửi lời nhắc Quỹ 5k...': 'Đang gửi lời nhắc Quỹ 5k...',
      'Đang rà soát các dòng Quỹ 5k trùng lặp theo Person_ID...':
        'Đang rà soát các dòng Quỹ 5k trùng lặp',
      'Đang thực thi hợp nhất Quỹ 5k theo Master Person ID...':
        'Đang thực thi hợp nhất Quỹ 5k',
      'Đang lưu & đồng bộ Hồ sơ Trưởng...': 'Đang lưu & đồng bộ Hồ sơ Trưởng...',
      'Đang tải ảnh đại diện lên Google Drive...':
        'Đang tải ảnh đại diện lên Google Drive...',
      'Đang chạy thuật toán chia lịch tối ưu...': 'Đang chạy thuật toán chia lịch tối ưu...',
      'Đang chốt lịch vào LOG_TRUC...': 'Đang chốt lịch vào LOG_TRUC...',
      'Đang gửi Email thông báo...': 'Đang gửi Email thông báo...',
      'Đang tạo bản sao lưu Drive...': 'Đang tạo bản sao lưu Drive...',
      'Đang cập nhật người trực...': 'Đang cập nhật người trực...',
      'Đang lưu Hồ sơ Trưởng...': 'Đang lưu Hồ sơ Trưởng...',
      'Đang liên kết tài khoản...': 'Đang liên kết tài khoản...',
      'Đang tách tài khoản thành hồ sơ độc lập...':
        'Đang tách tài khoản thành hồ sơ độc lập...',
      'Đang lưu cấu hình & đồng bộ Điểm Chuyên Cần...':
        'Đang lưu cấu hình & đồng bộ Điểm Chuyên Cần...',
      'Đang kết chuyển Học kỳ...': 'Đang kết chuyển Học kỳ...',
      'Đang cấp phát tài khoản Trưởng mới...': 'Đang cấp phát tài khoản Trưởng mới...',
      'Đang đồng bộ Master Person ID...': 'Đang đồng bộ Master Person ID...',
      'Đang gửi báo bận...': 'Đang gửi báo bận...',
      'Đang cập nhật...': 'Đang cập nhật...',
      'Đang cập nhật PIN...': 'Đang cập nhật PIN...',

      // Toast thông báo phổ biến (cả tĩnh lẫn tiền tố động)
      'Vui lòng nhập Mã tài khoản / Họ tên và Mật khẩu!':
        'Vui lòng nhập Mã tài khoản / Họ tên và Mật khẩu!',
      'Chào Trưởng ': 'Chào Trưởng ',
      'Lỗi kết nối: ': 'Lỗi kết nối: ',
      'Đã đăng xuất khỏi hệ thống.': 'Đã đăng xuất khỏi hệ thống.',
      'Lỗi tải dữ liệu: ': 'Lỗi tải dữ liệu: ',
      'Đã cập nhật Trung tâm Thông báo!': 'Đã cập nhật Trung tâm Thông báo!',
      'Không thể tải thông báo: ': 'Không thể tải thông báo: ',
      'Tất cả thông báo đều đã được đọc!': 'Tất cả thông báo đều đã được đọc!',
      'Vui lòng nhập Tiêu đề và Nội dung!': 'Vui lòng nhập Tiêu đề và Nội dung!',
      'Đã chọn sẵn ca trực. Chọn Trưởng nhận thay và nhập lý do nhé!':
        'Đã chọn sẵn ca trực. Chọn Trưởng nhận thay và nhập lý do nhé!',
      'Không có dữ liệu lịch để sao chép!': 'Không có dữ liệu lịch để sao chép!',
      'Đã sao chép lịch trực!': 'Đã sao chép lịch trực!',
      'Không thể truy cập bộ nhớ tạm.': 'Không thể truy cập bộ nhớ tạm.',
      'Chưa có lịch trực để xuất ảnh!': 'Chưa có lịch trực để xuất ảnh!',
      'Đã tải ảnh lịch trực (PNG)!': 'Đã tải ảnh lịch trực (PNG)!',
      'Tài khoản này không tham gia chia ca trực.':
        'Tài khoản này không tham gia chia ca trực.',
      'Không tìm thấy hồ sơ Trưởng trong DANH_SACH.':
        'Không tìm thấy hồ sơ Trưởng trong DANH_SACH.',
      'Vui lòng nhập đầy đủ: Tuần, Nội dung và Phân công Trưởng phụ trách!':
        'Vui lòng nhập đầy đủ: Tuần, Nội dung và Phân công Trưởng phụ trách!',
      'Không thể sao chép.': 'Không thể sao chép.',
      'Vui lòng tích chọn ít nhất 1 Trưởng!': 'Vui lòng tích chọn ít nhất 1 Trưởng!',
      'Vui lòng chọn Trưởng cần ghi nhận!': 'Vui lòng chọn Trưởng cần ghi nhận!',
      'Vui lòng chọn Ngày và nhập Lý do xin phép!':
        'Vui lòng chọn Ngày và nhập Lý do xin phép!',
      'Vui lòng chọn hoặc nhập Kỳ thu quỹ!': 'Vui lòng chọn hoặc nhập Kỳ thu quỹ!',
      'Vui lòng chọn Kỳ thu quỹ cần nhắc!': 'Vui lòng chọn Kỳ thu quỹ cần nhắc!',
      'Vui lòng chọn một ngày trên lịch!': 'Vui lòng chọn một ngày trên lịch!',
      'Họ và tên không được để trống!': 'Họ và tên không được để trống!',
      'Đã xuất Báo cáo Tổng kết CSV!': 'Đã xuất Báo cáo Tổng kết CSV!',
      'Đã xuất Sổ Quỹ 5k CSV!': 'Đã xuất Sổ Quỹ 5k CSV!',
      'Vui lòng nhập tên Học kỳ mới!': 'Vui lòng nhập tên Học kỳ mới!',
      'Vui lòng nhập đầy đủ Họ tên và Mã tài khoản!':
        'Vui lòng nhập đầy đủ Họ tên và Mã tài khoản!',
      'Vui lòng nhập Họ tên và Lý do!': 'Vui lòng nhập Họ tên và Lý do!',
      'Vui lòng nhập đầy đủ mật khẩu!': 'Vui lòng nhập đầy đủ mật khẩu!',
      'PIN mới phải có ít nhất 4 ký tự!': 'PIN mới phải có ít nhất 4 ký tự!',
      'Mật khẩu nhập lại không khớp!': 'Mật khẩu nhập lại không khớp!',

      // Tiêu đề hộp thoại xác nhận (askConfirm)
      'Xóa Giáo án / KHSH': 'Xóa Giáo án / KHSH',
      'Xóa hồ sơ Sa mạc / Tĩnh tâm': 'Xóa hồ sơ Sa mạc / Tĩnh tâm',
      'Thu hồi & Hoàn điểm Chuyên Cần': 'Thu hồi & Hoàn điểm Chuyên Cần',
      'Xóa bản ghi chuyên cần': 'Xóa bản ghi chuyên cần',
      'Chốt sổ thu Quỹ 5k Chi đoàn': 'Chốt sổ thu Quỹ 5k Chi đoàn',
      'Nhắc nhẹ đóng Quỹ 5k': 'Nhắc nhẹ đóng Quỹ 5k',
      'Xóa giao dịch Quỹ 5k': 'Xóa giao dịch Quỹ 5k',
      'Chia lịch tự động theo Tuần': 'Chia lịch tự động theo Tuần',
      'Chốt lịch vào LOG_TRUC & Gửi thông báo': 'Chốt lịch vào LOG_TRUC & Gửi thông báo',
      'Gửi Email & Chuông lịch trực': 'Gửi Email',
      'Sao lưu Zero-Loss lên Google Drive': 'Sao lưu ',
      'Liên kết tài khoản về chung Person_ID': 'Liên kết tài khoản ',
      'Khóa sổ Học kỳ Giáo lý': 'Khóa sổ Học kỳ Giáo lý',
      'Đồng bộ Zero-Loss & Master Person ID': 'Đồng bộ ',
    },

    /**
     * CÔNG TẮC ẨN / HIỆN TỪNG MỤC GIAO DIỆN (show: true = Hiện | show: false = Ẩn an toàn bằng CSS)
     * Lưu ý: Tuyệt đối không xóa ID trong HTML để giữ app hoạt động 100%.
     */
    AN_PHAN_TU_TUY_CHON: [
      {
        key: 'header_bell_notif',
        selector: '#btnNotificationBell',
        show: true,
        moTa: 'Nút Chuông Thông báo Hiệp thông trên thanh Header',
      },
      {
        key: 'header_leave_shortcut',
        selector: '#btnHeaderPhanHoi',
        show: true,
        moTa: 'Nút lối tắt Đơn xin phép & Đổi trực trên thanh Header',
      },
      {
        key: 'lich_communion_hub',
        selector: '#communionHubWidget',
        show: true,
        moTa: 'Khối Bảng tin Hiệp thông (Bổn mạng / Sinh nhật & Thông báo Xứ Đoàn)',
      },
      {
        key: 'lich_upcoming_banner',
        selector: '#myUpcomingBanner',
        show: true,
        moTa: 'Banner nhắc ca trực sắp tới của bản thân ở đầu Tab Lịch trực',
      },
      {
        key: 'lich_btn_my_schedule',
        selector: '#btnMySchedule',
        show: true,
        moTa: 'Nút lọc nhanh "Ca của tôi" ở Tab Lịch trực',
      },
      {
        key: 'khsh_subtab_training',
        selector: '#btnSubTabTraining',
        show: true,
        moTa: 'Tab phụ "Sa mạc & Lượng giá" trong Tab KHSH',
      },
      {
        key: 'discipline_subtab_leave',
        selector: '#btnSubTabLeave',
        show: true,
        moTa: 'Tab phụ "Đơn Phép & Đổi Trực" trong Tab Chuyên cần',
      },
      {
        key: 'quy_merge_dues_box',
        selector: '#boxAdminMergeDuesBtn',
        show: true,
        moTa: 'Khối Công cụ Hợp nhất Quỹ 5k trùng lặp (chỉ Admin thấy)',
      },
      {
        key: 'mgmt_subtab_reports',
        selector: '#btnMgmtTabReports',
        show: true,
        moTa: 'Tab phụ "Báo cáo Đoàn" trong Tab Quản lý',
      },
      {
        key: 'mgmt_subtab_super_admin',
        selector: '#btnMgmtTabSuperAdmin',
        show: true,
        moTa: 'Tab phụ "Super Admin" trong Tab Quản lý',
      },
      {
        key: 'nav_khsh',
        selector: '#navKHSH',
        show: true,
        moTa: 'Nút điều hướng Tab KHSH trên thanh đáy',
      },
      {
        key: 'nav_kyluat',
        selector: '#navKyLuat',
        show: true,
        moTa: 'Nút điều hướng Tab Chuyên cần trên thanh đáy',
      },
      {
        key: 'nav_quy',
        selector: '#navQuy',
        show: true,
        moTa: 'Nút điều hướng Tab Quỹ 5k trên thanh đáy',
      },
      {
        key: 'nav_quanly',
        selector: '#navThongKe',
        show: true,
        moTa: 'Nút điều hướng Tab Quản lý trên thanh đáy',
      },
    ],
  },

  // ==========================================================================
  // 11. QUẢN TRỊ PHÂN QUYỀN, VĂN BẢN HÀNH CHÍNH, HỒ SƠ MỞ RỘNG & SỔ THU CHI (V4)
  // ==========================================================================
  '11_QUAN_TRI_VAN_BAN_HO_SO_THU_CHI': {
    TEXTS: {
      // Tab con & Lối tắt Văn bản
      'Văn bản': 'Văn bản',
      'Phân quyền': 'Phân quyền',
      'Mở kho VB': 'Mở kho VB',
      'Đóng Quỹ 5k': 'Đóng Quỹ 5k',
      'Sổ Thu - Chi': 'Sổ Thu - Chi',
      'Sổ Thu - Chi & Quỹ Thực Tế': 'Sổ Thu - Chi',
      'Đối soát Quỹ': 'Đối soát Quỹ',

      // Sổ Thu - Chi & Thống kê Quỹ Thực Tế
      '1. Tổng Thu Quỹ 5k': '1. Tổng Thu Quỹ 5k',
      '2. Tồn Đầu & Thu Khác': '2. Tồn Đầu & Thu Khác',
      '3. Tổng Đã Chi': '3. Tổng Đã Chi',
      '4. TỒN QUỸ THỰC TẾ': '4. TỒN QUỸ THỰC TẾ',
      '+ Khai báo Thu': '+ Khai báo Thu',
      '- Khai báo Chi': '- Khai báo Chi',
      'Tồn đầu / ĐC': 'Tồn đầu / ĐC',
      'Tính lại & Đối soát Quỹ thực tế': 'Tính lại & Đối soát Quỹ thực tế',

      // Phân quyền & Tài khoản
      'Phân quyền & Tài khoản': 'Phân quyền & Tài khoản',
      '+ Tạo TK liên kết': '+ Tạo TK liên kết',
      'Cấp quyền': 'Cấp quyền',

      // Kho Văn bản Hành chính TNTT
      'Văn bản Hành chính TNTT': 'Văn bản Hành chính TNTT',
      'Văn bản Hành chính & Mục vụ TNTT': 'Văn bản Hành chính & Mục vụ TNTT',
      '⚙️ Mặc định': '⚙️ Mặc định',
      '+ Soạn Văn Bản': '+ Soạn Văn Bản',
      '+ Soạn Văn Bản Mới': '+ Soạn Văn Bản',
      'Mẫu nhanh:': 'Mẫu nhanh:',
      'Biên bản họp BĐH': 'Biên bản họp BĐH',
      'Xem & In A4': 'Xem & In A4',
      'In / Xuất PDF A4': 'In / Xuất PDF A4',
      'In / Xuất PDF chuẩn A4': 'In / Xuất PDF A4',
      'Tải Word (.doc)': 'Tải Word (.doc)',
      'Tải file Word (.doc)': 'Tải Word (.doc)',

      // Hồ sơ Cá nhân Mở rộng (Tab Cá nhân)
      'Mức độ hoàn thiện hồ sơ Huynh trưởng':
        'Mức độ hoàn thiện hồ sơ Huynh trưởng',
      'Liên hệ & Khẩn cấp': 'Liên hệ & Khẩn cấp',
      'LIÊN HỆ & KHẨN CẤP': 'LIÊN HỆ & KHẨN CẤP',
      'Hành trình TNTT & Năng khiếu': 'Hành trình TNTT & Năng khiếu',
      'TÊN THÁNH & BỔN MẠNG': 'TÊN THÁNH & BỔN MẠNG',
      'LỚP GIÁO LÝ PHỤ TRÁCH': 'LỚP GIÁO LÝ PHỤ TRÁCH',
      'SĐT & NGÀY TUYÊN HỨA': 'SĐT & NGÀY TUYÊN HỨA',
      'CHẾ ĐỘ TRỰC': 'CHẾ ĐỘ TRỰC',
    },
  },
};
