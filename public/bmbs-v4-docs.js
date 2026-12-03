/**
 * ============================================================================
 * BMBS V4 - PHÂN HỆ VĂN BẢN HÀNH CHÍNH & MỤC VỤ TNTT (public/bmbs-v4-docs.js)
 * Quy chuẩn Xứ Đoàn Lòng Chúa Thương Xót – Giáo Xứ Bến Siêu (Giáo phận Mỹ Tho)
 * - 2 Kiểu Header chuẩn mực (Nội bộ căn giữa & Trang trọng 2 cột + Logo + ✠✠✠)
 * - Công tắc Phôi Ghi Tay (………… / □) vs Văn Bản Hoàn Chỉnh (☑)
 * - Đồng bộ số liệu trực tiếp từ BMBS (Lịch trực, KHSH, Chuyên cần, Quỹ 5k)
 * - In PDF chuẩn A4 (20mm/20mm/20mm/25mm) & Xuất Word (.doc) nhúng Logo Base64
 * ============================================================================
 */
(function () {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  var IDENTITY_STORAGE_KEY = 'BMBS_DOCS_IDENTITY_V1';

  var DEFAULT_IDENTITY = {
    phongTraoFull: 'PHONG TRÀO THIẾU NHI THÁNH THỂ VIỆT NAM',
    phongTraoShort: 'THIẾU NHI THÁNH THỂ VIỆT NAM',
    giaoPhan: 'GIÁO PHẬN MỸ THO',
    giaoXu: 'GIÁO XỨ BẾN SIÊU',
    diaDanh: 'Bến Siêu',
    xuDoan: 'XỨ ĐOÀN LÒNG CHÚA THƯƠNG XÓT',
    logoUrl: '/logo.png',
    chaTuyenUyTitle: 'Lm. Anrê Phạm Ngọc Nhạn',
    chaTuyenUyName: 'Anrê Phạm Ngọc Nhạn',
    chaPhoName: 'Phaolô Nguyễn Minh Sang',
    doanTruongName: 'Maria Huỳnh Thị Ngọc Linh',
    thuKyThuQuyName: 'Maria Nguyễn Thị Minh Thùy',
  };

  var STANDARD_BRANCHES = ['Chiên', 'Ấu', 'Thiếu', 'Nghĩa'];
  var STANDARD_COMMITTEES = ['Ban kỷ luật', 'Ban kỹ thuật', 'Ban truyền thông'];

  var DOC_TYPES_META = {
    BIEN_BAN_HOP: { label: 'Biên bản họp định kỳ BĐH / Xứ đoàn', badge: 'Biên bản họp', defaultHeader: 'NOI_BO' },
    KE_HOACH: { label: 'Chương trình / Kế hoạch Hoạt động', badge: 'Kế hoạch / CT', defaultHeader: 'TRANG_TRONG' },
    PHIEU_THU: { label: 'Phiếu Thu Quỹ Xứ Đoàn', badge: 'Phiếu Thu', defaultHeader: 'NOI_BO' },
    PHIEU_CHI: { label: 'Phiếu Chi Quỹ Xứ Đoàn', badge: 'Phiếu Chi', defaultHeader: 'NOI_BO' },
    BIEN_BAN_KY_LUAT: { label: 'Biên bản Nhắc nhở & Đồng hành Kỷ luật', badge: 'BB Đồng hành KL', defaultHeader: 'NOI_BO' },
    QUYET_DINH_NHAN_SU: { label: 'Thông báo / Quyết định Nhân sự & Mục vụ', badge: 'TB / QĐ Nhân sự', defaultHeader: 'TRANG_TRONG' },
    BAO_CAO_TO_TRINH: { label: 'Tờ trình / Báo cáo Cha Tuyên Úy', badge: 'Báo cáo / Tờ trình', defaultHeader: 'TRANG_TRONG' },
  };

  var OPINION_GROUPS = [
    { key: 'Chiên', label: 'Ngành Chiên' },
    { key: 'Ấu', label: 'Ngành Ấu' },
    { key: 'Thiếu', label: 'Ngành Thiếu' },
    { key: 'Nghĩa', label: 'Ngành Nghĩa' },
    { key: 'Ban kỷ luật', label: 'Ban kỷ luật' },
    { key: 'Ban kỹ thuật', label: 'Ban kỹ thuật' },
    { key: 'Ban truyền thông', label: 'Ban truyền thông' },
  ];

  var DEFAULT_KE_HOACH_SECTIONS = [
    { roman: 'I', title: 'MỤC ĐÍCH – Ý NGHĨA', body: '', visible: true },
    { roman: 'II', title: 'THỜI GIAN – ĐỐI TƯỢNG', body: '', visible: true },
    { roman: 'III', title: 'NỘI DUNG VÀ THỂ LỆ', body: '', visible: true },
    { roman: 'IV', title: 'HƯỚNG DẪN CHI TIẾT / GỢI Ý', body: '', visible: true },
    { roman: 'V', title: 'PHÂN CÔNG VÀ TỔ CHỨC', body: '', visible: true },
    { roman: 'VI', title: 'LỜI MỜI GỌI', body: '', visible: true },
  ];

  var logoBase64Cache = null;

  function shared() {
    return window.__bmbsV4Shared || {};
  }

  function core() {
    var s = shared();
    return typeof s.core === 'function' ? s.core() : window.__bmbsCore || null;
  }

  function esc(str) {
    var s = shared();
    if (typeof s.esc === 'function') return s.esc(str);
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function fmtVND(val) {
    var s = shared();
    if (typeof s.fmtVND === 'function') return s.fmtVND(val);
    var num = Number(val || 0);
    return (Number.isFinite(num) ? Math.round(num) : 0).toLocaleString('vi-VN') + 'đ';
  }

  function fmtMoneyNum(val) {
    var num = Number(val || 0);
    return (Number.isFinite(num) ? Math.round(num) : 0).toLocaleString('vi-VN');
  }

  function todayStrVN() {
    var s = shared();
    if (typeof s.todayStrVN === 'function') return s.todayStrVN();
    var d = new Date();
    return (
      String(d.getDate()).padStart(2, '0') +
      '/' +
      String(d.getMonth() + 1).padStart(2, '0') +
      '/' +
      d.getFullYear()
    );
  }

  function docSoTienTiengViet(amt) {
    var s = shared();
    if (typeof s.docSoTienTiengViet === 'function') return s.docSoTienTiengViet(amt);
    return String(amt || 0) + ' đồng';
  }

  function getIdentityConfig() {
    try {
      var raw = localStorage.getItem(IDENTITY_STORAGE_KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          return Object.assign({}, DEFAULT_IDENTITY, parsed);
        }
      }
    } catch (e) {}
    return Object.assign({}, DEFAULT_IDENTITY);
  }

  function saveIdentityConfig(cfg) {
    try {
      localStorage.setItem(IDENTITY_STORAGE_KEY, JSON.stringify(Object.assign({}, DEFAULT_IDENTITY, cfg || {})));
    } catch (e) {}
  }

  function getDefaultHeaderStyleForType(loaiVb) {
    var meta = DOC_TYPES_META[loaiVb];
    return meta ? meta.defaultHeader : 'NOI_BO';
  }

  function normalizeHeaderStyle(rawStyle, loaiVb) {
    if (rawStyle === 'NOI_BO' || rawStyle === 'CO_BAN') return 'NOI_BO';
    if (rawStyle === 'TRANG_TRONG' || rawStyle === 'HANH_CHINH' || rawStyle === 'TNTT') {
      if (rawStyle === 'TNTT' && getDefaultHeaderStyleForType(loaiVb) === 'NOI_BO') return 'NOI_BO';
      return 'TRANG_TRONG';
    }
    return getDefaultHeaderStyleForType(loaiVb);
  }

  function parseDateParts(dateStr) {
    var raw = String(dateStr || '').trim();
    var m = raw.match(/(\d{1,2})\s*[\/\-.]\s*(\d{1,2})\s*[\/\-.]\s*(\d{2,4})/);
    if (m) {
      var y = m[3].length === 2 ? '20' + m[3] : m[3];
      return {
        dd: m[1].padStart(2, '0'),
        mm: m[2].padStart(2, '0'),
        yyyy: y,
      };
    }
    var iso = raw.match(/(\d{4})-(\d{1,2})-(\d{1,2})/);
    if (iso) {
      return {
        dd: iso[3].padStart(2, '0'),
        mm: iso[2].padStart(2, '0'),
        yyyy: iso[1],
      };
    }
    return null;
  }

  function formatBenSieuDate(dateStr, isBlank, diaDanh) {
    var place = diaDanh || getIdentityConfig().diaDanh || 'Bến Siêu';
    if (isBlank && !String(dateStr || '').trim()) {
      return place + ', ngày …… tháng …… năm 20……';
    }
    var parts = parseDateParts(dateStr);
    if (parts) {
      return place + ', ngày ' + parts.dd + ' tháng ' + parts.mm + ' năm ' + parts.yyyy;
    }
    if (String(dateStr || '').trim()) {
      return place + ', ngày ' + String(dateStr).trim();
    }
    return place + ', ngày …… tháng …… năm 20……';
  }

  function chk(flag, isBlank) {
    if (isBlank && !flag) return '□';
    return flag ? '☑' : '□';
  }

  var DOTTED_LINE_STR =
    '……………………………………………………………………………………………………………………………………';

  function renderDottedLines(count) {
    var n = Math.max(1, Number(count) || 2);
    var html = '';
    for (var i = 0; i < n; i++) {
      html += '<div class="v4-a4-dotted-line">' + DOTTED_LINE_STR + '</div>';
    }
    return html;
  }

  function renderFieldOrDots(text, isBlank, lineCount, extraStyle) {
    var trimmed = String(text || '').trim();
    if (!trimmed) {
      if (isBlank) return renderDottedLines(lineCount || 2);
      return '<p class="v4-a4-muted-empty" style="font-style:italic;color:#475569;margin:2px 0;' + (extraStyle || '') + '"><i>(Không có / Chưa cập nhật)</i></p>';
    }
    return (
      '<div class="v4-a4-para" style="white-space:pre-line;text-align:justify;line-height:1.35;margin:3px 0;' +
      (extraStyle || '') +
      '">' +
      esc(trimmed) +
      '</div>'
    );
  }

  function normalizeNorm(str) {
    return String(str || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/Đ/g, 'D')
      .trim()
      .toLowerCase();
  }

  function getLogoBase64DataUrl() {
    if (logoBase64Cache) return Promise.resolve(logoBase64Cache);
    var id = getIdentityConfig();
    var src = id.logoUrl || '/logo.png';
    if (src.indexOf('data:image/') === 0) {
      logoBase64Cache = src;
      return Promise.resolve(src);
    }
    return fetch(src)
      .then(function (resp) {
        if (!resp.ok) throw new Error('Logo fetch failed');
        return resp.blob();
      })
      .then(function (blob) {
        return new Promise(function (resolve, reject) {
          var reader = new FileReader();
          reader.onloadend = function () {
            logoBase64Cache = String(reader.result || '');
            resolve(logoBase64Cache);
          };
          reader.onerror = reject;
          reader.readAsDataURL(blob);
        });
      })
      .catch(function () {
        return '';
      });
  }

  // ==========================================================================
  // 2 KIỂU QUỐC HIỆU / TIÊU ĐỀ CHUẨN XỨ ĐOÀN BẾN SIÊU
  // ==========================================================================
  function renderA4HeaderBlock(headerStyle, soHieu, ngayLap, titleText, subtitleText, themeText, isBlank) {
    var id = getIdentityConfig();
    var mode = normalizeHeaderStyle(headerStyle, '');

    if (mode === 'TRANG_TRONG') {
      var logoSrc = id.logoUrl || '/logo.png';
      return (
        '<div class="v4-a4-header-formal">' +
        '  <table class="v4-a4-no-border" style="width:100%;border:none;border-collapse:collapse;margin:0 0 6px;">' +
        '    <tr>' +
        '      <td style="border:none;width:52%;text-align:center;vertical-align:top;padding:0 4px;">' +
        '        <div style="font-size:11.5pt;font-weight:700;text-transform:uppercase;">' + esc(id.phongTraoShort) + '</div>' +
        '        <div style="font-size:12pt;font-weight:700;text-transform:uppercase;margin-top:2px;">' + esc(id.xuDoan) + '</div>' +
        '      </td>' +
        '      <td style="border:none;width:48%;text-align:center;vertical-align:top;padding:0 4px;">' +
        '        <div style="font-size:11.5pt;font-weight:700;text-transform:uppercase;">' + esc(id.giaoPhan) + '</div>' +
        '        <div style="font-size:12pt;font-weight:700;text-transform:uppercase;margin-top:2px;">' + esc(id.giaoXu) + '</div>' +
        '      </td>' +
        '    </tr>' +
        '  </table>' +
        '  <div style="text-align:center;margin:6px 0 8px;">' +
        '    <img src="' + esc(logoSrc) + '" alt="Logo Xứ Đoàn" width="82" height="82" class="v4-a4-logo-img" style="width:82px;height:82px;object-fit:contain;border-radius:50%;display:block;margin:0 auto;" />' +
        '  </div>' +
        (titleText
          ? '<h2 style="text-align:center;font-size:15.5pt;font-weight:700;text-transform:uppercase;margin:4px 0 3px;line-height:1.3;">' + esc(titleText) + '</h2>'
          : '') +
        (subtitleText
          ? '<div style="text-align:center;font-size:13pt;font-weight:700;text-transform:uppercase;margin:2px 0;">' + esc(subtitleText) + '</div>'
          : '') +
        (themeText
          ? '<div style="text-align:center;font-size:13pt;font-weight:700;font-style:italic;margin:4px 0;">“' + esc(themeText) + '”</div>'
          : '') +
        '  <div style="text-align:center;font-size:13pt;margin:6px 0 12px;letter-spacing:3px;">✠✠✠</div>' +
        (soHieu
          ? '<div style="text-align:center;font-size:11pt;margin:-6px 0 10px;">Số hiệu: <b>' + esc(soHieu) + '</b></div>'
          : '') +
        '</div>'
      );
    }

    // Kiểu 1: Header Nội bộ căn giữa
    return (
      '<div class="v4-a4-header-internal" style="margin-bottom:10px;">' +
      '  <div style="text-align:center;line-height:1.35;">' +
      '    <div style="font-size:12.5pt;font-weight:700;text-transform:uppercase;">' + esc(id.phongTraoFull) + '</div>' +
      '    <div style="font-size:13pt;font-weight:700;text-transform:uppercase;">' + esc(id.xuDoan) + ' – ' + esc(id.giaoXu) + '</div>' +
      '    <div style="font-size:12.5pt;font-weight:700;margin:2px 0;">***</div>' +
      '  </div>' +
      '  <table class="v4-a4-no-border" style="width:100%;border:none;border-collapse:collapse;margin:4px 0 6px;">' +
      '    <tr>' +
      '      <td style="border:none;padding:0;text-align:left;font-size:11.5pt;">' +
      (soHieu ? 'Số: <b>' + esc(soHieu) + '</b>' : '') +
      '      </td>' +
      '      <td style="border:none;padding:0;text-align:right;font-style:italic;font-size:12.5pt;">' +
      esc(formatBenSieuDate(ngayLap, isBlank, id.diaDanh)) +
      '      </td>' +
      '    </tr>' +
      '  </table>' +
      (titleText
        ? '<h2 style="text-align:center;font-size:15pt;font-weight:700;text-transform:uppercase;margin:6px 0 10px;line-height:1.3;">' + esc(titleText) + '</h2>'
        : '') +
      '</div>'
    );
  }

  // ==========================================================================
  // DỮ LIỆU MẪU NHANH (QUICK PRESETS) & DEFAULTS
  // ==========================================================================
  function createEmptyTaskRow() {
    return { congViec: '', phuTrach: '', phoiHop: '', hanHoanThanh: '' };
  }

  function createEmptyStaffRow() {
    return { hoTen: '', capBac: '', nhiemVu: '', ghiChu: '' };
  }

  function createEmptyScheduleRow() {
    return { thoiGian: '', noiDung: '', phuTrach: '' };
  }

  function cloneSectionsDefault() {
    return DEFAULT_KE_HOACH_SECTIONS.map(function (s) {
      return Object.assign({}, s);
    });
  }

  function buildPresetData(presetKey) {
    var id = getIdentityConfig();
    if (presetKey === 'XMAS_GIFT_EXCHANGE') {
      return {
        templateType: 'KE_HOACH',
        headerStyle: 'TRANG_TRONG',
        paperMode: 'COMPLETE',
        blankLines: 3,
        tieuDe: 'CHƯƠNG TRÌNH TRAO ĐỔI QUÀ GIÁNG SINH',
        doiTuongApDung: 'DÀNH CHO HUYNH TRƯỞNG – DỰ TRƯỞNG',
        chuDeChuongTrinh: 'Trao món quà nhỏ – Gửi yêu thương lớn',
        ngayLap: todayStrVN(),
        phamViNganh: 'TOAN_DOAN',
        khSections: [
          {
            roman: 'I',
            title: 'MỤC ĐÍCH – Ý NGHĨA',
            visible: true,
            body:
              '- Tạo bầu khí hiệp thông, vui tươi và gắn kết tình huynh đệ giữa các Huynh trưởng – Dự trưởng trong Xứ đoàn dịp Mừng Chúa Giáng Sinh.\n- Trao gửi những món quà nhỏ mang thông điệp yêu thương, nâng đỡ tinh thần phục vụ trong năm mục vụ mới.',
          },
          {
            roman: 'II',
            title: 'THỜI GIAN – ĐỐI TƯỢNG',
            visible: true,
            body:
              '1. Thời gian phát động & bốc thăm nhận tên: Chúa Nhật ngày 07/12/2026 (sau Thánh Lễ Thiếu Nhi).\n' +
              '2. Hạn chót nộp quà về Ban Tổ chức: Thứ Bảy ngày 20/12/2026.\n' +
              '3. Thời gian tổ chức chương trình chính thức: 19g30, Thứ Hai ngày 22/12/2026.\n' +
              '4. Đối tượng tham gia: Toàn thể Huynh trưởng, Dự trưởng thuộc 4 Ngành (Chiên, Ấu, Thiếu, Nghĩa) và Ban Điều hành Xứ đoàn.\n' +
              '5. Địa điểm tổ chức: Khuôn viên Nhà xứ Giáo xứ Bến Siêu.',
          },
          {
            roman: 'III',
            title: 'NỘI DUNG VÀ THỂ LỆ',
            visible: true,
            body:
              '1. Mỗi thành viên chuẩn bị 01 phần quà trị giá từ 50.000đ đến 80.000đ, gói bọc lịch sự kèm thiệp chúc Giáng Sinh.\n' +
              '2. Ban Tổ chức tiến hành bốc thăm ẩn danh (“Thiên Thần Giáng Sinh”); người tặng giữ bí mật đến đêm trao quà chính thức.\n' +
              '3. Trên hộp quà ghi rõ tên Thánh & Họ tên người nhận và tên Ngành sinh hoạt.',
          },
          {
            roman: 'IV',
            title: 'HƯỚNG DẪN CHI TIẾT / GỢI Ý',
            visible: true,
            body:
              '- Gợi ý quà tặng thiết thực: Sách thiêng liêng, bình giữ nhiệt, sổ tay, dây đeo thẻ TNTT, vớ ấm, nến thơm hoặc vật dụng học tập/giảng dạy Giáo lý.\n' +
              '- Không tặng thực phẩm nhanh hỏng hoặc vật dụng sắc nhọn, kém trang nhã.',
          },
          {
            roman: 'V',
            title: 'PHÂN CÔNG VÀ TỔ CHỨC',
            visible: true,
            body:
              '- Ban Điều hành Xứ đoàn điều phối chung và duyệt kịch bản đêm Giáng Sinh.\n' +
              '- Ban kỹ thuật chuẩn bị âm thanh, ánh sáng, trang trí hang đá sân khấu.\n' +
              '- Ban truyền thông phụ trách quay phim, chụp ảnh lưu niệm toàn Xứ đoàn.\n' +
              '- Trưởng các Ngành đôn đốc 100% Dự trưởng, Huynh trưởng tham dự đầy đủ.',
          },
          {
            roman: 'VI',
            title: 'LỜI MỜI GỌI',
            visible: true,
            body:
              'Ước mong từng món quà trao đi trong Mùa Giáng Sinh năm nay sẽ trở thành dấu chỉ bình an của Chúa Hài Đồng giữa lòng Xứ đoàn Lòng Chúa Thương Xót. Thân mời quý Trưởng hưởng ứng nhiệt thành và đúng hạn.',
          },
        ],
        showScheduleTable: false,
        showBudgetTable: false,
        showTaskTable: false,
        khScheduleRows: [
          { thoiGian: '19g30', noiDung: 'Tập trung, cầu nguyện khai mạc & múa cử điệu', phuTrach: 'Ban Điều Hành' },
          { thoiGian: '20g00', noiDung: 'Sinh hoạt trò chơi & Khui quà Thiên Thần Giáng Sinh', phuTrach: '4 Ngành & Ban Truyền thông' },
        ],
        duTruKinhPhi: [{ item: 'Trang trí & nước uống liên hoan', qty: 1, unitPrice: 300000 }],
        taskRows: [createEmptyTaskRow()],
        includeSignatureNames: true,
      };
    }

    // Default Preset: BIEN_BAN_HOP_BDH
    return {
      templateType: 'BIEN_BAN_HOP',
      headerStyle: 'NOI_BO',
      paperMode: 'COMPLETE',
      blankLines: 2,
      tieuDe: 'BIÊN BẢN HỌP ĐỊNH KỲ BAN ĐIỀU HÀNH XỨ ĐOÀN',
      ngayLap: todayStrVN(),
      phamViNganh: 'TOAN_DOAN',
      gioBatDau: '19g30',
      diaDiem: 'Phòng họp nhà xứ',
      attChaTuyenUyName: id.chaTuyenUyName,
      attChaTuyenUyPresent: false,
      attChaPhoName: id.chaPhoName,
      attChaPhoPresent: false,
      attChuToaName: id.doanTruongName,
      attChuToaPresent: true,
      attThuKyName: id.thuKyThuQuyName,
      attThuKyPresent: true,
      thanhPhanThamDu: '',
      nguoiVang: '',
      includeHuanTu: false,
      huanTuMuc1: '',
      huanTuMuc2: '',
      evalLichNgayThuong: 'Các Trưởng trực còi T2–T6 thực hiện tương đối đều đặn theo phân công.',
      evalLichChuaNhat: 'Trực còi Sáng – Chiều, trực mic nghi thức chào cờ, cầm cờ Xứ đoàn và hầu cờ ổn định.',
      evalLichViPham: '',
      khshDungHanChien: true,
      khshDungHanAu: true,
      khshDungHanThieu: true,
      khshDungHanNghia: true,
      khshTreHan: '',
      khshNhanXet: 'Các bài giáo án có đầu tư kỹ năng & sinh hoạt phù hợp lứa tuổi.',
      quyKyThu: '',
      quyThucThu: 0,
      quyTienMat: 0,
      quyChuyenKhoan: 0,
      quyLuyKe: 0,
      quyChuaDong: '',
      keHoachHoaThieng: '',
      keHoachSuKien: '',
      tenKeHoachPhanCong: 'Sinh hoạt Chúa Nhật & Các hoạt động tháng tới',
      taskRows: [
        { congViec: 'Kiểm tra lịch trực & nhắc nhở T2–T6', phuTrach: id.doanTruongName, phoiHop: 'Ban kỷ luật', hanHoanThanh: 'Hàng tuần' },
        { congViec: 'Tổng hợp Quỹ 5k & Sổ Thu-Chi', phuTrach: id.thuKyThuQuyName, phoiHop: 'Thủ quỹ Ngành', hanHoanThanh: 'Chúa Nhật' },
      ],
      opinionsEnabled: {
        'Chiên': true,
        'Ấu': true,
        'Thiếu': true,
        'Nghĩa': true,
        'Ban kỷ luật': true,
        'Ban kỹ thuật': true,
        'Ban truyền thông': true,
      },
      opinions: {},
      giaiDapQuyetNghi: '',
      gioKetThuc: '21g00',
    };
  }

  // ==========================================================================
  // TRÌNH RENDER HTML A4 CHUẨN MỰC CHO CẢ 7 LOẠI VĂN BẢN
  // ==========================================================================
  function generateSignatureBlockHtml(cols, compact) {
    var colWidth = (100 / cols.length).toFixed(2) + '%';
    var spaceBr = compact ? '<br/><br/>' : '<br/><br/><br/>';
    return (
      '<div class="v4-a4-sig-block" style="margin-top:18px;page-break-inside:avoid;break-inside:avoid;">' +
      '<table class="v4-a4-sig-table" style="width:100%;border:none;border-collapse:collapse;">' +
      '  <tr>' +
      cols
        .map(function (c) {
          return (
            '<td style="border:none;text-align:center;vertical-align:top;width:' +
            colWidth +
            ';padding:4px 6px;">' +
            '  <div style="font-weight:700;text-transform:uppercase;font-size:11.5pt;">' + esc(c.title) + '</div>' +
            '  <div style="font-style:italic;font-size:10.5pt;margin-top:1px;">' + esc(c.sub || '(Ký và ghi rõ họ tên)') + '</div>' +
            spaceBr +
            (c.name ? '<div style="font-weight:700;font-size:12pt;margin-top:4px;">' + esc(c.name) + '</div>' : '<div style="height:14px;"></div>') +
            '</td>'
          );
        })
        .join('') +
      '  </tr>' +
      '</table>' +
      '</div>'
    );
  }

  function generateA4HtmlFromForm(loaiVb, rawData, soHieu) {
    var id = getIdentityConfig();
    var fd = rawData || {};
    var isBlank = fd.paperMode === 'BLANK_PAPER';
    var lineN = Number(fd.blankLines) || 2;
    var headerStyle = normalizeHeaderStyle(fd.headerStyle, loaiVb);

    var titleStr = String(fd.tieuDe || '').trim();
    if (!titleStr) {
      if (loaiVb === 'PHIEU_THU') titleStr = 'PHIẾU THU QUỸ XỨ ĐOÀN';
      else if (loaiVb === 'PHIEU_CHI') titleStr = 'PHIẾU CHI QUỸ XỨ ĐOÀN';
      else if (loaiVb === 'BIEN_BAN_HOP') titleStr = 'BIÊN BẢN HỌP ĐỊNH KỲ BAN ĐIỀU HÀNH';
      else if (loaiVb === 'BIEN_BAN_KY_LUAT') titleStr = 'BIÊN BẢN NHẮC NHỞ & ĐỒNG HÀNH KỶ LUẬT';
      else if (loaiVb === 'KE_HOACH') titleStr = 'CHƯƠNG TRÌNH / KẾ HOẠCH HOẠT ĐỘNG';
      else if (loaiVb === 'QUYET_DINH_NHAN_SU') titleStr = 'THÔNG BÁO PHÂN CÔNG NHÂN SỰ & MỤC VỤ';
      else titleStr = 'BÁO CÁO TỔNG KẾT / TỜ TRÌNH CHA TUYÊN ÚY';
    }

    var headerHtml = renderA4HeaderBlock(
      headerStyle,
      soHieu,
      fd.ngayLap,
      titleStr,
      fd.doiTuongApDung || '',
      fd.chuDeChuongTrinh || fd.cauLoiChua || '',
      isBlank
    );

    var body = '';

    // ------------------------------------------------------------------------
    // MẪU A: BIÊN BẢN HỌP ĐỊNH KỲ BAN ĐIỀU HÀNH / XỨ ĐOÀN
    // ------------------------------------------------------------------------
    if (loaiVb === 'BIEN_BAN_HOP') {
      // Tương thích văn bản cũ chỉ có noiDungChinh / ketLuanPhanCong
      var isLegacyMeeting =
        !fd.gioBatDau &&
        !fd.diaDiem &&
        fd.attChaTuyenUyPresent === undefined &&
        fd.evalLichNgayThuong === undefined &&
        (fd.noiDungChinh || fd.ketLuanPhanCong);

      if (isLegacyMeeting) {
        body =
          '<p><b>Thời gian & Địa điểm:</b> ' + esc(fd.thoiGianDiaDiem || '') + '</p>' +
          '<p><b>Chủ tọa:</b> ' + esc(fd.chuToa || id.doanTruongName) + ' &nbsp;|&nbsp; <b>Thư ký:</b> ' + esc(fd.thuKy || id.thuKyThuQuyName) + '</p>' +
          '<p><b>Thành phần tham dự:</b> ' + esc(fd.thanhPhanThamDu || '') + '</p>' +
          (fd.nguoiVang ? '<p><b>Vắng mặt:</b> ' + esc(fd.nguoiVang) + '</p>' : '') +
          '<p><b>I. Nội dung trao đổi:</b></p>' +
          renderFieldOrDots(fd.noiDungChinh, isBlank, lineN) +
          '<p><b>II. Kết luận & Phân công nhiệm vụ:</b></p>' +
          renderFieldOrDots(fd.ketLuanPhanCong, isBlank, lineN) +
          generateSignatureBlockHtml([
            { title: 'XÁC NHẬN CỦA CHA TUYÊN ÚY', name: id.chaTuyenUyTitle },
            { title: 'TM. BAN ĐIỀU HÀNH', name: fd.chuToa || id.doanTruongName },
            { title: 'THƯ KÝ CUỘC HỌP', name: fd.thuKy || id.thuKyThuQuyName },
          ]);
      } else {
        var dateParts = parseDateParts(fd.ngayLap);
        var startClock = String(fd.gioBatDau || '').trim();
        var startHour = '……';
        var startMin = '……';
        var clockMatch = startClock.match(/(\d{1,2})\s*[gh:]\s*(\d{0,2})/i);
        if (clockMatch) {
          startHour = clockMatch[1];
          startMin = (clockMatch[2] || '00').padStart(2, '0');
        }
        var timeSentence =
          'Bắt đầu lúc ' +
          esc(startHour) +
          ' giờ ' +
          esc(startMin) +
          ', ngày ' +
          (dateParts ? esc(dateParts.dd) : '……') +
          ' tháng ' +
          (dateParts ? esc(dateParts.mm) : '……') +
          ' năm ' +
          (dateParts ? esc(dateParts.yyyy) : '20……') +
          '.';

        var sectionIdx = 1;
        var part1 =
          '<p style="font-weight:700;text-transform:uppercase;margin:10px 0 4px;">' + (sectionIdx++) + '. THÔNG TIN CHUNG & THÀNH PHẦN THAM DỰ</p>' +
          '<p style="margin:2px 0;"><b>- Thời gian:</b> ' + timeSentence + '</p>' +
          '<p style="margin:2px 0;"><b>- Địa điểm:</b> ' +
          (String(fd.diaDiem || '').trim() ? esc(fd.diaDiem) : isBlank ? '…………………………………………………………………………' : 'Phòng họp nhà xứ') +
          '</p>' +
          '<p style="margin:4px 0 2px;"><b>- Thành phần hiện diện:</b></p>' +
          '<ul style="margin:2px 0 4px 18px;padding:0;list-style-type:disc;">' +
          '  <li>Cha Tuyên Úy: <b>' + esc(fd.attChaTuyenUyName || id.chaTuyenUyName) + '</b> — Hiện diện ' + chk(fd.attChaTuyenUyPresent, isBlank) + '</li>' +
          '  <li>Cha phó: <b>' + esc(fd.attChaPhoName || id.chaPhoName) + '</b> — Hiện diện ' + chk(fd.attChaPhoPresent, isBlank) + '</li>' +
          '  <li>Chủ tọa (Đoàn Trưởng): <b>' + esc(fd.attChuToaName || id.doanTruongName) + '</b> — Hiện diện ' + chk(fd.attChuToaPresent, isBlank) + '</li>' +
          '  <li>Thư ký – thủ quỹ ghi biên bản: <b>' + esc(fd.attThuKyName || id.thuKyThuQuyName) + '</b> — Hiện diện ' + chk(fd.attThuKyPresent, isBlank) + '</li>' +
          '</ul>' +
          (String(fd.thanhPhanThamDu || '').trim() || isBlank
            ? '<p style="margin:2px 0;"><b>- Huynh trưởng / Trưởng Ngành & Ban tham dự:</b></p>' + renderFieldOrDots(fd.thanhPhanThamDu, isBlank, 2)
            : '') +
          (String(fd.nguoiVang || '').trim() || isBlank
            ? '<p style="margin:2px 0;"><b>- Vắng mặt (có phép / không phép):</b></p>' + renderFieldOrDots(fd.nguoiVang, isBlank, 1)
            : '');

        var part2 = '';
        if (fd.includeHuanTu) {
          part2 =
            '<p style="font-weight:700;text-transform:uppercase;margin:10px 0 4px;">' + (sectionIdx++) + '. HUẤN TỪ ĐẦU GIỜ CỦA QUÝ CHA</p>' +
            '<p style="margin:2px 0;"><b>1. Định hướng mục vụ & đời sống thiêng liêng của Huynh trưởng và Thiếu nhi:</b></p>' +
            renderFieldOrDots(fd.huanTuMuc1, isBlank, lineN) +
            '<p style="margin:4px 0 2px;"><b>2. Lưu ý khác:</b></p>' +
            renderFieldOrDots(fd.huanTuMuc2, isBlank, 2);
        }

        var part3 =
          '<p style="font-weight:700;text-transform:uppercase;margin:10px 0 4px;">' + (sectionIdx++) + '. LƯỢNG GIÁ CÔNG TÁC THÁNG / KỲ QUA</p>' +
          '<p style="margin:4px 0 2px;font-weight:700;">3.1. Công tác Lịch Trực & Phụng Vụ Tuần:</p>' +
          '<p style="margin:2px 0;">- Ngày thường (Trực còi T2–T6): ' + (String(fd.evalLichNgayThuong || '').trim() ? esc(fd.evalLichNgayThuong) : '') + '</p>' +
          (!String(fd.evalLichNgayThuong || '').trim() && isBlank ? renderDottedLines(1) : '') +
          '<p style="margin:2px 0;">- Chúa Nhật (Trực còi Sáng – Chiều, Trực mic nghi thức chào cờ, Cầm cờ Xứ đoàn, Hầu cờ): ' + (String(fd.evalLichChuaNhat || '').trim() ? esc(fd.evalLichChuaNhat) : '') + '</p>' +
          (!String(fd.evalLichChuaNhat || '').trim() && isBlank ? renderDottedLines(1) : '') +
          '<p style="margin:2px 0;">- Các trường hợp trễ ca / bỏ ca trực không báo trước:</p>' +
          renderFieldOrDots(fd.evalLichViPham, isBlank, 2) +
          '<p style="margin:6px 0 2px;font-weight:700;">3.2. Chương trình Sinh hoạt & Giáo án Tuần:</p>' +
          '<p style="margin:2px 0;">- Ngành nộp đúng hạn: ' +
          'Chiên ' + chk(fd.khshDungHanChien, isBlank) + ' &nbsp;|&nbsp; ' +
          'Ấu ' + chk(fd.khshDungHanAu, isBlank) + ' &nbsp;|&nbsp; ' +
          'Thiếu ' + chk(fd.khshDungHanThieu, isBlank) + ' &nbsp;|&nbsp; ' +
          'Nghĩa ' + chk(fd.khshDungHanNghia, isBlank) +
          '</p>' +
          '<p style="margin:2px 0;">- Ngành / Chi đoàn nộp trễ hạn:</p>' +
          renderFieldOrDots(fd.khshTreHan, isBlank, 1) +
          '<p style="margin:2px 0;">- Nhận xét chuyên môn (Phong trào – Kỹ năng – Sinh hoạt):</p>' +
          renderFieldOrDots(fd.khshNhanXet, isBlank, 2) +
          '<p style="margin:6px 0 2px;font-weight:700;">3.3. Báo cáo Tài chính & Sổ Thu Quỹ 5k:</p>' +
          '<p style="margin:2px 0;">- Kỳ thu quỹ áp dụng: <b>' +
          (String(fd.quyKyThu || '').trim() ? esc(fd.quyKyThu) : '………………………………') +
          '</b> (Định mức: 5.000đ/tuần)</p>' +
          '<p style="margin:2px 0;">- Tổng thực thu trong kỳ: <b>' +
          (Number(fd.quyThucThu || 0) > 0 || !isBlank ? fmtMoneyNum(fd.quyThucThu) : '…………………') +
          ' VNĐ</b> (Trong đó: Tiền mặt <b>' +
          (Number(fd.quyTienMat || 0) > 0 || !isBlank ? fmtMoneyNum(fd.quyTienMat) : '……………') +
          ' VNĐ</b> | Chuyển khoản <b>' +
          (Number(fd.quyChuyenKhoan || 0) > 0 || !isBlank ? fmtMoneyNum(fd.quyChuyenKhoan) : '……………') +
          ' VNĐ</b>)</p>' +
          '<p style="margin:2px 0;">- Tổng quỹ lũy kế hiện tại trên BMBS: <b>' +
          (Number(fd.quyLuyKe || 0) > 0 || !isBlank ? fmtMoneyNum(fd.quyLuyKe) : '………………………') +
          ' VNĐ</b></p>' +
          '<p style="margin:2px 0;">- Các trường hợp chưa đóng quỹ:</p>' +
          renderFieldOrDots(fd.quyChuaDong, isBlank, 2);

        var tRows = Array.isArray(fd.taskRows) ? fd.taskRows.filter(function (r) {
          return r && (r.congViec || r.phuTrach || r.phoiHop || r.hanHoanThanh);
        }) : [];
        var minBlankTaskRows = isBlank ? 5 : 1;
        var taskDisplayRows = tRows.slice();
        while (isBlank && taskDisplayRows.length < minBlankTaskRows) {
          taskDisplayRows.push(createEmptyTaskRow());
        }
        var taskTableHtml =
          '<p style="margin:6px 0 4px;font-weight:700;">- Bảng Phân Công Nhiệm Vụ Cụ Thể cho kế hoạch: ' +
          (String(fd.tenKeHoachPhanCong || '').trim() ? esc(fd.tenKeHoachPhanCong) : '………………………………………………') +
          '</p>' +
          '<table class="v4-a4-table">' +
          '  <thead><tr>' +
          '    <th style="width:7%;text-align:center;">STT</th>' +
          '    <th style="width:37%;">Đầu việc triển khai</th>' +
          '    <th style="width:22%;">Người phụ trách chính</th>' +
          '    <th style="width:18%;">Phối hợp</th>' +
          '    <th style="width:16%;">Hạn hoàn thành</th>' +
          '  </tr></thead><tbody>' +
          (taskDisplayRows.length > 0
            ? taskDisplayRows
                .map(function (r, idx) {
                  var hCell = isBlank && !r.congViec ? '&nbsp;<br/>&nbsp;' : esc(r.congViec || '');
                  return (
                    '<tr>' +
                    '<td style="text-align:center;">' + (idx + 1) + '</td>' +
                    '<td>' + hCell + '</td>' +
                    '<td>' + esc(r.phuTrach || '') + '</td>' +
                    '<td>' + esc(r.phoiHop || '') + '</td>' +
                    '<td>' + esc(r.hanHoanThanh || '') + '</td>' +
                    '</tr>'
                  );
                })
                .join('')
            : '<tr><td colspan="5" style="text-align:center;font-style:italic;">(Chưa có đầu việc phân công)</td></tr>') +
          '  </tbody></table>';

        var part4 =
          '<p style="font-weight:700;text-transform:uppercase;margin:10px 0 4px;">' + (sectionIdx++) + '. PHƯƠNG HƯỚNG & TRIỂN KHAI KẾ HOẠCH TUẦN / THÁNG TỚI</p>' +
          '<p style="margin:2px 0;"><b>- Chiến dịch Hoa Thiêng / Chủ đề tháng:</b></p>' +
          renderFieldOrDots(fd.keHoachHoaThieng, isBlank, 2) +
          '<p style="margin:2px 0;"><b>- Sự kiện trọng tâm:</b></p>' +
          renderFieldOrDots(fd.keHoachSuKien, isBlank, 2) +
          taskTableHtml;

        var opEnabled = fd.opinionsEnabled || {};
        var opData = fd.opinions || {};
        var opHtml = OPINION_GROUPS.filter(function (g) {
          return opEnabled[g.key] !== false;
        })
          .map(function (g) {
            var val = opData[g.key] || '';
            return (
              '<p style="margin:3px 0 1px;"><b>+ ' + esc(g.label) + ':</b> ' +
              (String(val).trim() ? esc(val) : '') +
              '</p>' +
              (!String(val).trim() ? (isBlank ? renderDottedLines(1) : '<p style="margin:0 0 2px 12px;color:#475569;"><i>Không có ý kiến phát sinh</i></p>') : '')
            );
          })
          .join('');

        var part5 =
          '<p style="font-weight:700;text-transform:uppercase;margin:10px 0 4px;">' + (sectionIdx++) + '. Ý KIẾN ĐÓNG GÓP TỪ CÁC NGÀNH & CÁC BAN ĐẶC TRÁCH</p>' +
          opHtml +
          '<p style="margin:6px 0 2px;"><b>- Giải đáp & Quyết nghị thống nhất của Cha Tuyên Úy và Ban Điều Hành:</b></p>' +
          renderFieldOrDots(fd.giaiDapQuyetNghi, isBlank, lineN);

        var endClock = String(fd.gioKetThuc || '').trim();
        var endHour = '……';
        var endMin = '……';
        var endMatch = endClock.match(/(\d{1,2})\s*[gh:]\s*(\d{0,2})/i);
        if (endMatch) {
          endHour = endMatch[1];
          endMin = (endMatch[2] || '00').padStart(2, '0');
        }
        var part6 =
          '<p style="margin:10px 0 4px;font-style:italic;text-align:justify;">Cuộc họp kết thúc vào lúc ' +
          esc(endHour) +
          ' giờ ' +
          esc(endMin) +
          ' cùng ngày. Biên bản được thông qua trước toàn thể Ban điều hành, lưu trữ tại hồ sơ Thư ký.</p>' +
          generateSignatureBlockHtml([
            { title: 'XÁC NHẬN CỦA CHA TUYÊN ÚY', name: id.chaTuyenUyTitle },
            { title: 'TM. BAN ĐIỀU HÀNH', name: fd.attChuToaName || id.doanTruongName },
            { title: 'THƯ KÝ CUỘC HỌP', name: fd.attThuKyName || id.thuKyThuQuyName },
          ]);

        body = part1 + part2 + part3 + part4 + part5 + part6;
      }

    // ------------------------------------------------------------------------
    // MẪU B: CHƯƠNG TRÌNH / KẾ HOẠCH HOẠT ĐỘNG PHONG TRÀO
    // ------------------------------------------------------------------------
    } else if (loaiVb === 'KE_HOACH') {
      var sections = Array.isArray(fd.khSections) && fd.khSections.length > 0
        ? fd.khSections
        : null;

      if (!sections) {
        // Hỗ trợ văn bản cũ lưu mucDich / thoiGianDiaDiem / phanCongNhanSu / noiDungChinh
        sections = [
          { roman: 'I', title: 'MỤC ĐÍCH – Ý NGHĨA', body: fd.mucDich || '', visible: true },
          { roman: 'II', title: 'THỜI GIAN – ĐỐI TƯỢNG', body: fd.thoiGianDiaDiem || '', visible: true },
          { roman: 'III', title: 'NỘI DUNG VÀ THỂ LỆ', body: fd.noiDungChinh || '', visible: true },
          { roman: 'V', title: 'PHÂN CÔNG VÀ TỔ CHỨC', body: fd.phanCongNhanSu || '', visible: true },
        ];
      }

      var secHtml = sections
        .filter(function (s) {
          return s && s.visible !== false;
        })
        .map(function (s) {
          var sep = s.roman === 'VI' ? '. ' : '/ ';
          return (
            '<div style="margin:8px 0;">' +
            '  <div style="font-weight:700;text-transform:uppercase;margin-bottom:3px;">' + esc(s.roman) + sep + esc(s.title) + '</div>' +
            renderFieldOrDots(s.body, isBlank, lineN) +
            '</div>'
          );
        })
        .join('');

      var extraTablesHtml = '';
      if (fd.showScheduleTable) {
        var schRows = Array.isArray(fd.khScheduleRows) ? fd.khScheduleRows : [];
        if (isBlank && schRows.length === 0) schRows = [createEmptyScheduleRow(), createEmptyScheduleRow(), createEmptyScheduleRow()];
        extraTablesHtml +=
          '<div style="margin:10px 0;">' +
          '  <div style="font-weight:700;text-transform:uppercase;margin-bottom:4px;">BẢNG KHUNG CHƯƠNG TRÌNH THỜI GIAN</div>' +
          '  <table class="v4-a4-table"><thead><tr><th style="width:22%;">Thời gian</th><th style="width:52%;">Nội dung hoạt động</th><th style="width:26%;">Phụ trách</th></tr></thead><tbody>' +
          schRows
            .map(function (r) {
              return '<tr><td>' + esc(r.thoiGian || '') + '</td><td>' + esc(r.noiDung || '') + '</td><td>' + esc(r.phuTrach || '') + '</td></tr>';
            })
            .join('') +
          '  </tbody></table></div>';
      }

      if (fd.showBudgetTable) {
        var budgetRows = Array.isArray(fd.duTruKinhPhi) ? fd.duTruKinhPhi : [];
        var totalBudget = 0;
        var bRowsHtml = budgetRows
          .map(function (b, i) {
            var lineTotal = Number(b.qty || 1) * Number(b.unitPrice || 0);
            totalBudget += lineTotal;
            return (
              '<tr><td style="text-align:center;">' + (i + 1) + '</td><td>' + esc(b.item) + '</td><td style="text-align:center;">' + Number(b.qty || 1) + '</td><td style="text-align:right;">' + fmtMoneyNum(b.unitPrice) + 'đ</td><td style="text-align:right;">' + fmtMoneyNum(lineTotal) + 'đ</td></tr>'
            );
          })
          .join('');
        extraTablesHtml +=
          '<div style="margin:10px 0;">' +
          '  <div style="font-weight:700;text-transform:uppercase;margin-bottom:4px;">DỰ TRÙ KINH PHÍ (' + esc(docSoTienTiengViet(totalBudget)) + ')</div>' +
          '  <table class="v4-a4-table"><thead><tr><th style="width:8%;text-align:center;">STT</th><th>Hạng mục</th><th style="width:10%;text-align:center;">SL</th><th style="width:18%;text-align:right;">Đơn giá</th><th style="width:20%;text-align:right;">Thành tiền</th></tr></thead><tbody>' +
          bRowsHtml +
          '<tr><td colspan="4" style="text-align:right;"><b>Tổng dự trù kinh phí:</b></td><td style="text-align:right;"><b>' + fmtMoneyNum(totalBudget) + 'đ</b></td></tr>' +
          '  </tbody></table></div>';
      }

      if (fd.showTaskTable) {
        var kTaskRows = Array.isArray(fd.taskRows) ? fd.taskRows : [];
        if (isBlank && kTaskRows.length === 0) kTaskRows = [createEmptyTaskRow(), createEmptyTaskRow(), createEmptyTaskRow(), createEmptyTaskRow()];
        extraTablesHtml +=
          '<div style="margin:10px 0;">' +
          '  <div style="font-weight:700;text-transform:uppercase;margin-bottom:4px;">BẢNG PHÂN CÔNG NHIỆM VỤ</div>' +
          '  <table class="v4-a4-table"><thead><tr><th style="width:7%;text-align:center;">STT</th><th>Đầu việc</th><th>Phụ trách</th><th>Phối hợp</th><th>Hạn</th></tr></thead><tbody>' +
          kTaskRows
            .map(function (r, idx) {
              return '<tr><td style="text-align:center;">' + (idx + 1) + '</td><td>' + esc(r.congViec || '') + '</td><td>' + esc(r.phuTrach || '') + '</td><td>' + esc(r.phoiHop || '') + '</td><td>' + esc(r.hanHoanThanh || '') + '</td></tr>';
            })
            .join('') +
          '  </tbody></table></div>';
      }

      var showNames = fd.includeSignatureNames !== false;
      body =
        secHtml +
        extraTablesHtml +
        '<p style="text-align:right;font-style:italic;margin:14px 0 4px;">' + esc(formatBenSieuDate(fd.ngayLap, isBlank, id.diaDanh)) + '</p>' +
        generateSignatureBlockHtml([
          { title: 'ĐẠI DIỆN BAN ĐIỀU HÀNH', name: showNames ? id.doanTruongName : '' },
          { title: 'CHA TUYÊN ÚY', name: showNames ? id.chaTuyenUyTitle : '' },
        ]);

    // ------------------------------------------------------------------------
    // MẪU C: PHIẾU THU / PHIẾU CHI
    // ------------------------------------------------------------------------
    } else if (loaiVb === 'PHIEU_THU' || loaiVb === 'PHIEU_CHI') {
      var isThu = loaiVb === 'PHIEU_THU';
      var amt = Number(fd.soTien || 0);
      var words = fd.soTienChu || docSoTienTiengViet(amt);
      var pm = String(fd.paymentMethod || 'TIEN_MAT').toUpperCase();
      var isTransfer = pm.indexOf('CHUYEN') !== -1 || pm.indexOf('TRANSFER') !== -1;
      var scopeDisplay =
        fd.phamViNganh === 'TOAN_DOAN'
          ? 'Toàn Xứ Đoàn'
          : fd.phamViNganh && fd.phamViNganh.indexOf('Ban') === 0
            ? fd.phamViNganh
            : 'Ngành ' + (fd.phamViNganh || 'Toàn Đoàn');

      var sigCols = [
        { title: 'TM. BAN ĐIỀU HÀNH', name: id.doanTruongName },
        { title: 'THỦ QUỸ / NGƯỜI LẬP', name: fd.nguoiLapPhieu || id.thuKyThuQuyName },
        { title: isThu ? 'NGƯỜI NỘP TIỀN' : 'NGƯỜI NHẬN TIỀN', name: fd.nguoiNopNhan || '' },
      ];
      if (fd.includeChaConfirm) {
        sigCols.push({ title: 'XÁC NHẬN CHA TUYÊN ÚY', name: id.chaTuyenUyTitle });
      }

      body =
        '<p style="margin:4px 0;"><b>Hình thức thanh toán:</b> Tiền mặt ' + chk(!isTransfer, false) + ' &nbsp;&nbsp;|&nbsp;&nbsp; Chuyển khoản ' + chk(isTransfer, false) + '</p>' +
        '<p style="margin:4px 0;"><b>Ngành / Ban liên quan:</b> ' + esc(scopeDisplay) + '</p>' +
        '<p style="margin:4px 0;"><b>' + (isThu ? 'Họ và tên người nộp tiền' : 'Họ và tên người nhận tiền') + ':</b> ' +
        (String(fd.nguoiNopNhan || '').trim() ? esc(fd.nguoiNopNhan) : '………………………………………………………………') +
        '</p>' +
        '<p style="margin:4px 0;"><b>Lý do ' + (isThu ? 'thu' : 'chi') + ':</b></p>' +
        renderFieldOrDots(fd.noiDung, isBlank, 2) +
        '<p style="margin:6px 0;"><b>Số tiền:</b> <span style="font-size:14pt;font-weight:700;">' +
        (amt > 0 || !isBlank ? fmtMoneyNum(amt) + ' VNĐ' : '……………………………… VNĐ') +
        '</span></p>' +
        '<p style="margin:4px 0;"><b>Viết bằng chữ:</b> <i>' +
        (amt > 0 || !isBlank ? esc(words) : '…………………………………………………………………………………………') +
        '</i></p>' +
        '<p style="margin:4px 0;"><b>Chứng từ kèm theo:</b> ' +
        (String(fd.chungTuKemTheo || '').trim() ? esc(fd.chungTuKemTheo) : isBlank ? '………………………………………………………………' : 'Không có') +
        '</p>' +
        generateSignatureBlockHtml(sigCols, Boolean(fd.includeChaConfirm));

    // ------------------------------------------------------------------------
    // MẪU D: BIÊN BẢN NHẮC NHỞ & ĐỒNG HÀNH KỶ LUẬT
    // ------------------------------------------------------------------------
    } else if (loaiVb === 'BIEN_BAN_KY_LUAT') {
      var klSigs = [
        { title: 'TM. BAN ĐIỀU HÀNH', name: id.doanTruongName },
        { title: 'BAN KỶ LUẬT', name: fd.daiDienBanKl || '' },
        { title: 'HUYNH TRƯỞNG CAM KẾT', name: fd.duongSu || '' },
      ];
      if (fd.includeChaConfirm) {
        klSigs.push({ title: 'XÁC NHẬN CHA TUYÊN ÚY', name: id.chaTuyenUyTitle });
      }
      body =
        '<p style="margin:4px 0;"><b>Hôm nay, ' + esc(formatBenSieuDate(fd.ngayLap, isBlank, id.diaDanh)) + '</b>, với tinh thần huynh đệ bác ái và xây dựng Xứ đoàn:</p>' +
        '<p style="margin:4px 0;"><b>Huynh trưởng / Dự trưởng được đồng hành:</b> <b>' +
        (String(fd.duongSu || '').trim() ? esc(fd.duongSu) : '…………………………………………………………') +
        '</b></p>' +
        '<p style="margin:4px 0;"><b>Lịch sử sinh hoạt & chuyên cần ghi nhận từ BMBS:</b></p>' +
        renderFieldOrDots(fd.lichSuViPham, isBlank, 2) +
        '<p style="margin:4px 0;"><b>Nội dung sự việc cần lưu ý:</b></p>' +
        renderFieldOrDots(fd.noiDungChinh, isBlank, lineN) +
        '<p style="margin:4px 0;"><b>Chia sẻ / Lời trình bày của Huynh trưởng:</b></p>' +
        renderFieldOrDots(fd.yKienDuongSu, isBlank, 2) +
        '<p style="margin:4px 0;"><b>Hướng khắc phục – Hy sinh đền bù & Cam kết sửa đổi:</b></p>' +
        renderFieldOrDots(fd.hinhThucXuLy, isBlank, 2) +
        '<p style="margin:8px 0 2px;font-style:italic;">Biên bản này nhằm giúp nhau tiến bộ trong đời sống Phụng sự Thiếu Nhi Thánh Thể, hai bên cùng ký tên ghi nhớ thực hiện.</p>' +
        generateSignatureBlockHtml(klSigs, Boolean(fd.includeChaConfirm));

    // ------------------------------------------------------------------------
    // MẪU E: THÔNG BÁO / QUYẾT ĐỊNH PHÂN CÔNG NHÂN SỰ & MỤC VỤ
    // ------------------------------------------------------------------------
    } else if (loaiVb === 'QUYET_DINH_NHAN_SU') {
      var staffRows = Array.isArray(fd.staffRows) ? fd.staffRows.filter(function (r) {
        return r && (r.hoTen || r.nhiemVu || r.capBac || r.ghiChu);
      }) : [];
      if (isBlank) {
        while (staffRows.length < 5) staffRows.push(createEmptyStaffRow());
      }
      var staffTableHtml = '';
      if (staffRows.length > 0) {
        staffTableHtml =
          '<p style="font-weight:700;margin:8px 0 4px;">DANH SÁCH NHÂN SỰ PHÂN CÔNG / BỔ NHIỆM:</p>' +
          '<table class="v4-a4-table">' +
          '  <thead><tr>' +
          '    <th style="width:7%;text-align:center;">STT</th>' +
          '    <th style="width:29%;">Tên Thánh &amp; Họ Tên</th>' +
          '    <th style="width:18%;">Cấp bậc</th>' +
          '    <th style="width:27%;">Ngành / Ban nhận nhiệm vụ</th>' +
          '    <th style="width:19%;">Ghi chú</th>' +
          '  </tr></thead><tbody>' +
          staffRows
            .map(function (r, idx) {
              return (
                '<tr><td style="text-align:center;">' + (idx + 1) + '</td><td>' + esc(r.hoTen || '') + '</td><td>' + esc(r.capBac || '') + '</td><td>' + esc(r.nhiemVu || '') + '</td><td>' + esc(r.ghiChu || '') + '</td></tr>'
              );
            })
            .join('') +
          '  </tbody></table>';
      }

      body =
        (fd.nhanSuLoai ? '<p style="margin:4px 0;"><b>Hạng mục:</b> ' + esc(fd.nhanSuLoai) + '</p>' : '') +
        '<p style="margin:4px 0;"><b>Căn cứ & Nội dung triển khai:</b></p>' +
        renderFieldOrDots(fd.noiDungChinh || (fd.nhanSuLienQuan ? 'Phân công nhân sự: ' + fd.nhanSuLienQuan : ''), isBlank, lineN) +
        staffTableHtml +
        '<p style="margin:6px 0;"><b>Hiệu lực thi hành:</b> Kể từ ngày <b>' + esc(fd.hieuLucTu || fd.ngayLap || todayStrVN()) + '</b>.</p>' +
        '<p style="text-align:right;font-style:italic;margin:12px 0 4px;">' + esc(formatBenSieuDate(fd.ngayLap, isBlank, id.diaDanh)) + '</p>' +
        generateSignatureBlockHtml([
          { title: 'ĐẠI DIỆN BAN ĐIỀU HÀNH', name: id.doanTruongName },
          { title: 'XÁC NHẬN CỦA CHA TUYÊN ÚY', name: id.chaTuyenUyTitle },
        ]);

    // ------------------------------------------------------------------------
    // MẪU F: BÁO CÁO TỔNG KẾT / TỜ TRÌNH CHA TUYÊN ÚY
    // ------------------------------------------------------------------------
    } else {
      body =
        '<p style="margin:4px 0;"><b>Kính trình:</b> ' + esc(fd.kinhTrinh || ('Cha Tuyên Úy ' + id.chaTuyenUyName + ' & Cha Phó ' + id.chaPhoName)) + '</p>' +
        '<p style="margin:6px 0 2px;font-weight:700;">I. TÌNH HÌNH SINH HOẠT & SỐ LIỆU XỨ ĐOÀN:</p>' +
        renderFieldOrDots(fd.noiDungChinh, isBlank, 4) +
        '<p style="margin:6px 0 2px;font-weight:700;">II. KIẾN NGHỊ / XIN Ý KIẾN CHỈ ĐẠO CỦA QUÝ CHA:</p>' +
        renderFieldOrDots(fd.ketLuanPhanCong, isBlank, 3) +
        '<p style="text-align:right;font-style:italic;margin:12px 0 4px;">' + esc(formatBenSieuDate(fd.ngayLap, isBlank, id.diaDanh)) + '</p>' +
        generateSignatureBlockHtml([
          { title: 'TM. BAN ĐIỀU HÀNH', name: id.doanTruongName },
          { title: 'Ý KIẾN & PHÊ DUYỆT CỦA CHA TUYÊN ÚY', name: id.chaTuyenUyTitle },
        ]);
    }

    return '<div class="v4-a4-paper">' + headerHtml + body + '</div>';
  }

  // ==========================================================================
  // ĐỒNG BỘ SỐ LIỆU TRỰC TIẾP TỪ BMBS CHO BIÊN BẢN HỌP & BÁO CÁO
  // ==========================================================================
  function extractBmbsSummaryForMeeting(cycleFilter, weekFilter) {
    var c = core();
    if (!c) return null;
    var appData = c.getAppData() || {};
    var masters = typeof c.getDeduplicatedMasters === 'function' ? c.getDeduplicatedMasters() : [];
    var id = getIdentityConfig();

    // 1. Lịch trực & Vi phạm chuyên cần liên quan trễ/vắng ca
    var klList = (appData.kyLuat || []).filter(function (k) {
      if (k.status === 'REVERTED') return false;
      var l = normalizeNorm(k.loai);
      return l.indexOf('tre') !== -1 || l.indexOf('vang') !== -1 || l.indexOf('bo ca') !== -1;
    });
    var lichList = appData.lich || [];
    var lateLich = lichList.filter(function (l) {
      var st = normalizeNorm(l.attendanceStatus);
      return st.indexOf('tre') !== -1 || st.indexOf('vang') !== -1;
    });
    var issueLines = klList.slice(0, 6).map(function (k) {
      return '- ' + k.name + ' (' + k.nganh + ', ' + k.ngay + '): ' + k.loai + (k.lyDo ? ' [' + k.lyDo + ']' : '');
    });
    lateLich.slice(0, 5).forEach(function (l) {
      issueLines.push('- Ca ' + l.ngay + ' (' + l.congViec + ' - ' + l.nguoi + '): ' + l.attendanceStatus);
    });

    // 2. KHSH theo 4 Ngành (lọc theo tuần nếu chọn)
    var khshAll = appData.khsh || [];
    var khshScope = weekFilter && weekFilter !== 'ALL'
      ? khshAll.filter(function (k) { return k.tuan === weekFilter; })
      : khshAll;
    var branchStatus = {};
    STANDARD_BRANCHES.forEach(function (b) {
      branchStatus[b] = { hasSubmitted: false, hasOnTime: false, lateItems: [] };
    });
    khshScope.forEach(function (k) {
      var bKey = STANDARD_BRANCHES.find(function (b) { return String(k.nganh || '').indexOf(b) !== -1; });
      if (!bKey) return;
      branchStatus[bKey].hasSubmitted = true;
      var flag = normalizeNorm(k.onTimeFlag || 'Đúng hạn');
      if (flag.indexOf('tre') !== -1) {
        branchStatus[bKey].lateItems.push(k.nganh + ' (' + (k.tuan || k.ngayCN) + ')');
      } else {
        branchStatus[bKey].hasOnTime = true;
      }
    });
    var lateKhshText = [];
    STANDARD_BRANCHES.forEach(function (b) {
      if (branchStatus[b].lateItems.length > 0) {
        lateKhshText.push('Ngành ' + b + ': ' + branchStatus[b].lateItems.slice(0, 2).join(', '));
      } else if (!branchStatus[b].hasSubmitted && weekFilter && weekFilter !== 'ALL') {
        lateKhshText.push('Ngành ' + b + ': Chưa có báo cáo ' + weekFilter);
      }
    });

    // 3. Quỹ 5k & Sổ Thu Chi
    var quyRows = appData.quanLyQuy || [];
    var targetCycle = cycleFilter;
    if (!targetCycle) {
      for (var i = 0; i < quyRows.length; i++) {
        if (quyRows[i].billingCycle) {
          targetCycle = quyRows[i].billingCycle;
          break;
        }
      }
    }
    var cyclePaidRows = quyRows.filter(function (q) {
      if (q.paymentStatus !== 'PAID') return false;
      if (targetCycle && q.billingCycle !== targetCycle) return false;
      return true;
    });
    var cashSum = 0;
    var bankSum = 0;
    var paidIds = new Set();
    cyclePaidRows.forEach(function (q) {
      var amt = Number(q.amountPaid || 0);
      if (q.personId) paidIds.add(q.personId);
      var pm = normalizeNorm(q.paymentMethod || 'Cash');
      if (pm.indexOf('transfer') !== -1 || pm.indexOf('chuyen') !== -1 || pm.indexOf('momo') !== -1) {
        bankSum += amt;
      } else {
        cashSum += amt;
      }
    });
    var unpaidList = targetCycle
      ? masters
          .filter(function (m) {
            return !m.isExemptSystemAccount && m.activityStatus === 'Đang phục vụ' && m.capBac !== 'Huynh trưởng Đồng hành' && !paidIds.has(m.personId);
          })
          .map(function (m) { return m.canonicalName + ' (' + m.nganh + ')'; })
      : [];
    var luyKe = Number((appData.tongHopQuyThucTe && appData.tongHopQuyThucTe.toanDoan && appData.tongHopQuyThucTe.toanDoan.tongQuyThucTe) || 0);

    return {
      evalLichNgayThuong: 'Tổng hợp ' + lichList.length + ' lượt phân công tuần hiện hành trên BMBS (' + lichList.filter(function (l) { return l.attendanceStatus === 'Đúng giờ'; }).length + ' lượt đúng giờ).',
      evalLichChuaNhat: 'Công tác Trực còi Sáng – Chiều, Trực mic chào cờ, Cầm cờ Xứ đoàn & Hầu cờ được điều phối qua Lịch trực BMBS.',
      evalLichViPham: issueLines.length > 0 ? issueLines.join('\n') : 'Không ghi nhận trường hợp trễ ca / bỏ ca không phép trong kỳ.',
      khshDungHanChien: branchStatus['Chiên'].hasOnTime,
      khshDungHanAu: branchStatus['Ấu'].hasOnTime,
      khshDungHanThieu: branchStatus['Thiếu'].hasOnTime,
      khshDungHanNghia: branchStatus['Nghĩa'].hasOnTime,
      khshTreHan: lateKhshText.length > 0 ? lateKhshText.join('; ') : 'Các Ngành nộp giáo án đúng hạn quy định.',
      quyKyThu: targetCycle || 'Kỳ hiện hành',
      quyThucThu: cashSum + bankSum,
      quyTienMat: cashSum,
      quyChuyenKhoan: bankSum,
      quyLuyKe: luyKe,
      quyChuaDong: unpaidList.length > 0 ? unpaidList.slice(0, 15).join(', ') + (unpaidList.length > 15 ? ' ... (tổng ' + unpaidList.length + ' Trưởng)' : '') : 'Đã hoàn tất đầy đủ trong kỳ.',
      id: id,
    };
  }

  // ==========================================================================
  // GIAO DIỆN KHO VĂN BẢN, CẤU HÌNH MẶC ĐỊNH, SOẠN THẢO & XEM TRƯỚC A4
  // ==========================================================================
  function openIdentitySettingsModal(onSaved) {
    var s = shared();
    var c = core();
    var id = getIdentityConfig();
    var html =
      '<div class="v4-modal-panel v4-modal-flex bg-white w-full max-w-md rounded-[24px] p-4 sm:p-5 flex flex-col gap-3 shadow-2xl border border-slate-100">' +
      '  <div class="flex items-center justify-between border-b border-slate-100 pb-2 shrink-0">' +
      '    <h4 class="text-sm font-extrabold text-slate-900">Cấu hình Định danh & Nhân sự Mặc định</h4>' +
      '    <button type="button" id="v4CloseIdCfg" class="w-8 h-8 rounded-full bg-slate-100 text-slate-600 text-xs flex items-center justify-center"><i class="fa-solid fa-xmark"></i></button>' +
      '  </div>' +
      '  <div class="v4-modal-scroll space-y-2.5">' +
      '    <p class="text-[11px] text-slate-500">Các thông tin dưới đây sẽ tự động điền vào Header và khối chữ ký khi tạo văn bản mới.</p>' +
      '    <div class="grid grid-cols-2 gap-2">' +
      '      <div><label class="text-[11px] font-bold text-slate-700">Giáo phận</label><input id="v4CfgGiaoPhan" value="' + esc(id.giaoPhan) + '" class="w-full mt-0.5 px-3 py-2 rounded-2xl border border-slate-200 text-xs"></div>' +
      '      <div><label class="text-[11px] font-bold text-slate-700">Giáo xứ</label><input id="v4CfgGiaoXu" value="' + esc(id.giaoXu) + '" class="w-full mt-0.5 px-3 py-2 rounded-2xl border border-slate-200 text-xs"></div>' +
      '    </div>' +
      '    <div class="grid grid-cols-2 gap-2">' +
      '      <div><label class="text-[11px] font-bold text-slate-700">Xứ đoàn</label><input id="v4CfgXuDoan" value="' + esc(id.xuDoan) + '" class="w-full mt-0.5 px-3 py-2 rounded-2xl border border-slate-200 text-xs"></div>' +
      '      <div><label class="text-[11px] font-bold text-slate-700">Địa danh ngày tháng</label><input id="v4CfgDiaDanh" value="' + esc(id.diaDanh) + '" class="w-full mt-0.5 px-3 py-2 rounded-2xl border border-slate-200 text-xs"></div>' +
      '    </div>' +
      '    <div class="grid grid-cols-2 gap-2">' +
      '      <div><label class="text-[11px] font-bold text-slate-700">Cha Tuyên Úy (Chức danh)</label><input id="v4CfgChaTuTitle" value="' + esc(id.chaTuyenUyTitle) + '" class="w-full mt-0.5 px-3 py-2 rounded-2xl border border-slate-200 text-xs"></div>' +
      '      <div><label class="text-[11px] font-bold text-slate-700">Cha Tuyên Úy (Tên điểm danh)</label><input id="v4CfgChaTuName" value="' + esc(id.chaTuyenUyName) + '" class="w-full mt-0.5 px-3 py-2 rounded-2xl border border-slate-200 text-xs"></div>' +
      '    </div>' +
      '    <div><label class="text-[11px] font-bold text-slate-700">Cha Phó</label><input id="v4CfgChaPho" value="' + esc(id.chaPhoName) + '" class="w-full mt-0.5 px-3 py-2 rounded-2xl border border-slate-200 text-xs"></div>' +
      '    <div class="grid grid-cols-2 gap-2">' +
      '      <div><label class="text-[11px] font-bold text-slate-700">Đoàn Trưởng (Chủ tọa)</label><input id="v4CfgDoanTruong" value="' + esc(id.doanTruongName) + '" class="w-full mt-0.5 px-3 py-2 rounded-2xl border border-slate-200 text-xs"></div>' +
      '      <div><label class="text-[11px] font-bold text-slate-700">Thư ký – Thủ quỹ</label><input id="v4CfgThuKy" value="' + esc(id.thuKyThuQuyName) + '" class="w-full mt-0.5 px-3 py-2 rounded-2xl border border-slate-200 text-xs"></div>' +
      '    </div>' +
      '  </div>' +
      '  <div class="flex gap-2 pt-1 shrink-0 border-t border-slate-100">' +
      '    <button type="button" id="v4ResetIdCfg" class="px-3 py-2.5 rounded-2xl bg-white border border-slate-200 text-slate-700 text-xs font-semibold">Khôi phục gốc</button>' +
      '    <button type="button" id="v4SaveIdCfg" class="flex-1 py-2.5 rounded-2xl bg-blue-600 text-white text-xs font-bold">Lưu Cấu Hình</button>' +
      '  </div>' +
      '</div>';

    s.showV4Modal(html);
    document.getElementById('v4CloseIdCfg')?.addEventListener('click', s.closeV4Modal);
    document.getElementById('v4ResetIdCfg')?.addEventListener('click', function () {
      saveIdentityConfig(DEFAULT_IDENTITY);
      if (c) c.showToast('Đã khôi phục thông tin Xứ đoàn Bến Siêu mặc định!', 'success');
      s.closeV4Modal();
      if (onSaved) onSaved();
    });
    document.getElementById('v4SaveIdCfg')?.addEventListener('click', function () {
      saveIdentityConfig({
        giaoPhan: document.getElementById('v4CfgGiaoPhan').value.trim() || DEFAULT_IDENTITY.giaoPhan,
        giaoXu: document.getElementById('v4CfgGiaoXu').value.trim() || DEFAULT_IDENTITY.giaoXu,
        xuDoan: document.getElementById('v4CfgXuDoan').value.trim() || DEFAULT_IDENTITY.xuDoan,
        diaDanh: document.getElementById('v4CfgDiaDanh').value.trim() || DEFAULT_IDENTITY.diaDanh,
        chaTuyenUyTitle: document.getElementById('v4CfgChaTuTitle').value.trim() || DEFAULT_IDENTITY.chaTuyenUyTitle,
        chaTuyenUyName: document.getElementById('v4CfgChaTuName').value.trim() || DEFAULT_IDENTITY.chaTuyenUyName,
        chaPhoName: document.getElementById('v4CfgChaPho').value.trim() || DEFAULT_IDENTITY.chaPhoName,
        doanTruongName: document.getElementById('v4CfgDoanTruong').value.trim() || DEFAULT_IDENTITY.doanTruongName,
        thuKyThuQuyName: document.getElementById('v4CfgThuKy').value.trim() || DEFAULT_IDENTITY.thuKyThuQuyName,
      });
      if (c) c.showToast('Đã lưu cấu hình mặc định!', 'success');
      s.closeV4Modal();
      if (onSaved) onSaved();
    });
  }

  function renderDocumentsPanel(state) {
    var host = document.getElementById('mgmtPanelDocuments');
    var c = core();
    var s = shared();
    if (!host || !c) return;
    var user = c.getCurrentUser();
    if (!user) return;

    var appData = c.getAppData();
    var allDocs = state.docsList && state.docsList.length > 0 ? state.docsList : appData.vanBanHanhChinh || [];
    var kw = String(state.docKeyword || '').trim().toLowerCase();
    var canApprove = Boolean(user.canApproveDocuments || user.isAdmin || user.isBdh || user.isClergy);
    var canManage = Boolean(
      user.canManageDocuments || user.isAdmin || user.isBdh || user.isSecretary || user.isTreasurer || user.role === 'TRUONG_NGANH'
    );

    var filtered = allDocs.filter(function (d) {
      if (state.docTypeFilter !== 'ALL' && d.loaiVb !== state.docTypeFilter) return false;
      if (state.docStatusFilter !== 'ALL' && d.trangThai !== state.docStatusFilter) return false;
      if (kw) {
        var hay = (d.tieuDe + ' ' + d.soHieuVb + ' ' + d.nguoiLap).toLowerCase();
        if (hay.indexOf(kw) === -1) return false;
      }
      return true;
    });

    var typeOpts = ['<option value="ALL">Mọi loại văn bản</option>']
      .concat(
        Object.keys(DOC_TYPES_META).map(function (k) {
          return '<option value="' + k + '"' + (state.docTypeFilter === k ? ' selected' : '') + '>' + esc(DOC_TYPES_META[k].label) + '</option>';
        })
      )
      .join('');

    var cardsHtml = filtered
      .map(function (d) {
        var meta = DOC_TYPES_META[d.loaiVb] || { label: d.loaiVb, badge: d.loaiVb };
        var stCls =
          d.trangThai === 'DA_BAN_HANH'
            ? 'bg-emerald-50 text-emerald-700'
            : d.trangThai === 'DA_HUY'
              ? 'bg-rose-50 text-rose-700'
              : d.trangThai === 'CHO_DUYET'
                ? 'bg-amber-50 text-amber-800'
                : 'bg-slate-100 text-slate-700';
        return (
          '<div class="v4-card p-3.5 space-y-2">' +
          '  <div class="min-w-0">' +
          '    <div class="flex items-center gap-1.5 flex-wrap">' +
          '      <span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-50 text-rose-700">' + esc(meta.badge) + '</span>' +
          '      <span class="text-[10px] font-bold px-2 py-0.5 rounded-full ' + stCls + '">' + esc(d.trangThai) + '</span>' +
          '      <span class="text-[10px] font-mono text-slate-500">' + esc(d.soHieuVb) + '</span>' +
          '    </div>' +
          '    <h4 class="text-xs font-extrabold text-slate-900 mt-1">' + esc(d.tieuDe) + '</h4>' +
          '    <p class="text-[10.5px] text-slate-500 mt-0.5">Ngày: ' + esc(d.ngayLap) + ' • Lập: ' + esc(d.nguoiLap) + ' • Phạm vi: ' + esc(d.phamViNganh) + '</p>' +
          '  </div>' +
          '  <div class="flex items-center gap-1.5 flex-wrap pt-1">' +
          '    <button type="button" class="v4-doc-preview px-2.5 py-1 rounded-full bg-blue-600 text-white text-[11px] font-bold" data-doc="' + esc(d.docId) + '"><i class="fa-solid fa-print mr-1"></i>Xem & In A4</button>' +
          (canManage && d.trangThai !== 'DA_HUY'
            ? '<button type="button" class="v4-doc-edit px-2.5 py-1 rounded-full bg-white border border-slate-200 text-slate-700 text-[11px] font-semibold" data-doc="' + esc(d.docId) + '">Sửa</button>'
            : '') +
          (canApprove && d.trangThai !== 'DA_BAN_HANH' && d.trangThai !== 'DA_HUY'
            ? '<button type="button" class="v4-doc-issue px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-bold" data-row="' + d.rowIndex + '">Ban hành</button>'
            : '') +
          ((canApprove || (d.trangThai === 'NHAP' && d.nguoiLap === user.fullName)) && d.trangThai !== 'DA_HUY'
            ? '<button type="button" class="v4-doc-del px-2.5 py-1 rounded-full bg-rose-50 text-rose-700 text-[11px] font-semibold" data-row="' + d.rowIndex + '">Hủy</button>'
            : '') +
          '  </div>' +
          '</div>'
        );
      })
      .join('');

    host.innerHTML =
      '<div class="v4-card p-3.5 sm:p-4 space-y-3">' +
      '  <div class="flex items-center justify-between gap-2 flex-wrap">' +
      '    <div class="min-w-0">' +
      '      <h3 class="text-xs font-extrabold uppercase tracking-wider text-slate-900 flex items-center gap-1.5">' +
      '        <i class="fa-solid fa-folder-open text-[#B4121B]"></i> Văn bản Hành chính &amp; Mục vụ TNTT' +
      '      </h3>' +
      '      <p class="text-[11px] text-slate-500 mt-0.5">Chuẩn Xứ đoàn Lòng Chúa Thương Xót – GX Bến Siêu • In A4 &amp; Word (.doc) kèm Logo</p>' +
      '    </div>' +
      '    <div class="flex items-center gap-1.5 flex-wrap">' +
      (canManage
        ? '<button type="button" id="v4BtnIdSettings" class="px-2.5 py-1.5 rounded-full bg-white border border-slate-200 text-[11px] font-semibold text-slate-700" title="Cấu hình nhân sự & tên Giáo xứ mặc định">⚙️ Mặc định</button>' +
          '<button type="button" id="v4BtnNewDoc" class="px-3.5 py-2 rounded-2xl bg-blue-600 text-white text-xs font-bold">+ Soạn Văn Bản</button>'
        : '') +
      '    </div>' +
      '  </div>' +
      (canManage
        ? '<div class="flex items-center gap-1.5 flex-wrap">' +
          '  <span class="text-[10.5px] font-bold text-slate-500">Mẫu nhanh:</span>' +
          '  <button type="button" id="v4PresetMeetingBtn" class="px-2.5 py-1 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-800 text-[11px] font-semibold">📋 Biên bản họp BĐH</button>' +
          '  <button type="button" id="v4PresetXmasGiftBtn" class="px-2.5 py-1 rounded-full bg-rose-50 hover:bg-rose-100 text-[#B4121B] border border-rose-200 text-[11px] font-semibold">🎄 CT Trao đổi quà GS</button>' +
          '</div>'
        : '') +
      '  <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">' +
      '    <input id="v4DocSearchInput" type="text" value="' + esc(state.docKeyword) + '" placeholder="Tìm số hiệu, tiêu đề, người lập..." class="px-3 py-2 rounded-2xl border border-slate-200 text-xs">' +
      '    <select id="v4DocTypeFilter" class="px-3 py-2 rounded-2xl border border-slate-200 text-xs font-semibold">' + typeOpts + '</select>' +
      '    <select id="v4DocStatusFilter" class="px-3 py-2 rounded-2xl border border-slate-200 text-xs font-semibold">' +
      '      <option value="ALL"' + (state.docStatusFilter === 'ALL' ? ' selected' : '') + '>Mọi trạng thái</option>' +
      '      <option value="NHAP"' + (state.docStatusFilter === 'NHAP' ? ' selected' : '') + '>Bản nháp</option>' +
      '      <option value="CHO_DUYET"' + (state.docStatusFilter === 'CHO_DUYET' ? ' selected' : '') + '>Chờ duyệt</option>' +
      '      <option value="DA_BAN_HANH"' + (state.docStatusFilter === 'DA_BAN_HANH' ? ' selected' : '') + '>Đã ban hành</option>' +
      '      <option value="DA_HUY"' + (state.docStatusFilter === 'DA_HUY' ? ' selected' : '') + '>Đã hủy</option>' +
      '    </select>' +
      '  </div>' +
      '</div>' +
      '<div class="space-y-2.5">' + (cardsHtml || '<div class="v4-card p-6 text-center text-xs text-slate-400">Chưa có văn bản nào khớp bộ lọc.</div>') + '</div>';

    document.getElementById('v4BtnIdSettings')?.addEventListener('click', function () {
      openIdentitySettingsModal(function () {
        renderDocumentsPanel(state);
      });
    });
    document.getElementById('v4BtnNewDoc')?.addEventListener('click', function () {
      openDocComposerModal(null, state);
    });
    document.getElementById('v4PresetMeetingBtn')?.addEventListener('click', function () {
      var p = buildPresetData('BIEN_BAN_HOP_BDH');
      openDocComposerModal({ loaiVb: p.templateType, tieuDe: p.tieuDe, ngayLap: p.ngayLap, phamViNganh: p.phamViNganh, trangThai: 'NHAP', duLieuFormJson: JSON.stringify(p) }, state);
    });
    document.getElementById('v4PresetXmasGiftBtn')?.addEventListener('click', function () {
      var p = buildPresetData('XMAS_GIFT_EXCHANGE');
      openDocComposerModal({ loaiVb: p.templateType, tieuDe: p.tieuDe, ngayLap: p.ngayLap, phamViNganh: p.phamViNganh, trangThai: 'NHAP', duLieuFormJson: JSON.stringify(p) }, state);
    });
    document.getElementById('v4DocSearchInput')?.addEventListener('input', function (e) {
      state.docKeyword = e.target.value;
      renderDocumentsPanel(state);
    });
    document.getElementById('v4DocTypeFilter')?.addEventListener('change', function (e) {
      state.docTypeFilter = e.target.value;
      renderDocumentsPanel(state);
    });
    document.getElementById('v4DocStatusFilter')?.addEventListener('change', function (e) {
      state.docStatusFilter = e.target.value;
      renderDocumentsPanel(state);
    });

    host.querySelectorAll('.v4-doc-preview').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var docId = btn.getAttribute('data-doc');
        var docObj = filtered.find(function (x) { return x.docId === docId; });
        if (docObj) openDocPreviewA4Modal(docObj);
      });
    });
    host.querySelectorAll('.v4-doc-edit').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var docId = btn.getAttribute('data-doc');
        var docObj = filtered.find(function (x) { return x.docId === docId; });
        if (docObj) openDocComposerModal(docObj, state);
      });
    });
    host.querySelectorAll('.v4-doc-issue').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var rIdx = Number(btn.getAttribute('data-row'));
        c.showLoading('Đang ban hành văn bản...');
        window.google.script.run
          .withSuccessHandler(function (res) {
            c.hideLoading();
            c.showToast(res.message, res.success ? 'success' : 'error');
            if (res.success) c.loadAppData();
          })
          .apiDoiTrangThaiVanBan({ rowIndex: rIdx, trangThai: 'DA_BAN_HANH' });
      });
    });
    host.querySelectorAll('.v4-doc-del').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var rIdx = Number(btn.getAttribute('data-row'));
        c.askConfirm('Hủy văn bản', 'Bạn chắc chắn muốn hủy văn bản này?', function () {
          c.showLoading('Đang hủy văn bản...');
          window.google.script.run
            .withSuccessHandler(function (res) {
              c.hideLoading();
              c.showToast(res.message, res.success ? 'success' : 'error');
              if (res.success) c.loadAppData();
            })
            .apiXoaVanBanHanhChinh({ rowIndex: rIdx, mode: 'SOFT' });
        });
      });
    });
  }

  // ==========================================================================
  // MODAL XEM TRƯỚC A4 + IN PDF + XUẤT WORD (.DOC) NHÚNG LOGO BASE64
  // ==========================================================================
  function fitA4PreviewScale() {
    var viewport = document.getElementById('v4A4Viewport');
    var outer = document.getElementById('v4A4ScaleOuter');
    var inner = document.getElementById('v4A4ScaleInner');
    if (!viewport || !outer || !inner) return;
    var availW = Math.max(240, viewport.clientWidth - 16);
    var baseW = 720;
    var scale = Math.min(1, availW / baseW);
    inner.style.width = baseW + 'px';
    inner.style.transform = 'scale(' + scale.toFixed(4) + ')';
    inner.style.transformOrigin = 'top left';
    var naturalH = inner.scrollHeight || inner.offsetHeight || 960;
    outer.style.width = Math.floor(baseW * scale) + 'px';
    outer.style.height = Math.ceil(naturalH * scale) + 'px';
  }

  function openDocPreviewA4Modal(docObj, asTopOverlay) {
    var s = shared();
    var contentHtml = docObj.noiDungHtml || '';
    if (contentHtml.indexOf('v4-a4-paper') === -1) {
      contentHtml = '<div class="v4-a4-paper">' + renderA4HeaderBlock('NOI_BO', docObj.soHieuVb, docObj.ngayLap, docObj.tieuDe || '') + contentHtml + '</div>';
    }
    var innerModalHtml =
      '<div class="v4-modal-panel v4-modal-flex bg-white w-full max-w-2xl rounded-[24px] p-4 sm:p-5 flex flex-col gap-3 shadow-2xl border border-slate-100">' +
      '  <div class="flex items-center justify-between gap-2 border-b border-slate-100 pb-2.5 shrink-0">' +
      '    <div class="min-w-0">' +
      '      <h4 class="text-sm font-extrabold text-slate-900 truncate">' + esc(docObj.tieuDe || 'Xem trước A4') + '</h4>' +
      '      <p class="text-[11px] text-slate-500 truncate">Số hiệu: ' + esc(docObj.soHieuVb || '—') + '</p>' +
      '    </div>' +
      '    <button type="button" id="v4CloseA4Preview" class="w-8 h-8 rounded-full bg-slate-100 text-slate-600 text-xs flex items-center justify-center shrink-0"><i class="fa-solid fa-xmark"></i></button>' +
      '  </div>' +
      '  <div id="v4A4Viewport" class="v4-a4-viewport v4-modal-scroll flex-1 min-h-0 overflow-y-auto overflow-x-hidden bg-slate-100/80 p-2 sm:p-4 rounded-2xl">' +
      '    <div id="v4A4ScaleOuter" class="v4-a4-scale-outer">' +
      '      <div id="v4A4ScaleInner" class="v4-a4-scale-inner">' + contentHtml + '</div>' +
      '    </div>' +
      '  </div>' +
      '  <div class="flex items-center gap-2 shrink-0 pt-1">' +
      '    <button type="button" id="v4BtnPrintA4" class="flex-1 py-2.5 rounded-2xl bg-blue-600 text-white text-xs font-bold"><i class="fa-solid fa-print mr-1.5"></i>In / Xuất PDF A4</button>' +
      '    <button type="button" id="v4BtnDownloadWord" class="flex-1 py-2.5 rounded-2xl bg-white border border-slate-200 text-slate-800 text-xs font-bold"><i class="fa-solid fa-file-word mr-1.5 text-blue-600"></i>Tải Word (.doc)</button>' +
      '  </div>' +
      '</div>';

    var onResize = function () {
      fitA4PreviewScale();
    };
    var closePreview = null;

    if (asTopOverlay) {
      var root = document.getElementById('v4ModalsRoot');
      var oldLayer = document.getElementById('v4PreviewOverlayModal');
      if (oldLayer && oldLayer.parentNode) oldLayer.parentNode.removeChild(oldLayer);
      var layer = document.createElement('div');
      layer.id = 'v4PreviewOverlayModal';
      layer.className = 'fixed inset-0 bg-slate-900/45 z-[72] flex items-center justify-center p-3 sm:p-4 backdrop-blur-md';
      layer.innerHTML = innerModalHtml;
      if (root) root.appendChild(layer);
      closePreview = function () {
        window.removeEventListener('resize', onResize);
        if (layer.parentNode) layer.parentNode.removeChild(layer);
      };
      layer.addEventListener('click', function (ev) {
        if (ev.target === layer) closePreview();
      });
    } else {
      s.showV4Modal(innerModalHtml);
      closePreview = s.closeV4Modal;
      if (typeof s.setModalCleanup === 'function') {
        s.setModalCleanup(function () {
          window.removeEventListener('resize', onResize);
        });
      }
    }

    window.requestAnimationFrame(fitA4PreviewScale);
    window.addEventListener('resize', onResize, { passive: true });
    document.getElementById('v4CloseA4Preview')?.addEventListener('click', closePreview);
    document.getElementById('v4BtnPrintA4')?.addEventListener('click', function () {
      var printRoot = document.getElementById('v4PrintA4Root');
      if (!printRoot) return;
      printRoot.innerHTML = contentHtml;
      document.body.classList.add('v4-printing-doc');
      var cleanup = function () {
        document.body.classList.remove('v4-printing-doc');
        window.removeEventListener('afterprint', cleanup);
      };
      window.addEventListener('afterprint', cleanup);
      window.setTimeout(function () {
        window.print();
        window.setTimeout(cleanup, 1200);
      }, 80);
    });

    document.getElementById('v4BtnDownloadWord')?.addEventListener('click', function () {
      var c = core();
      if (c) c.showLoading('Đang đóng gói file Word (.doc) kèm Logo...');
      getLogoBase64DataUrl().then(function (dataUrl) {
        if (c) c.hideLoading();
        var wordContent = contentHtml;
        if (dataUrl) {
          wordContent = wordContent.replace(/src="[^"]*logo\.png[^"]*"/gi, 'src="' + dataUrl + '"');
        }
        var docMarkup =
          '<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">' +
          '<head><meta charset="utf-8"><title>' + esc(docObj.tieuDe || 'VanBan_TNTT') + '</title>' +
          '<style>' +
          '@page WordSection1 { size: 595.3pt 841.9pt; margin: 56.7pt 56.7pt 56.7pt 70.85pt; mso-header-margin: 35.4pt; mso-footer-margin: 35.4pt; }' +
          'div.WordSection1 { page: WordSection1; }' +
          'body { font-family: "Times New Roman", Times, serif; font-size: 13pt; line-height: 1.35; color: #000000; }' +
          'p { margin: 3pt 0; }' +
          'table.v4-a4-table { width: 100%; border-collapse: collapse; margin: 6pt 0; }' +
          'table.v4-a4-table th, table.v4-a4-table td { border: 1pt solid #000000; padding: 4pt 6pt; text-align: left; vertical-align: top; font-size: 12pt; }' +
          'table.v4-a4-no-border, table.v4-a4-sig-table { width: 100%; border-collapse: collapse; border: none; }' +
          'table.v4-a4-no-border td, table.v4-a4-sig-table td { border: none; padding: 3pt; }' +
          '.v4-a4-dotted-line { font-family: "Times New Roman", Times, serif; font-size: 12pt; line-height: 1.65; color: #000000; white-space: nowrap; overflow: hidden; }' +
          '</style>' +
          '</head><body><div class="WordSection1">' + wordContent + '</div></body></html>';

        var blob = new Blob(['\ufeff', docMarkup], { type: 'application/msword;charset=utf-8' });
        var url = URL.createObjectURL(blob);
        var a = document.createElement('a');
        a.href = url;
        a.download = (docObj.soHieuVb || 'VanBan_TNTT').replace(/[/\\:*?"<>|]/g, '_') + '.doc';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
      });
    });
  }

  // ==========================================================================
  // TRÌNH SOẠN THẢO VĂN BẢN TOÀN DIỆN (ALL 7 TEMPLATES + BLANK MODE)
  // ==========================================================================
  function openDocComposerModal(existingDoc, state) {
    var c = core();
    var s = shared();
    if (!c) return;
    var user = c.getCurrentUser();
    var appData = c.getAppData() || {};
    var masters = typeof c.getDeduplicatedMasters === 'function' ? c.getDeduplicatedMasters() : [];
    var id = getIdentityConfig();

    var parsedForm = {};
    if (existingDoc && existingDoc.duLieuFormJson) {
      try {
        parsedForm = JSON.parse(existingDoc.duLieuFormJson);
      } catch (e) {
        parsedForm = {};
      }
    }

    var loaiVb = (existingDoc && existingDoc.loaiVb) || parsedForm.templateType || 'BIEN_BAN_HOP';
    var headerStyle = normalizeHeaderStyle(parsedForm.headerStyle, loaiVb);
    var paperMode = parsedForm.paperMode || 'COMPLETE';
    var blankLines = Number(parsedForm.blankLines) || 2;

    // Trạng thái tương tác trong Modal composer
    var draftState = {
      taskRows: Array.isArray(parsedForm.taskRows) && parsedForm.taskRows.length > 0
        ? JSON.parse(JSON.stringify(parsedForm.taskRows))
        : [createEmptyTaskRow()],
      staffRows: Array.isArray(parsedForm.staffRows) && parsedForm.staffRows.length > 0
        ? JSON.parse(JSON.stringify(parsedForm.staffRows))
        : [createEmptyStaffRow()],
      khScheduleRows: Array.isArray(parsedForm.khScheduleRows) && parsedForm.khScheduleRows.length > 0
        ? JSON.parse(JSON.stringify(parsedForm.khScheduleRows))
        : [{ thoiGian: '19g30', noiDung: '', phuTrach: '' }],
      budgetRows: Array.isArray(parsedForm.duTruKinhPhi) && parsedForm.duTruKinhPhi.length > 0
        ? JSON.parse(JSON.stringify(parsedForm.duTruKinhPhi))
        : [{ item: 'Nước uống & hậu cần', qty: 1, unitPrice: 100000 }],
      khSections: Array.isArray(parsedForm.khSections) && parsedForm.khSections.length > 0
        ? JSON.parse(JSON.stringify(parsedForm.khSections))
        : cloneSectionsDefault(),
      opinionsEnabled: Object.assign(
        {
          'Chiên': true,
          'Ấu': true,
          'Thiếu': true,
          'Nghĩa': true,
          'Ban kỷ luật': true,
          'Ban kỹ thuật': true,
          'Ban truyền thông': true,
        },
        parsedForm.opinionsEnabled || {}
      ),
      opinions: Object.assign({}, parsedForm.opinions || {}),
    };

    var memberDataList = masters
      .map(function (m) { return '<option value="' + esc(m.canonicalName) + '"></option>'; })
      .join('');
    var typeOpts = Object.keys(DOC_TYPES_META)
      .map(function (k) {
        return '<option value="' + k + '"' + (loaiVb === k ? ' selected' : '') + '>' + esc(DOC_TYPES_META[k].label) + '</option>';
      })
      .join('');

    var html =
      '<div class="v4-modal-panel v4-modal-flex bg-white w-full max-w-xl rounded-[24px] p-4 sm:p-5 flex flex-col gap-2.5 shadow-2xl border border-slate-100">' +
      '  <div class="flex items-center justify-between border-b border-slate-100 pb-2 shrink-0">' +
      '    <div class="min-w-0 pr-2">' +
      '      <h4 class="text-sm font-extrabold text-slate-900 truncate">' + (existingDoc && existingDoc.docId ? 'Chỉnh sửa Văn bản TNTT' : 'Soạn Văn bản Hành chính & Mục vụ') + '</h4>' +
      '      <p class="text-[10.5px] text-slate-500 truncate">' + esc(id.xuDoan) + ' – ' + esc(id.giaoXu) + '</p>' +
      '    </div>' +
      '    <button type="button" id="v4CloseDocComp" class="w-8 h-8 rounded-full bg-slate-100 text-slate-600 text-xs flex items-center justify-center shrink-0"><i class="fa-solid fa-xmark"></i></button>' +
      '  </div>' +
      '  <div class="v4-modal-scroll space-y-2.5 pr-0.5">' +
      '    <datalist id="v4MemberSuggestList">' + memberDataList + '</datalist>' +
      '    <div class="grid grid-cols-2 gap-2">' +
      '      <div class="min-w-0"><label class="text-[11px] font-bold text-slate-700">Loại văn bản (7 mẫu)</label><select id="v4DocLoai" class="w-full mt-0.5 px-3 py-2 rounded-2xl border border-slate-200 text-xs font-semibold">' + typeOpts + '</select></div>' +
      '      <div class="min-w-0"><label class="text-[11px] font-bold text-slate-700">Kiểu Đầu trang (Header)</label><select id="v4DocHeaderStyle" class="w-full mt-0.5 px-3 py-2 rounded-2xl border border-slate-200 text-xs font-semibold">' +
      '        <option value="NOI_BO"' + (headerStyle === 'NOI_BO' ? ' selected' : '') + '>Kiểu 1: Nội bộ căn giữa</option>' +
      '        <option value="TRANG_TRONG"' + (headerStyle === 'TRANG_TRONG' ? ' selected' : '') + '>Kiểu 2: 2 cột + Logo &amp; ✠✠✠</option>' +
      '      </select></div>' +
      '    </div>' +
      '    <div class="v4-subcard p-2.5 flex items-center justify-between gap-2 flex-wrap">' +
      '      <div class="flex items-center gap-1.5">' +
      '        <button type="button" id="v4ModeCompleteBtn" class="px-2.5 py-1 rounded-full text-[11px] font-bold ' + (paperMode !== 'BLANK_PAPER' ? 'bg-blue-600 text-white' : 'bg-white border border-slate-200 text-slate-700') + '">Văn bản hoàn chỉnh</button>' +
      '        <button type="button" id="v4ModeBlankBtn" class="px-2.5 py-1 rounded-full text-[11px] font-bold ' + (paperMode === 'BLANK_PAPER' ? 'bg-blue-600 text-white' : 'bg-white border border-slate-200 text-slate-700') + '">In Phôi Ghi Tay (……)</button>' +
      '      </div>' +
      '      <div id="v4BlankLinesBox" class="' + (paperMode === 'BLANK_PAPER' ? 'flex' : 'hidden') + ' items-center gap-1">' +
      '        <span class="text-[10.5px] font-semibold text-slate-600">Dòng chấm:</span>' +
      '        <select id="v4BlankLinesSelect" class="px-2 py-1 rounded-xl border border-slate-200 text-[11px] font-bold">' +
      '          <option value="2"' + (blankLines === 2 ? ' selected' : '') + '>2 dòng</option>' +
      '          <option value="3"' + (blankLines === 3 ? ' selected' : '') + '>3 dòng</option>' +
      '          <option value="4"' + (blankLines === 4 ? ' selected' : '') + '>4 dòng</option>' +
      '        </select>' +
      '      </div>' +
      '    </div>' +
      '    <div><label class="text-[11px] font-bold text-slate-700">Tiêu đề văn bản *</label><input id="v4DocTieuDe" type="text" value="' + esc((existingDoc && existingDoc.tieuDe) || parsedForm.tieuDe || '') + '" placeholder="VD: BIÊN BẢN HỌP ĐỊNH KỲ BAN ĐIỀU HÀNH..." class="w-full mt-0.5 px-3 py-2 rounded-2xl border border-slate-200 text-xs font-semibold"></div>' +
      '    <div class="v4-doc-meta-grid grid grid-cols-3 gap-2">' +
      '      <div class="min-w-0"><label class="text-[11px] font-bold text-slate-700">Ngày lập (dd/mm/yyyy)</label><input id="v4DocNgayLap" type="text" value="' + esc((existingDoc && existingDoc.ngayLap) || parsedForm.ngayLap || todayStrVN()) + '" class="w-full mt-0.5 px-3 py-2 rounded-2xl border border-slate-200 text-xs"></div>' +
      '      <div class="min-w-0"><label class="text-[11px] font-bold text-slate-700">Phạm vi</label><select id="v4DocScope" class="w-full mt-0.5 px-3 py-2 rounded-2xl border border-slate-200 text-xs font-semibold">' +
      '        <option value="TOAN_DOAN">Toàn Đoàn</option><option value="Chiên">Ngành Chiên</option><option value="Ấu">Ngành Ấu</option><option value="Thiếu">Ngành Thiếu</option><option value="Nghĩa">Ngành Nghĩa</option>' +
      '        <option value="Ban kỷ luật">Ban kỷ luật</option><option value="Ban kỹ thuật">Ban kỹ thuật</option><option value="Ban truyền thông">Ban truyền thông</option>' +
      '      </select></div>' +
      '      <div class="min-w-0"><label class="text-[11px] font-bold text-slate-700">Trạng thái</label><select id="v4DocStatus" class="w-full mt-0.5 px-3 py-2 rounded-2xl border border-slate-200 text-xs font-semibold">' +
      '        <option value="NHAP">Bản nháp</option><option value="CHO_DUYET">Chờ duyệt</option>' +
      (user.canApproveDocuments || user.isAdmin || user.isBdh ? '<option value="DA_BAN_HANH">Ban hành ngay</option>' : '') +
      '      </select></div>' +
      '    </div>' +
      '    <div id="v4DocDynamicFields" class="space-y-2.5"></div>' +
      '  </div>' +
      '  <div class="flex gap-2 pt-1 shrink-0 border-t border-slate-100">' +
      '    <button type="button" id="v4PreviewDraftDoc" class="px-3.5 py-2.5 rounded-2xl bg-white border border-slate-200 text-slate-700 text-xs font-bold"><i class="fa-solid fa-eye mr-1"></i>Xem A4</button>' +
      '    <button type="button" id="v4SaveDocBtn" class="flex-1 py-2.5 rounded-2xl bg-blue-600 text-white text-xs font-bold">Lưu Văn Bản</button>' +
      '  </div>' +
      '</div>';

    s.showV4Modal(html);
    if (existingDoc && existingDoc.phamViNganh) {
      var scEl = document.getElementById('v4DocScope');
      if (scEl) scEl.value = existingDoc.phamViNganh;
    }
    if (existingDoc && existingDoc.trangThai) {
      var stEl = document.getElementById('v4DocStatus');
      if (stEl) stEl.value = existingDoc.trangThai;
    }

    function syncPaperModeUi() {
      var btnC = document.getElementById('v4ModeCompleteBtn');
      var btnB = document.getElementById('v4ModeBlankBtn');
      var boxL = document.getElementById('v4BlankLinesBox');
      if (btnC) btnC.className = 'px-2.5 py-1 rounded-full text-[11px] font-bold ' + (paperMode !== 'BLANK_PAPER' ? 'bg-blue-600 text-white' : 'bg-white border border-slate-200 text-slate-700');
      if (btnB) btnB.className = 'px-2.5 py-1 rounded-full text-[11px] font-bold ' + (paperMode === 'BLANK_PAPER' ? 'bg-blue-600 text-white' : 'bg-white border border-slate-200 text-slate-700');
      if (boxL) boxL.className = (paperMode === 'BLANK_PAPER' ? 'flex' : 'hidden') + ' items-center gap-1';
    }

    document.getElementById('v4ModeCompleteBtn')?.addEventListener('click', function () {
      paperMode = 'COMPLETE';
      syncPaperModeUi();
    });
    document.getElementById('v4ModeBlankBtn')?.addEventListener('click', function () {
      paperMode = 'BLANK_PAPER';
      syncPaperModeUi();
    });

    function drawTaskRowsEditor(hostId) {
      var tHost = document.getElementById(hostId);
      if (!tHost) return;
      tHost.innerHTML = draftState.taskRows
        .map(function (row, idx) {
          return (
            '<div class="p-2 rounded-2xl bg-white border border-slate-200 space-y-1.5">' +
            '  <div class="flex items-center justify-between gap-1">' +
            '    <span class="text-[10.5px] font-extrabold text-slate-600">Đầu việc #' + (idx + 1) + '</span>' +
            '    <button type="button" data-idx="' + idx + '" class="v4-task-del text-rose-600 text-xs font-bold px-1.5">Xóa ×</button>' +
            '  </div>' +
            '  <input data-idx="' + idx + '" data-k="congViec" value="' + esc(row.congViec) + '" placeholder="Nội dung đầu việc triển khai..." class="v4-task-inp w-full px-2.5 py-1.5 rounded-xl border border-slate-200 text-xs">' +
            '  <div class="grid grid-cols-3 gap-1.5">' +
            '    <input data-idx="' + idx + '" data-k="phuTrach" list="v4MemberSuggestList" value="' + esc(row.phuTrach) + '" placeholder="Phụ trách" class="v4-task-inp px-2 py-1.5 rounded-xl border border-slate-200 text-xs">' +
            '    <input data-idx="' + idx + '" data-k="phoiHop" value="' + esc(row.phoiHop) + '" placeholder="Phối hợp" class="v4-task-inp px-2 py-1.5 rounded-xl border border-slate-200 text-xs">' +
            '    <input data-idx="' + idx + '" data-k="hanHoanThanh" value="' + esc(row.hanHoanThanh) + '" placeholder="Hạn xong" class="v4-task-inp px-2 py-1.5 rounded-xl border border-slate-200 text-xs">' +
            '  </div>' +
            '</div>'
          );
        })
        .join('');

      tHost.querySelectorAll('.v4-task-inp').forEach(function (inp) {
        inp.addEventListener('input', function () {
          var i = Number(inp.getAttribute('data-idx'));
          var k = inp.getAttribute('data-k');
          draftState.taskRows[i][k] = inp.value;
        });
      });
      tHost.querySelectorAll('.v4-task-del').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var i = Number(btn.getAttribute('data-idx'));
          if (draftState.taskRows.length > 1) {
            draftState.taskRows.splice(i, 1);
            drawTaskRowsEditor(hostId);
          }
        });
      });
    }

    function renderDynamicFields() {
      var type = document.getElementById('v4DocLoai').value;
      var box = document.getElementById('v4DocDynamicFields');
      if (!box) return;

      // ----------------------------------------------------------------------
      // MẪU A: BIÊN BẢN HỌP ĐỊNH KỲ BĐH / XỨ ĐOÀN
      // ----------------------------------------------------------------------
      if (type === 'BIEN_BAN_HOP') {
        var cycleSet = new Set();
        (appData.quanLyQuy || []).forEach(function (q) { if (q.billingCycle) cycleSet.add(q.billingCycle); });
        var cycleOpts = ['<option value="">Kỳ quỹ mới nhất</option>']
          .concat(Array.from(cycleSet).map(function (cy) { return '<option value="' + esc(cy) + '">' + esc(cy) + '</option>'; }))
          .join('');
        var weekSet = new Set();
        (appData.khsh || []).forEach(function (k) { if (k.tuan) weekSet.add(k.tuan); });
        var weekOpts = ['<option value="ALL">Mọi tuần KHSH</option>']
          .concat(Array.from(weekSet).map(function (w) { return '<option value="' + esc(w) + '">' + esc(w) + '</option>'; }))
          .join('');

        var memberChips = masters
          .slice(0, 45)
          .map(function (m) {
            return '<button type="button" class="v4-att-chip px-2 py-0.5 rounded-full border border-slate-200 bg-white text-[10px] font-semibold" data-name="' + esc(m.canonicalName) + '">' + esc(m.canonicalName) + '</button>';
          })
          .join('');

        var opinionsEditorHtml = OPINION_GROUPS.map(function (g) {
          var on = draftState.opinionsEnabled[g.key] !== false;
          var val = draftState.opinions[g.key] || '';
          return (
            '<div class="p-2 rounded-xl bg-white border border-slate-200 space-y-1">' +
            '  <label class="flex items-center gap-2 text-[11px] font-bold text-slate-800 cursor-pointer">' +
            '    <input type="checkbox" class="v4-op-toggle rounded" data-op="' + esc(g.key) + '"' + (on ? ' checked' : '') + '><span>' + esc(g.label) + '</span>' +
            '  </label>' +
            '  <input type="text" class="v4-op-input w-full px-2.5 py-1.5 rounded-xl border border-slate-200 text-xs' + (on ? '' : ' opacity-50') + '" data-op="' + esc(g.key) + '" value="' + esc(val) + '" placeholder="Ý kiến ' + esc(g.label) + ' (để trống nếu dùng dòng chấm hoặc không phát sinh)...">' +
            '</div>'
          );
        }).join('');

        box.innerHTML =
          '<div class="v4-subcard p-2.5 space-y-2 border border-rose-200/70 bg-rose-50/40">' +
          '  <div class="flex items-center justify-between gap-2 flex-wrap">' +
          '    <span class="text-[11px] font-extrabold text-[#B4121B]">⚡ ĐỒNG BỘ SỐ LIỆU THỰC TẾ TỪ BMBS</span>' +
          '    <button type="button" id="v4BtnSyncBmbsMeeting" class="px-3 py-1.5 rounded-full bg-blue-600 text-white text-[11px] font-bold">⚡ Điền nhanh dữ liệu từ BMBS</button>' +
          '  </div>' +
          '  <div class="grid grid-cols-2 gap-2">' +
          '    <select id="v4SyncWeekSel" class="px-2.5 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold">' + weekOpts + '</select>' +
          '    <select id="v4SyncCycleSel" class="px-2.5 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold">' + cycleOpts + '</select>' +
          '  </div>' +
          '</div>' +

          '<div class="v4-subcard p-2.5 space-y-2">' +
          '  <p class="text-[11px] font-extrabold uppercase text-slate-800">1. Thông tin chung &amp; Thành phần tham dự</p>' +
          '  <div class="grid grid-cols-2 gap-2">' +
          '    <div><label class="text-[10.5px] font-bold text-slate-700">Giờ bắt đầu</label><input id="v4BbGioBD" value="' + esc(parsedForm.gioBatDau || '19g30') + '" placeholder="VD: 19g30" class="w-full mt-0.5 px-2.5 py-1.5 rounded-xl border border-slate-200 text-xs"></div>' +
          '    <div><label class="text-[10.5px] font-bold text-slate-700">Giờ kết thúc</label><input id="v4BbGioKT" value="' + esc(parsedForm.gioKetThuc || '21g00') + '" placeholder="VD: 21g00" class="w-full mt-0.5 px-2.5 py-1.5 rounded-xl border border-slate-200 text-xs"></div>' +
          '  </div>' +
          '  <div>' +
          '    <div class="flex items-center justify-between"><label class="text-[10.5px] font-bold text-slate-700">Địa điểm họp</label><span class="flex gap-1"><button type="button" class="v4-loc-pick text-[10px] font-bold text-blue-600 px-1.5" data-loc="Phòng họp nhà xứ">Phòng họp nhà xứ</button><button type="button" class="v4-loc-pick text-[10px] font-bold text-blue-600 px-1.5" data-loc="Trực tuyến">Trực tuyến</button></span></div>' +
          '    <input id="v4BbDiaDiem" value="' + esc(parsedForm.diaDiem || 'Phòng họp nhà xứ') + '" class="w-full mt-0.5 px-2.5 py-1.5 rounded-xl border border-slate-200 text-xs">' +
          '  </div>' +
          '  <div class="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-1">' +
          '    <label class="flex items-center gap-1.5 text-xs bg-white p-2 rounded-xl border border-slate-200"><input id="v4ChkChaTU" type="checkbox"' + (parsedForm.attChaTuyenUyPresent ? ' checked' : '') + '><span>Cha TU: <b>' + esc(parsedForm.attChaTuyenUyName || id.chaTuyenUyName) + '</b></span></label>' +
          '    <label class="flex items-center gap-1.5 text-xs bg-white p-2 rounded-xl border border-slate-200"><input id="v4ChkChaPho" type="checkbox"' + (parsedForm.attChaPhoPresent ? ' checked' : '') + '><span>Cha phó: <b>' + esc(parsedForm.attChaPhoName || id.chaPhoName) + '</b></span></label>' +
          '    <label class="flex items-center gap-1.5 text-xs bg-white p-2 rounded-xl border border-slate-200"><input id="v4ChkChuToa" type="checkbox"' + (parsedForm.attChuToaPresent !== false ? ' checked' : '') + '><span>Chủ tọa: <b>' + esc(parsedForm.attChuToaName || id.doanTruongName) + '</b></span></label>' +
          '    <label class="flex items-center gap-1.5 text-xs bg-white p-2 rounded-xl border border-slate-200"><input id="v4ChkThuKy" type="checkbox"' + (parsedForm.attThuKyPresent !== false ? ' checked' : '') + '><span>Thư ký: <b>' + esc(parsedForm.attThuKyName || id.thuKyThuQuyName) + '</b></span></label>' +
          '  </div>' +
          '  <div><label class="text-[10.5px] font-bold text-slate-700">Huynh trưởng / Trưởng Ngành tham dự (chạm tên để thêm)</label><textarea id="v4BbThanhPhan" rows="2" class="w-full mt-0.5 px-2.5 py-1.5 rounded-xl border border-slate-200 text-xs">' + esc(parsedForm.thanhPhanThamDu || '') + '</textarea><div class="flex flex-wrap gap-1 mt-1 max-h-16 overflow-y-auto">' + memberChips + '</div></div>' +
          '  <div><label class="text-[10.5px] font-bold text-slate-700">Vắng mặt (có phép / không phép)</label><input id="v4BbVang" value="' + esc(parsedForm.nguoiVang || '') + '" class="w-full mt-0.5 px-2.5 py-1.5 rounded-xl border border-slate-200 text-xs"></div>' +
          '</div>' +

          '<div class="v4-subcard p-2.5 space-y-2">' +
          '  <label class="flex items-center justify-between gap-2 cursor-pointer">' +
          '    <span class="text-[11px] font-extrabold uppercase text-slate-800">2. Huấn từ đầu giờ (nếu có Quý Cha)</span>' +
          '    <input id="v4BbIncludeHuanTu" type="checkbox"' + (parsedForm.includeHuanTu ? ' checked' : '') + '>' +
          '  </label>' +
          '  <div id="v4BbHuanTuBox" class="space-y-1.5 ' + (parsedForm.includeHuanTu ? '' : 'hidden') + '">' +
          '    <textarea id="v4BbHuanTu1" rows="2" placeholder="1. Định hướng mục vụ & đời sống thiêng liêng..." class="w-full px-2.5 py-1.5 rounded-xl border border-slate-200 text-xs">' + esc(parsedForm.huanTuMuc1 || '') + '</textarea>' +
          '    <textarea id="v4BbHuanTu2" rows="2" placeholder="2. Lưu ý khác của Quý Cha..." class="w-full px-2.5 py-1.5 rounded-xl border border-slate-200 text-xs">' + esc(parsedForm.huanTuMuc2 || '') + '</textarea>' +
          '  </div>' +
          '</div>' +

          '<div class="v4-subcard p-2.5 space-y-2">' +
          '  <p class="text-[11px] font-extrabold uppercase text-slate-800">3. Lượng giá công tác (Lịch trực • KHSH • Quỹ 5k)</p>' +
          '  <div><label class="text-[10.5px] font-bold text-slate-700">3.1 Ngày thường (Trực còi T2–T6)</label><input id="v4BbLichThuong" value="' + esc(parsedForm.evalLichNgayThuong || '') + '" class="w-full mt-0.5 px-2.5 py-1.5 rounded-xl border border-slate-200 text-xs"></div>' +
          '  <div><label class="text-[10.5px] font-bold text-slate-700">Chúa Nhật (Trực còi Sáng-Chiều, Mic chào cờ, Cầm/Hầu cờ)</label><input id="v4BbLichCN" value="' + esc(parsedForm.evalLichChuaNhat || '') + '" class="w-full mt-0.5 px-2.5 py-1.5 rounded-xl border border-slate-200 text-xs"></div>' +
          '  <div><label class="text-[10.5px] font-bold text-slate-700">Trường hợp trễ ca / bỏ ca không báo trước</label><textarea id="v4BbLichViPham" rows="2" class="w-full mt-0.5 px-2.5 py-1.5 rounded-xl border border-slate-200 text-xs">' + esc(parsedForm.evalLichViPham || '') + '</textarea></div>' +
          '  <div class="pt-1">' +
          '    <label class="text-[10.5px] font-bold text-slate-700 block mb-1">3.2 KHSH &amp; Giáo án — Ngành nộp đúng hạn:</label>' +
          '    <div class="grid grid-cols-4 gap-1.5">' +
          '      <label class="flex items-center gap-1 text-xs bg-white px-2 py-1.5 rounded-xl border border-slate-200"><input id="v4KhChien" type="checkbox"' + (parsedForm.khshDungHanChien ? ' checked' : '') + '><span>Chiên</span></label>' +
          '      <label class="flex items-center gap-1 text-xs bg-white px-2 py-1.5 rounded-xl border border-slate-200"><input id="v4KhAu" type="checkbox"' + (parsedForm.khshDungHanAu ? ' checked' : '') + '><span>Ấu</span></label>' +
          '      <label class="flex items-center gap-1 text-xs bg-white px-2 py-1.5 rounded-xl border border-slate-200"><input id="v4KhThieu" type="checkbox"' + (parsedForm.khshDungHanThieu ? ' checked' : '') + '><span>Thiếu</span></label>' +
          '      <label class="flex items-center gap-1 text-xs bg-white px-2 py-1.5 rounded-xl border border-slate-200"><input id="v4KhNghia" type="checkbox"' + (parsedForm.khshDungHanNghia ? ' checked' : '') + '><span>Nghĩa</span></label>' +
          '    </div>' +
          '  </div>' +
          '  <div><label class="text-[10.5px] font-bold text-slate-700">Ngành/Chi đoàn nộp trễ hạn</label><input id="v4BbKhshTre" value="' + esc(parsedForm.khshTreHan || '') + '" class="w-full mt-0.5 px-2.5 py-1.5 rounded-xl border border-slate-200 text-xs"></div>' +
          '  <div><label class="text-[10.5px] font-bold text-slate-700">Nhận xét chuyên môn (Phong trào – Kỹ năng – Sinh hoạt)</label><textarea id="v4BbKhshNx" rows="2" class="w-full mt-0.5 px-2.5 py-1.5 rounded-xl border border-slate-200 text-xs">' + esc(parsedForm.khshNhanXet || '') + '</textarea></div>' +
          '  <div class="pt-1 grid grid-cols-2 gap-2">' +
          '    <div><label class="text-[10.5px] font-bold text-slate-700">3.3 Kỳ thu Quỹ 5k</label><input id="v4BbQuyKy" value="' + esc(parsedForm.quyKyThu || '') + '" placeholder="VD: Tuần 49 - Tháng 12" class="w-full mt-0.5 px-2.5 py-1.5 rounded-xl border border-slate-200 text-xs"></div>' +
          '    <div><label class="text-[10.5px] font-bold text-slate-700">Tổng thực thu (VNĐ)</label><input id="v4BbQuyThu" type="number" value="' + esc(parsedForm.quyThucThu || '') + '" class="w-full mt-0.5 px-2.5 py-1.5 rounded-xl border border-slate-200 text-xs font-bold"></div>' +
          '  </div>' +
          '  <div class="grid grid-cols-3 gap-1.5">' +
          '    <div><label class="text-[10px] font-bold text-slate-700">Tiền mặt</label><input id="v4BbQuyTM" type="number" value="' + esc(parsedForm.quyTienMat || '') + '" class="w-full mt-0.5 px-2 py-1.5 rounded-xl border border-slate-200 text-xs"></div>' +
          '    <div><label class="text-[10px] font-bold text-slate-700">Chuyển khoản</label><input id="v4BbQuyCK" type="number" value="' + esc(parsedForm.quyChuyenKhoan || '') + '" class="w-full mt-0.5 px-2 py-1.5 rounded-xl border border-slate-200 text-xs"></div>' +
          '    <div><label class="text-[10px] font-bold text-slate-700">Quỹ lũy kế BMBS</label><input id="v4BbQuyLuyKe" type="number" value="' + esc(parsedForm.quyLuyKe || '') + '" class="w-full mt-0.5 px-2 py-1.5 rounded-xl border border-slate-200 text-xs font-bold"></div>' +
          '  </div>' +
          '  <div><label class="text-[10.5px] font-bold text-slate-700">Các trường hợp chưa đóng quỹ</label><textarea id="v4BbQuyNo" rows="2" class="w-full mt-0.5 px-2.5 py-1.5 rounded-xl border border-slate-200 text-xs">' + esc(parsedForm.quyChuaDong || '') + '</textarea></div>' +
          '</div>' +

          '<div class="v4-subcard p-2.5 space-y-2">' +
          '  <p class="text-[11px] font-extrabold uppercase text-slate-800">4. Phương hướng &amp; Bảng Phân công nhiệm vụ</p>' +
          '  <div><label class="text-[10.5px] font-bold text-slate-700">Chiến dịch Hoa Thiêng / Chủ đề tháng</label><input id="v4BbHoaThieng" value="' + esc(parsedForm.keHoachHoaThieng || '') + '" class="w-full mt-0.5 px-2.5 py-1.5 rounded-xl border border-slate-200 text-xs"></div>' +
          '  <div><label class="text-[10.5px] font-bold text-slate-700">Sự kiện trọng tâm</label><input id="v4BbSuKien" value="' + esc(parsedForm.keHoachSuKien || '') + '" class="w-full mt-0.5 px-2.5 py-1.5 rounded-xl border border-slate-200 text-xs"></div>' +
          '  <div><label class="text-[10.5px] font-bold text-slate-700">Tên kế hoạch phân công</label><input id="v4BbTenKHPC" value="' + esc(parsedForm.tenKeHoachPhanCong || '') + '" placeholder="VD: Chương trình Đêm Giáng Sinh 2026" class="w-full mt-0.5 px-2.5 py-1.5 rounded-xl border border-slate-200 text-xs"></div>' +
          '  <div class="flex items-center justify-between"><span class="text-[11px] font-bold text-slate-800">Bảng Phân công 5 cột</span><button type="button" id="v4AddTaskRowBtn" class="text-[11px] font-bold text-[#B4121B]">+ Thêm đầu việc</button></div>' +
          '  <div id="v4TaskRowsHost" class="space-y-1.5"></div>' +
          '</div>' +

          '<div class="v4-subcard p-2.5 space-y-2">' +
          '  <p class="text-[11px] font-extrabold uppercase text-slate-800">5. Ý kiến 4 Ngành &amp; 3 Ban Đặc Trách</p>' +
          opinionsEditorHtml +
          '  <div><label class="text-[10.5px] font-bold text-slate-700">Giải đáp &amp; Quyết nghị thống nhất của Cha TU và BĐH</label><textarea id="v4BbQuyetNghi" rows="2" class="w-full mt-0.5 px-2.5 py-1.5 rounded-xl border border-slate-200 text-xs">' + esc(parsedForm.giaiDapQuyetNghi || '') + '</textarea></div>' +
          '</div>';

        box.querySelectorAll('.v4-loc-pick').forEach(function (b) {
          b.addEventListener('click', function () {
            var el = document.getElementById('v4BbDiaDiem');
            if (el) el.value = b.getAttribute('data-loc') || '';
          });
        });
        document.getElementById('v4BbIncludeHuanTu')?.addEventListener('change', function (e) {
          var hb = document.getElementById('v4BbHuanTuBox');
          if (hb) hb.classList.toggle('hidden', !e.target.checked);
        });
        document.getElementById('v4ChkChaTU')?.addEventListener('change', function (e) {
          var cb = document.getElementById('v4BbIncludeHuanTu');
          var hb = document.getElementById('v4BbHuanTuBox');
          if (e.target.checked && cb && !cb.checked) {
            cb.checked = true;
            if (hb) hb.classList.remove('hidden');
          }
        });
        box.querySelectorAll('.v4-att-chip').forEach(function (b) {
          b.addEventListener('click', function () {
            var ta = document.getElementById('v4BbThanhPhan');
            var nm = b.getAttribute('data-name');
            if (!ta || !nm) return;
            var cur = ta.value.trim();
            if (cur.indexOf(nm) === -1) ta.value = cur ? cur + ', ' + nm : nm;
          });
        });
        box.querySelectorAll('.v4-op-toggle').forEach(function (cb) {
          cb.addEventListener('change', function () {
            var k = cb.getAttribute('data-op');
            draftState.opinionsEnabled[k] = cb.checked;
            var inp = box.querySelector('.v4-op-input[data-op="' + k + '"]');
            if (inp) inp.classList.toggle('opacity-50', !cb.checked);
          });
        });
        box.querySelectorAll('.v4-op-input').forEach(function (inp) {
          inp.addEventListener('input', function () {
            draftState.opinions[inp.getAttribute('data-op')] = inp.value;
          });
        });
        drawTaskRowsEditor('v4TaskRowsHost');
        document.getElementById('v4AddTaskRowBtn')?.addEventListener('click', function () {
          draftState.taskRows.push(createEmptyTaskRow());
          drawTaskRowsEditor('v4TaskRowsHost');
        });
        document.getElementById('v4BtnSyncBmbsMeeting')?.addEventListener('click', function () {
          var wk = document.getElementById('v4SyncWeekSel')?.value || 'ALL';
          var cy = document.getElementById('v4SyncCycleSel')?.value || '';
          var synced = extractBmbsSummaryForMeeting(cy, wk);
          if (!synced) return;
          document.getElementById('v4BbLichThuong').value = synced.evalLichNgayThuong;
          document.getElementById('v4BbLichCN').value = synced.evalLichChuaNhat;
          document.getElementById('v4BbLichViPham').value = synced.evalLichViPham;
          document.getElementById('v4KhChien').checked = synced.khshDungHanChien;
          document.getElementById('v4KhAu').checked = synced.khshDungHanAu;
          document.getElementById('v4KhThieu').checked = synced.khshDungHanThieu;
          document.getElementById('v4KhNghia').checked = synced.khshDungHanNghia;
          document.getElementById('v4BbKhshTre').value = synced.khshTreHan;
          document.getElementById('v4BbQuyKy').value = synced.quyKyThu;
          document.getElementById('v4BbQuyThu').value = synced.quyThucThu;
          document.getElementById('v4BbQuyTM').value = synced.quyTienMat;
          document.getElementById('v4BbQuyCK').value = synced.quyChuyenKhoan;
          document.getElementById('v4BbQuyLuyKe').value = synced.quyLuyKe;
          document.getElementById('v4BbQuyNo').value = synced.quyChuaDong;
          c.showToast('Đã đồng bộ số liệu Lịch trực, KHSH & Quỹ 5k từ BMBS!', 'success');
        });

      // ----------------------------------------------------------------------
      // MẪU B: CHƯƠNG TRÌNH / KẾ HOẠCH HOẠT ĐỘNG PHONG TRÀO
      // ----------------------------------------------------------------------
      } else if (type === 'KE_HOACH') {
        function drawSectionsEditor() {
          var sHost = document.getElementById('v4KhSectionsHost');
          if (!sHost) return;
          sHost.innerHTML = draftState.khSections
            .map(function (sec, idx) {
              var on = sec.visible !== false;
              return (
                '<div class="p-2.5 rounded-2xl bg-white border border-slate-200 space-y-1.5">' +
                '  <div class="flex items-center justify-between gap-1.5">' +
                '    <div class="flex items-center gap-1.5 flex-1 min-w-0">' +
                '      <input data-idx="' + idx + '" data-k="roman" value="' + esc(sec.roman) + '" class="v4-kh-sec-inp w-12 px-2 py-1 rounded-xl border border-slate-200 text-xs font-bold text-center">' +
                '      <input data-idx="' + idx + '" data-k="title" value="' + esc(sec.title) + '" class="v4-kh-sec-inp flex-1 min-w-0 px-2.5 py-1 rounded-xl border border-slate-200 text-xs font-bold uppercase">' +
                '    </div>' +
                '    <label class="flex items-center gap-1 text-[10.5px] font-semibold shrink-0"><input type="checkbox" class="v4-kh-sec-vis" data-idx="' + idx + '"' + (on ? ' checked' : '') + '>Hiện</label>' +
                (draftState.khSections.length > 1
                  ? '<button type="button" class="v4-kh-sec-del text-rose-600 text-xs font-bold px-1" data-idx="' + idx + '">×</button>'
                  : '') +
                '  </div>' +
                (idx === 1
                  ? '<div class="flex justify-end"><button type="button" class="v4-kh-insert-timeline text-[10px] font-bold text-blue-600" data-idx="' + idx + '">+ Chèn khung 5 mốc 1..5</button></div>'
                  : '') +
                '  <textarea data-idx="' + idx + '" data-k="body" rows="3" placeholder="Nội dung mục ' + esc(sec.roman) + '..." class="v4-kh-sec-inp w-full px-2.5 py-1.5 rounded-xl border border-slate-200 text-xs' + (on ? '' : ' opacity-50') + '">' + esc(sec.body || '') + '</textarea>' +
                '</div>'
              );
            })
            .join('');

          sHost.querySelectorAll('.v4-kh-sec-inp').forEach(function (inp) {
            inp.addEventListener('input', function () {
              var i = Number(inp.getAttribute('data-idx'));
              var k = inp.getAttribute('data-k');
              draftState.khSections[i][k] = inp.value;
            });
          });
          sHost.querySelectorAll('.v4-kh-sec-vis').forEach(function (cb) {
            cb.addEventListener('change', function () {
              var i = Number(cb.getAttribute('data-idx'));
              draftState.khSections[i].visible = cb.checked;
            });
          });
          sHost.querySelectorAll('.v4-kh-sec-del').forEach(function (btn) {
            btn.addEventListener('click', function () {
              var i = Number(btn.getAttribute('data-idx'));
              draftState.khSections.splice(i, 1);
              drawSectionsEditor();
            });
          });
          sHost.querySelectorAll('.v4-kh-insert-timeline').forEach(function (btn) {
            btn.addEventListener('click', function () {
              var i = Number(btn.getAttribute('data-idx'));
              var tmpl =
                '1. Thời gian phát động: ...\n' +
                '2. Hạn chót đăng ký / nộp: ...\n' +
                '3. Thời gian tổ chức chính thức: ...\n' +
                '4. Đối tượng tham gia: ...\n' +
                '5. Địa điểm tổ chức: Nhà xứ Giáo xứ Bến Siêu.';
              draftState.khSections[i].body = draftState.khSections[i].body ? draftState.khSections[i].body + '\n' + tmpl : tmpl;
              drawSectionsEditor();
            });
          });
        }

        function drawScheduleRowsEditor() {
          var hostEl = document.getElementById('v4KhSchedRowsHost');
          if (!hostEl) return;
          hostEl.innerHTML = draftState.khScheduleRows
            .map(function (r, idx) {
              return (
                '<div class="grid grid-cols-12 gap-1 items-center">' +
                '  <input data-idx="' + idx + '" data-k="thoiGian" value="' + esc(r.thoiGian) + '" placeholder="19g30" class="v4-kh-sc-inp col-span-3 px-2 py-1.5 rounded-xl border border-slate-200 text-xs">' +
                '  <input data-idx="' + idx + '" data-k="noiDung" value="' + esc(r.noiDung) + '" placeholder="Nội dung hoạt động" class="v4-kh-sc-inp col-span-5 px-2 py-1.5 rounded-xl border border-slate-200 text-xs">' +
                '  <input data-idx="' + idx + '" data-k="phuTrach" value="' + esc(r.phuTrach) + '" placeholder="Phụ trách" class="v4-kh-sc-inp col-span-3 px-2 py-1.5 rounded-xl border border-slate-200 text-xs">' +
                '  <button type="button" data-idx="' + idx + '" class="v4-kh-sc-del col-span-1 text-rose-600 text-xs font-bold">×</button>' +
                '</div>'
              );
            })
            .join('');
          hostEl.querySelectorAll('.v4-kh-sc-inp').forEach(function (inp) {
            inp.addEventListener('input', function () {
              draftState.khScheduleRows[Number(inp.getAttribute('data-idx'))][inp.getAttribute('data-k')] = inp.value;
            });
          });
          hostEl.querySelectorAll('.v4-kh-sc-del').forEach(function (b) {
            b.addEventListener('click', function () {
              if (draftState.khScheduleRows.length > 1) {
                draftState.khScheduleRows.splice(Number(b.getAttribute('data-idx')), 1);
                drawScheduleRowsEditor();
              }
            });
          });
        }

        function drawBudgetRowsEditor() {
          var bHost = document.getElementById('v4BudgetRowsHost');
          if (!bHost) return;
          var sum = 0;
          bHost.innerHTML = draftState.budgetRows
            .map(function (row, idx) {
              sum += Number(row.qty || 1) * Number(row.unitPrice || 0);
              return (
                '<div class="grid grid-cols-12 gap-1 items-center">' +
                '  <input data-idx="' + idx + '" data-k="item" value="' + esc(row.item) + '" placeholder="Hạng mục" class="v4-b-inp col-span-6 px-2 py-1.5 rounded-xl border border-slate-200 text-xs">' +
                '  <input data-idx="' + idx + '" data-k="qty" type="number" value="' + Number(row.qty || 1) + '" class="v4-b-inp col-span-2 px-2 py-1.5 rounded-xl border border-slate-200 text-xs text-center">' +
                '  <input data-idx="' + idx + '" data-k="unitPrice" type="number" value="' + Number(row.unitPrice || 0) + '" class="v4-b-inp col-span-3 px-2 py-1.5 rounded-xl border border-slate-200 text-xs">' +
                '  <button type="button" data-idx="' + idx + '" class="v4-b-del col-span-1 text-rose-600 text-xs font-bold">×</button>' +
                '</div>'
              );
            })
            .join('') +
            '<p class="text-[11px] font-extrabold text-right text-[#B4121B]">Tổng dự trù: ' + fmtVND(sum) + '</p>';
          bHost.querySelectorAll('.v4-b-inp').forEach(function (inp) {
            inp.addEventListener('input', function () {
              var i = Number(inp.getAttribute('data-idx'));
              var k = inp.getAttribute('data-k');
              draftState.budgetRows[i][k] = k === 'item' ? inp.value : Number(inp.value || 0);
              var totalEl = bHost.querySelector('p');
              if (totalEl) {
                var nextSum = draftState.budgetRows.reduce(function (sVal, r) {
                  return sVal + Number(r.qty || 1) * Number(r.unitPrice || 0);
                }, 0);
                totalEl.textContent = 'Tổng dự trù: ' + fmtVND(nextSum);
              }
            });
          });
          bHost.querySelectorAll('.v4-b-del').forEach(function (b) {
            b.addEventListener('click', function () {
              if (draftState.budgetRows.length > 1) {
                draftState.budgetRows.splice(Number(b.getAttribute('data-idx')), 1);
                drawBudgetRowsEditor();
              }
            });
          });
        }

        box.innerHTML =
          '<div class="grid grid-cols-1 sm:grid-cols-2 gap-2">' +
          '  <div><label class="text-[11px] font-bold text-slate-700">Phụ đề / Đối tượng áp dụng (IN HOA)</label><input id="v4KhDoiTuong" value="' + esc(parsedForm.doiTuongApDung || 'DÀNH CHO HUYNH TRƯỞNG – DỰ TRƯỞNG') + '" class="w-full mt-0.5 px-3 py-2 rounded-2xl border border-slate-200 text-xs font-semibold"></div>' +
          '  <div><label class="text-[11px] font-bold text-slate-700">Chủ đề / Châm ngôn (tự ẩn nếu trống)</label><input id="v4KhChuDe" value="' + esc(parsedForm.chuDeChuongTrinh || parsedForm.cauLoiChua || '') + '" placeholder="VD: Trao món quà nhỏ – Gửi yêu thương lớn" class="w-full mt-0.5 px-3 py-2 rounded-2xl border border-slate-200 text-xs italic"></div>' +
          '</div>' +
          '<div class="flex items-center justify-between"><span class="text-[11px] font-extrabold uppercase text-slate-800">Các Mục La Mã (I..VI)</span><button type="button" id="v4AddKhSectionBtn" class="text-[11px] font-bold text-[#B4121B]">+ Thêm mục mới</button></div>' +
          '<div id="v4KhSectionsHost" class="space-y-2"></div>' +
          '<div class="v4-subcard p-2.5 space-y-2">' +
          '  <p class="text-[11px] font-extrabold text-slate-800">Bảng đính kèm &amp; Chữ ký cuối trang</p>' +
          '  <div class="flex flex-wrap gap-2 text-xs font-semibold">' +
          '    <label class="flex items-center gap-1.5 cursor-pointer"><input id="v4ChkKhSched" type="checkbox"' + (parsedForm.showScheduleTable ? ' checked' : '') + '><span>Bảng Khung Thời Gian</span></label>' +
          '    <label class="flex items-center gap-1.5 cursor-pointer"><input id="v4ChkKhBudget" type="checkbox"' + (parsedForm.showBudgetTable ? ' checked' : '') + '><span>Bảng Dự trù Kinh phí</span></label>' +
          '    <label class="flex items-center gap-1.5 cursor-pointer"><input id="v4ChkKhTasks" type="checkbox"' + (parsedForm.showTaskTable ? ' checked' : '') + '><span>Bảng Phân công 5 cột</span></label>' +
          '    <label class="flex items-center gap-1.5 cursor-pointer"><input id="v4ChkKhSigNames" type="checkbox"' + (parsedForm.includeSignatureNames !== false ? ' checked' : '') + '><span>Điền sẵn tên dưới chữ ký</span></label>' +
          '  </div>' +
          '  <div id="v4KhSchedBox" class="' + (parsedForm.showScheduleTable ? '' : 'hidden') + ' space-y-1.5 pt-1"><div class="flex justify-between"><span class="text-[11px] font-bold">Khung thời gian</span><button type="button" id="v4AddKhSchedBtn" class="text-[11px] font-bold text-[#B4121B]">+ Thêm dòng</button></div><div id="v4KhSchedRowsHost" class="space-y-1"></div></div>' +
          '  <div id="v4KhBudgetBox" class="' + (parsedForm.showBudgetTable ? '' : 'hidden') + ' space-y-1.5 pt-1"><div class="flex justify-between"><span class="text-[11px] font-bold">Dự trù kinh phí</span><button type="button" id="v4AddBudgetRow" class="text-[11px] font-bold text-[#B4121B]">+ Thêm dòng</button></div><div id="v4BudgetRowsHost" class="space-y-1"></div></div>' +
          '  <div id="v4KhTasksBox" class="' + (parsedForm.showTaskTable ? '' : 'hidden') + ' space-y-1.5 pt-1"><div class="flex justify-between"><span class="text-[11px] font-bold">Phân công 5 cột</span><button type="button" id="v4AddKhTaskBtn" class="text-[11px] font-bold text-[#B4121B]">+ Thêm việc</button></div><div id="v4KhTaskRowsHost" class="space-y-1.5"></div></div>' +
          '</div>';

        drawSectionsEditor();
        drawScheduleRowsEditor();
        drawBudgetRowsEditor();
        drawTaskRowsEditor('v4KhTaskRowsHost');

        document.getElementById('v4AddKhSectionBtn')?.addEventListener('click', function () {
          var romans = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];
          var nextR = romans[draftState.khSections.length] || String(draftState.khSections.length + 1);
          draftState.khSections.push({ roman: nextR, title: 'MỤC BỔ SUNG', body: '', visible: true });
          drawSectionsEditor();
        });
        document.getElementById('v4ChkKhSched')?.addEventListener('change', function (e) {
          document.getElementById('v4KhSchedBox')?.classList.toggle('hidden', !e.target.checked);
        });
        document.getElementById('v4ChkKhBudget')?.addEventListener('change', function (e) {
          document.getElementById('v4KhBudgetBox')?.classList.toggle('hidden', !e.target.checked);
        });
        document.getElementById('v4ChkKhTasks')?.addEventListener('change', function (e) {
          document.getElementById('v4KhTasksBox')?.classList.toggle('hidden', !e.target.checked);
        });
        document.getElementById('v4AddKhSchedBtn')?.addEventListener('click', function () {
          draftState.khScheduleRows.push(createEmptyScheduleRow());
          drawScheduleRowsEditor();
        });
        document.getElementById('v4AddBudgetRow')?.addEventListener('click', function () {
          draftState.budgetRows.push({ item: '', qty: 1, unitPrice: 0 });
          drawBudgetRowsEditor();
        });
        document.getElementById('v4AddKhTaskBtn')?.addEventListener('click', function () {
          draftState.taskRows.push(createEmptyTaskRow());
          drawTaskRowsEditor('v4KhTaskRowsHost');
        });

      // ----------------------------------------------------------------------
      // MẪU C: PHIẾU THU / PHIẾU CHI
      // ----------------------------------------------------------------------
      } else if (type === 'PHIEU_THU' || type === 'PHIEU_CHI') {
        var initAmt = Number(parsedForm.soTien || 0);
        var pmCur = String(parsedForm.paymentMethod || 'TIEN_MAT').toUpperCase();
        box.innerHTML =
          '<div class="grid grid-cols-2 gap-2">' +
          '  <div><label class="text-[11px] font-bold text-slate-700">' + (type === 'PHIEU_THU' ? 'Người nộp tiền' : 'Người nhận tiền') + '</label><input id="v4FldNguoi" list="v4MemberSuggestList" value="' + esc(parsedForm.nguoiNopNhan || user.fullName) + '" class="w-full mt-0.5 px-3 py-2 rounded-2xl border border-slate-200 text-xs"></div>' +
          '  <div><label class="text-[11px] font-bold text-slate-700">Số tiền (VNĐ)</label><input id="v4FldSoTien" type="number" value="' + (initAmt || '') + '" class="w-full mt-0.5 px-3 py-2 rounded-2xl border border-slate-200 text-xs font-bold"></div>' +
          '</div>' +
          '<p id="v4FldSoTienChuPreview" class="text-[11px] italic text-rose-700 font-semibold">' + esc(initAmt ? docSoTienTiengViet(initAmt) : 'Nhập số tiền để tự động đọc ra chữ...') + '</p>' +
          '<div class="flex items-center gap-4 bg-slate-50 p-2.5 rounded-2xl border border-slate-200 text-xs font-semibold">' +
          '  <span>Hình thức:</span>' +
          '  <label class="flex items-center gap-1.5 cursor-pointer"><input type="radio" name="v4PayMethod" value="TIEN_MAT"' + (pmCur.indexOf('CHUYEN') === -1 ? ' checked' : '') + '><span>Tiền mặt</span></label>' +
          '  <label class="flex items-center gap-1.5 cursor-pointer"><input type="radio" name="v4PayMethod" value="CHUYEN_KHOAN"' + (pmCur.indexOf('CHUYEN') !== -1 ? ' checked' : '') + '><span>Chuyển khoản</span></label>' +
          '</div>' +
          '<div><label class="text-[11px] font-bold text-slate-700">Lý do ' + (type === 'PHIEU_THU' ? 'thu' : 'chi') + '</label><input id="v4FldNoiDung" value="' + esc(parsedForm.noiDung || '') + '" class="w-full mt-0.5 px-3 py-2 rounded-2xl border border-slate-200 text-xs"></div>' +
          '<div><label class="text-[11px] font-bold text-slate-700">Chứng từ gốc kèm theo</label><input id="v4FldChungTu" value="' + esc(parsedForm.chungTuKemTheo || '') + '" placeholder="VD: Hóa đơn, ảnh chuyển khoản..." class="w-full mt-0.5 px-3 py-2 rounded-2xl border border-slate-200 text-xs"></div>' +
          '<label class="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer"><input id="v4ChkChaConfirm" type="checkbox"' + (parsedForm.includeChaConfirm ? ' checked' : '') + '><span>Thêm cột Xác nhận của Cha Tuyên Úy (khoản lớn)</span></label>';

        document.getElementById('v4FldSoTien')?.addEventListener('input', function (e) {
          var v = Number(e.target.value || 0);
          var pEl = document.getElementById('v4FldSoTienChuPreview');
          if (pEl) pEl.textContent = v > 0 ? docSoTienTiengViet(v) : 'Nhập số tiền để tự động đọc ra chữ...';
        });

      // ----------------------------------------------------------------------
      // MẪU D: BIÊN BẢN NHẮC NHỞ & ĐỒNG HÀNH KỶ LUẬT
      // ----------------------------------------------------------------------
      } else if (type === 'BIEN_BAN_KY_LUAT') {
        box.innerHTML =
          '<div class="flex items-end gap-2">' +
          '  <div class="flex-1"><label class="text-[11px] font-bold text-slate-700">Huynh trưởng / Dự trưởng được đồng hành</label><input id="v4FldDuongSu" list="v4MemberSuggestList" value="' + esc(parsedForm.duongSu || '') + '" class="w-full mt-0.5 px-3 py-2 rounded-2xl border border-slate-200 text-xs"></div>' +
          '  <button type="button" id="v4BtnPullDiscipline" class="px-3 py-2 rounded-2xl bg-rose-50 text-rose-700 text-[11px] font-bold shrink-0">⚡ Kéo lịch sử KL</button>' +
          '</div>' +
          '<div><label class="text-[11px] font-bold text-slate-700">Lịch sử chuyên cần gần đây (trễ ca / khăn quàng / vắng)</label><textarea id="v4FldLichSuKL" rows="2" class="w-full mt-0.5 px-3 py-2 rounded-2xl border border-slate-200 text-xs">' + esc(parsedForm.lichSuViPham || '') + '</textarea></div>' +
          '<div><label class="text-[11px] font-bold text-slate-700">Nội dung sự việc cần lưu ý</label><textarea id="v4FldNoiDung" rows="3" class="w-full mt-0.5 px-3 py-2 rounded-2xl border border-slate-200 text-xs">' + esc(parsedForm.noiDungChinh || '') + '</textarea></div>' +
          '<div><label class="text-[11px] font-bold text-slate-700">Chia sẻ / Lời trình bày của Huynh trưởng</label><textarea id="v4FldYKien" rows="2" class="w-full mt-0.5 px-3 py-2 rounded-2xl border border-slate-200 text-xs">' + esc(parsedForm.yKienDuongSu || '') + '</textarea></div>' +
          '<div><label class="text-[11px] font-bold text-slate-700">Hướng khắc phục – Hy sinh đền bù &amp; Cam kết sửa đổi</label><textarea id="v4FldXuLy" rows="2" class="w-full mt-0.5 px-3 py-2 rounded-2xl border border-slate-200 text-xs">' + esc(parsedForm.hinhThucXuLy || '') + '</textarea></div>' +
          '<div class="grid grid-cols-2 gap-2 items-center">' +
          '  <div><label class="text-[11px] font-bold text-slate-700">Đại diện Ban kỷ luật</label><input id="v4FldDaiDienKL" value="' + esc(parsedForm.daiDienBanKl || '') + '" list="v4MemberSuggestList" class="w-full mt-0.5 px-3 py-2 rounded-2xl border border-slate-200 text-xs"></div>' +
          '  <label class="flex items-center gap-1.5 text-xs font-semibold pt-4"><input id="v4ChkChaConfirm" type="checkbox"' + (parsedForm.includeChaConfirm ? ' checked' : '') + '><span>Cần Cha TU xác nhận</span></label>' +
          '</div>';

        document.getElementById('v4BtnPullDiscipline')?.addEventListener('click', function () {
          var targetName = (document.getElementById('v4FldDuongSu').value || '').trim().toLowerCase();
          var klList = (appData.kyLuat || []).filter(function (k) {
            return k.status !== 'REVERTED' && (!targetName || String(k.name || '').toLowerCase().indexOf(targetName) !== -1);
          });
          document.getElementById('v4FldLichSuKL').value = klList.slice(0, 8).map(function (k) {
            return '- ' + k.ngay + ': ' + k.loai + ' (' + k.pointsDelta + 'đ)' + (k.lyDo ? ' - ' + k.lyDo : '');
          }).join('\n') || 'Chưa có ghi nhận vi phạm chuyên cần nào.';
        });

      // ----------------------------------------------------------------------
      // MẪU E: THÔNG BÁO / QUYẾT ĐỊNH PHÂN CÔNG NHÂN SỰ & MỤC VỤ
      // ----------------------------------------------------------------------
      } else if (type === 'QUYET_DINH_NHAN_SU') {
        function drawStaffRowsEditor() {
          var stHost = document.getElementById('v4StaffRowsHost');
          if (!stHost) return;
          stHost.innerHTML = draftState.staffRows
            .map(function (row, idx) {
              return (
                '<div class="p-2 rounded-2xl bg-white border border-slate-200 space-y-1.5">' +
                '  <div class="flex items-center justify-between"><span class="text-[10.5px] font-bold text-slate-600">Nhân sự #' + (idx + 1) + '</span><button type="button" data-idx="' + idx + '" class="v4-st-del text-rose-600 text-xs font-bold">Xóa ×</button></div>' +
                '  <div class="grid grid-cols-2 gap-1.5">' +
                '    <input data-idx="' + idx + '" data-k="hoTen" list="v4MemberSuggestList" value="' + esc(row.hoTen) + '" placeholder="Tên Thánh & Họ Tên" class="v4-st-inp px-2.5 py-1.5 rounded-xl border border-slate-200 text-xs">' +
                '    <input data-idx="' + idx + '" data-k="capBac" value="' + esc(row.capBac) + '" placeholder="Cấp bậc" class="v4-st-inp px-2.5 py-1.5 rounded-xl border border-slate-200 text-xs">' +
                '  </div>' +
                '  <div class="grid grid-cols-2 gap-1.5">' +
                '    <input data-idx="' + idx + '" data-k="nhiemVu" value="' + esc(row.nhiemVu) + '" placeholder="Ngành / Ban nhận nhiệm vụ" class="v4-st-inp px-2.5 py-1.5 rounded-xl border border-slate-200 text-xs">' +
                '    <input data-idx="' + idx + '" data-k="ghiChu" value="' + esc(row.ghiChu) + '" placeholder="Ghi chú" class="v4-st-inp px-2.5 py-1.5 rounded-xl border border-slate-200 text-xs">' +
                '  </div>' +
                '</div>'
              );
            })
            .join('');
          stHost.querySelectorAll('.v4-st-inp').forEach(function (inp) {
            inp.addEventListener('input', function () {
              var i = Number(inp.getAttribute('data-idx'));
              var k = inp.getAttribute('data-k');
              draftState.staffRows[i][k] = inp.value;
            });
          });
          stHost.querySelectorAll('.v4-st-del').forEach(function (b) {
            b.addEventListener('click', function () {
              if (draftState.staffRows.length > 1) {
                draftState.staffRows.splice(Number(b.getAttribute('data-idx')), 1);
                drawStaffRowsEditor();
              }
            });
          });
        }

        var memberOpts = ['<option value="">-- Chọn nhanh Trưởng từ DANH_SACH vào bảng --</option>']
          .concat(masters.map(function (m) {
            return '<option value="' + esc(m.personId) + '">' + esc(m.canonicalName) + ' (' + esc(m.capBac || 'Dự trưởng') + ' • ' + esc(m.nganh) + ')</option>';
          }))
          .join('');

        box.innerHTML =
          '<div class="grid grid-cols-2 gap-2">' +
          '  <div><label class="text-[11px] font-bold text-slate-700">Hạng mục</label><select id="v4FldNsLoai" class="w-full mt-0.5 px-3 py-2 rounded-2xl border border-slate-200 text-xs font-semibold">' +
          '    <option value="Phân công Ngành & Ban Đặc Trách"' + (parsedForm.nhanSuLoai === 'Phân công Ngành & Ban Đặc Trách' ? ' selected' : '') + '>Phân công Ngành &amp; Ban</option>' +
          '    <option value="Thông báo Lịch trực Lễ Trọng"' + (parsedForm.nhanSuLoai === 'Thông báo Lịch trực Lễ Trọng' ? ' selected' : '') + '>TB Lịch trực Lễ Trọng</option>' +
          '    <option value="Quyết định Bổ nhiệm / Tiếp nhận"' + (parsedForm.nhanSuLoai === 'Quyết định Bổ nhiệm / Tiếp nhận' ? ' selected' : '') + '>QĐ Bổ nhiệm / Tiếp nhận</option>' +
          '  </select></div>' +
          '  <div><label class="text-[11px] font-bold text-slate-700">Hiệu lực từ ngày</label><input id="v4FldHieuLuc" value="' + esc(parsedForm.hieuLucTu || todayStrVN()) + '" class="w-full mt-0.5 px-3 py-2 rounded-2xl border border-slate-200 text-xs"></div>' +
          '</div>' +
          '<div><label class="text-[11px] font-bold text-slate-700">Phụ đề (VD: NĂM HỌC GIÁO LÝ 2026–2027)</label><input id="v4KhDoiTuong" value="' + esc(parsedForm.doiTuongApDung || '') + '" class="w-full mt-0.5 px-3 py-2 rounded-2xl border border-slate-200 text-xs"></div>' +
          '<div><label class="text-[11px] font-bold text-slate-700">Căn cứ &amp; Nội dung điều khoản phân công</label><textarea id="v4FldNoiDung" rows="3" class="w-full mt-0.5 px-3 py-2 rounded-2xl border border-slate-200 text-xs">' + esc(parsedForm.noiDungChinh || 'Căn cứ nhu cầu mục vụ và sinh hoạt Giáo lý tại Giáo xứ Bến Siêu, Ban Điều Hành Xứ Đoàn Lòng Chúa Thương Xót thống nhất phân công nhân sự phụ trách 4 Ngành (Chiên, Ấu, Thiếu, Nghĩa) và 3 Ban đặc trách như sau:') + '</textarea></div>' +
          '<div class="v4-subcard p-2.5 space-y-2">' +
          '  <div class="flex items-center justify-between gap-2"><span class="text-[11px] font-extrabold text-slate-800">Bảng Danh sách Nhân sự</span><button type="button" id="v4AddStaffRowBtn" class="text-[11px] font-bold text-[#B4121B]">+ Thêm dòng</button></div>' +
          '  <select id="v4PickStaffMember" class="w-full px-2.5 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold">' + memberOpts + '</select>' +
          '  <div id="v4StaffRowsHost" class="space-y-1.5"></div>' +
          '</div>';

        drawStaffRowsEditor();
        document.getElementById('v4AddStaffRowBtn')?.addEventListener('click', function () {
          draftState.staffRows.push(createEmptyStaffRow());
          drawStaffRowsEditor();
        });
        document.getElementById('v4PickStaffMember')?.addEventListener('change', function (e) {
          var pid = e.target.value;
          if (!pid) return;
          var m = masters.find(function (x) { return x.personId === pid; });
          if (m) {
            if (draftState.staffRows.length === 1 && !draftState.staffRows[0].hoTen) {
              draftState.staffRows[0] = { hoTen: m.canonicalName, capBac: m.capBac || 'Dự trưởng', nhiemVu: 'Ngành ' + m.nganh, ghiChu: m.roleTitle || '' };
            } else {
              draftState.staffRows.push({ hoTen: m.canonicalName, capBac: m.capBac || 'Dự trưởng', nhiemVu: 'Ngành ' + m.nganh, ghiChu: m.roleTitle || '' });
            }
            drawStaffRowsEditor();
          }
          e.target.value = '';
        });

      // ----------------------------------------------------------------------
      // MẪU F: BÁO CÁO TỔNG KẾT / TỜ TRÌNH CHA TUYÊN ÚY
      // ----------------------------------------------------------------------
      } else {
        box.innerHTML =
          '<div><label class="text-[11px] font-bold text-slate-700">Kính trình</label><input id="v4FldKinhTrinh" value="' + esc(parsedForm.kinhTrinh || ('Cha Tuyên Úy ' + id.chaTuyenUyName + ' & Cha Phó ' + id.chaPhoName)) + '" class="w-full mt-0.5 px-3 py-2 rounded-2xl border border-slate-200 text-xs"></div>' +
          '<div><label class="text-[11px] font-bold text-slate-700">Phụ đề (tùy chọn)</label><input id="v4KhDoiTuong" value="' + esc(parsedForm.doiTuongApDung || '') + '" placeholder="VD: BÁO CÁO MỤC VỤ HỌC KỲ I" class="w-full mt-0.5 px-3 py-2 rounded-2xl border border-slate-200 text-xs"></div>' +
          '<div class="flex items-center justify-between gap-2 bg-emerald-50/70 p-2.5 rounded-2xl border border-emerald-200">' +
          '  <span class="text-[11px] font-bold text-emerald-900">Số liệu thời gian thực từ BMBS</span>' +
          '  <button type="button" id="v4BtnPullLiveReportStats" class="px-3 py-1.5 rounded-full bg-blue-600 text-white text-[11px] font-bold shrink-0">⚡ Chèn bảng tổng hợp BMBS</button>' +
          '</div>' +
          '<div><label class="text-[11px] font-bold text-slate-700">Nội dung Báo cáo &amp; Số liệu Xứ đoàn</label><textarea id="v4FldNoiDung" rows="5" class="w-full mt-0.5 px-3 py-2 rounded-2xl border border-slate-200 text-xs">' + esc(parsedForm.noiDungChinh || '') + '</textarea></div>' +
          '<div><label class="text-[11px] font-bold text-slate-700">Kiến nghị / Xin ý kiến chỉ đạo của Quý Cha</label><textarea id="v4FldKetLuan" rows="3" class="w-full mt-0.5 px-3 py-2 rounded-2xl border border-slate-200 text-xs">' + esc(parsedForm.ketLuanPhanCong || '') + '</textarea></div>';

        document.getElementById('v4BtnPullLiveReportStats')?.addEventListener('click', function () {
          c.showLoading('Đang tổng hợp số liệu thực tế BMBS...');
          window.google.script.run
            .withSuccessHandler(function (res) {
              c.hideLoading();
              if (!res || !res.success || !res.stats) return;
              var st = res.stats;
              var t = st.treasuryToanDoan || {};
              var dues = st.duesBreakdown || { cashTotal: 0, transferTotal: 0 };
              var khBr = st.khshByBranch || {};
              var block =
                'BẢNG TỔNG HỢP SỐ LIỆU THỰC TẾ (' + st.currentTerm + '):\n' +
                '1. Nhân sự Ban Huynh Trưởng đang phục vụ: ' + st.totalActiveLeaders + ' Trưởng ' +
                '(Chiên: ' + (st.byBranchCount['Chiên'] || 0) + ', Ấu: ' + (st.byBranchCount['Ấu'] || 0) + ', Thiếu: ' + (st.byBranchCount['Thiếu'] || 0) + ', Nghĩa: ' + (st.byBranchCount['Nghĩa'] || 0) + ').\n' +
                '2. Lịch trực & Phụng vụ (T2–T6 & Chúa Nhật): ' + st.totalCurrentShifts + ' lượt phân công (Đúng giờ: ' + st.shiftsOnTime + ' lượt); Điểm Chuyên cần TB: ' + st.avgDiligenceScore + '/100đ.\n' +
                '3. Giáo án KHSH 4 Ngành: Tổng ' + st.totalKhshSubmitted + ' bài ' +
                '(Chiên: ' + ((khBr['Chiên'] && khBr['Chiên'].total) || 0) + ', Ấu: ' + ((khBr['Ấu'] && khBr['Ấu'].total) || 0) + ', Thiếu: ' + ((khBr['Thiếu'] && khBr['Thiếu'].total) || 0) + ', Nghĩa: ' + ((khBr['Nghĩa'] && khBr['Nghĩa'].total) || 0) + ').\n' +
                '4. Tài chính Quỹ Xứ Đoàn:\n' +
                '   - Quỹ 5k đã thu: ' + fmtVND(t.tongThuQuy5k) + ' (Tiền mặt: ' + fmtVND(dues.cashTotal) + ' | Chuyển khoản: ' + fmtVND(dues.transferTotal) + ')\n' +
                '   - Tồn đầu & Thu khác: ' + fmtVND((t.tonDauKy || 0) + (t.tongThuKhac || 0)) + ' | Tổng đã chi: ' + fmtVND(t.tongChi) + '\n' +
                '   - TỒN QUỸ THỰC TẾ HIỆN TẠI: ' + fmtVND(t.tongQuyThucTe) + ' (' + docSoTienTiengViet(t.tongQuyThucTe) + ').';
              var ta = document.getElementById('v4FldNoiDung');
              if (ta) ta.value = ta.value.trim() ? ta.value + '\n\n' + block : block;
              c.showToast('Đã chèn bảng số liệu tổng hợp BMBS!', 'success');
            })
            .withFailureHandler(function (err) {
              c.hideLoading();
              c.showToast('Lỗi: ' + (err && err.message ? err.message : err), 'error');
            })
            .apiLaySoLieuBaoCaoTuDong();
        });
      }
    }

    renderDynamicFields();
    document.getElementById('v4DocLoai')?.addEventListener('change', function (e) {
      var nextType = e.target.value;
      var hSel = document.getElementById('v4DocHeaderStyle');
      if (hSel) hSel.value = getDefaultHeaderStyleForType(nextType);
      renderDynamicFields();
    });
    document.getElementById('v4CloseDocComp')?.addEventListener('click', s.closeV4Modal);

    function collectFormData() {
      var type = document.getElementById('v4DocLoai').value;
      var data = {
        templateType: type,
        headerStyle: document.getElementById('v4DocHeaderStyle').value,
        paperMode: paperMode,
        blankLines: Number(document.getElementById('v4BlankLinesSelect')?.value || blankLines || 2),
        tieuDe: document.getElementById('v4DocTieuDe').value.trim(),
        ngayLap: document.getElementById('v4DocNgayLap').value.trim(),
        phamViNganh: document.getElementById('v4DocScope').value,
        nguoiLapPhieu: user.fullName,
      };

      if (type === 'BIEN_BAN_HOP') {
        data.gioBatDau = (document.getElementById('v4BbGioBD') || {}).value || '';
        data.gioKetThuc = (document.getElementById('v4BbGioKT') || {}).value || '';
        data.diaDiem = (document.getElementById('v4BbDiaDiem') || {}).value || '';
        data.attChaTuyenUyName = id.chaTuyenUyName;
        data.attChaTuyenUyPresent = Boolean(document.getElementById('v4ChkChaTU')?.checked);
        data.attChaPhoName = id.chaPhoName;
        data.attChaPhoPresent = Boolean(document.getElementById('v4ChkChaPho')?.checked);
        data.attChuToaName = id.doanTruongName;
        data.attChuToaPresent = Boolean(document.getElementById('v4ChkChuToa')?.checked);
        data.attThuKyName = id.thuKyThuQuyName;
        data.attThuKyPresent = Boolean(document.getElementById('v4ChkThuKy')?.checked);
        data.thanhPhanThamDu = (document.getElementById('v4BbThanhPhan') || {}).value || '';
        data.nguoiVang = (document.getElementById('v4BbVang') || {}).value || '';
        data.includeHuanTu = Boolean(document.getElementById('v4BbIncludeHuanTu')?.checked);
        data.huanTuMuc1 = (document.getElementById('v4BbHuanTu1') || {}).value || '';
        data.huanTuMuc2 = (document.getElementById('v4BbHuanTu2') || {}).value || '';
        data.evalLichNgayThuong = (document.getElementById('v4BbLichThuong') || {}).value || '';
        data.evalLichChuaNhat = (document.getElementById('v4BbLichCN') || {}).value || '';
        data.evalLichViPham = (document.getElementById('v4BbLichViPham') || {}).value || '';
        data.khshDungHanChien = Boolean(document.getElementById('v4KhChien')?.checked);
        data.khshDungHanAu = Boolean(document.getElementById('v4KhAu')?.checked);
        data.khshDungHanThieu = Boolean(document.getElementById('v4KhThieu')?.checked);
        data.khshDungHanNghia = Boolean(document.getElementById('v4KhNghia')?.checked);
        data.khshTreHan = (document.getElementById('v4BbKhshTre') || {}).value || '';
        data.khshNhanXet = (document.getElementById('v4BbKhshNx') || {}).value || '';
        data.quyKyThu = (document.getElementById('v4BbQuyKy') || {}).value || '';
        data.quyThucThu = Number((document.getElementById('v4BbQuyThu') || {}).value || 0);
        data.quyTienMat = Number((document.getElementById('v4BbQuyTM') || {}).value || 0);
        data.quyChuyenKhoan = Number((document.getElementById('v4BbQuyCK') || {}).value || 0);
        data.quyLuyKe = Number((document.getElementById('v4BbQuyLuyKe') || {}).value || 0);
        data.quyChuaDong = (document.getElementById('v4BbQuyNo') || {}).value || '';
        data.keHoachHoaThieng = (document.getElementById('v4BbHoaThieng') || {}).value || '';
        data.keHoachSuKien = (document.getElementById('v4BbSuKien') || {}).value || '';
        data.tenKeHoachPhanCong = (document.getElementById('v4BbTenKHPC') || {}).value || '';
        data.taskRows = draftState.taskRows;
        data.opinionsEnabled = draftState.opinionsEnabled;
        data.opinions = draftState.opinions;
        data.giaiDapQuyetNghi = (document.getElementById('v4BbQuyetNghi') || {}).value || '';
      } else if (type === 'KE_HOACH') {
        data.doiTuongApDung = (document.getElementById('v4KhDoiTuong') || {}).value || '';
        data.chuDeChuongTrinh = (document.getElementById('v4KhChuDe') || {}).value || '';
        data.khSections = draftState.khSections;
        data.showScheduleTable = Boolean(document.getElementById('v4ChkKhSched')?.checked);
        data.showBudgetTable = Boolean(document.getElementById('v4ChkKhBudget')?.checked);
        data.showTaskTable = Boolean(document.getElementById('v4ChkKhTasks')?.checked);
        data.includeSignatureNames = Boolean(document.getElementById('v4ChkKhSigNames')?.checked);
        data.khScheduleRows = draftState.khScheduleRows;
        data.duTruKinhPhi = draftState.budgetRows;
        data.taskRows = draftState.taskRows;
      } else if (type === 'PHIEU_THU' || type === 'PHIEU_CHI') {
        var pmRadio = document.querySelector('input[name="v4PayMethod"]:checked');
        data.paymentMethod = pmRadio ? pmRadio.value : 'TIEN_MAT';
        data.nguoiNopNhan = (document.getElementById('v4FldNguoi') || {}).value || '';
        data.soTien = Number((document.getElementById('v4FldSoTien') || {}).value || 0);
        data.soTienChu = docSoTienTiengViet(data.soTien);
        data.noiDung = (document.getElementById('v4FldNoiDung') || {}).value || '';
        data.chungTuKemTheo = (document.getElementById('v4FldChungTu') || {}).value || '';
        data.includeChaConfirm = Boolean(document.getElementById('v4ChkChaConfirm')?.checked);
      } else if (type === 'BIEN_BAN_KY_LUAT') {
        data.duongSu = (document.getElementById('v4FldDuongSu') || {}).value || '';
        data.lichSuViPham = (document.getElementById('v4FldLichSuKL') || {}).value || '';
        data.noiDungChinh = (document.getElementById('v4FldNoiDung') || {}).value || '';
        data.yKienDuongSu = (document.getElementById('v4FldYKien') || {}).value || '';
        data.hinhThucXuLy = (document.getElementById('v4FldXuLy') || {}).value || '';
        data.daiDienBanKl = (document.getElementById('v4FldDaiDienKL') || {}).value || '';
        data.includeChaConfirm = Boolean(document.getElementById('v4ChkChaConfirm')?.checked);
      } else if (type === 'QUYET_DINH_NHAN_SU') {
        data.nhanSuLoai = (document.getElementById('v4FldNsLoai') || {}).value || '';
        data.hieuLucTu = (document.getElementById('v4FldHieuLuc') || {}).value || '';
        data.doiTuongApDung = (document.getElementById('v4KhDoiTuong') || {}).value || '';
        data.noiDungChinh = (document.getElementById('v4FldNoiDung') || {}).value || '';
        data.staffRows = draftState.staffRows;
      } else {
        data.kinhTrinh = (document.getElementById('v4FldKinhTrinh') || {}).value || '';
        data.doiTuongApDung = (document.getElementById('v4KhDoiTuong') || {}).value || '';
        data.noiDungChinh = (document.getElementById('v4FldNoiDung') || {}).value || '';
        data.ketLuanPhanCong = (document.getElementById('v4FldKetLuan') || {}).value || '';
      }
      return data;
    }

    document.getElementById('v4PreviewDraftDoc')?.addEventListener('click', function () {
      var fData = collectFormData();
      var htmlA4 = generateA4HtmlFromForm(
        fData.templateType,
        fData,
        (existingDoc && existingDoc.soHieuVb) || ''
      );
      openDocPreviewA4Modal({
        tieuDe: fData.tieuDe || (DOC_TYPES_META[fData.templateType] && DOC_TYPES_META[fData.templateType].badge) || 'Văn bản TNTT',
        soHieuVb: (existingDoc && existingDoc.soHieuVb) || 'BẢN XEM TRƯỚC',
        ngayLap: fData.ngayLap,
        noiDungHtml: htmlA4,
      }, true);
    });

    document.getElementById('v4SaveDocBtn')?.addEventListener('click', function () {
      var fData = collectFormData();
      if (!fData.tieuDe) {
        c.showToast('Vui lòng nhập Tiêu đề văn bản!', 'warning');
        return;
      }
      var htmlA4 = generateA4HtmlFromForm(fData.templateType, fData, (existingDoc && existingDoc.soHieuVb) || '');
      c.showLoading('Đang lưu Văn bản Hành chính...');
      window.google.script.run
        .withSuccessHandler(function (res) {
          c.hideLoading();
          c.showToast(res.message, res.success ? 'success' : 'error');
          if (res.success) {
            s.closeV4Modal();
            c.loadAppData();
          }
        })
        .withFailureHandler(function (err) {
          c.hideLoading();
          c.showToast('Lỗi: ' + (err && err.message ? err.message : err), 'error');
        })
        .apiLuuVanBanHanhChinh({
          rowIndex: existingDoc && existingDoc.rowIndex ? existingDoc.rowIndex : undefined,
          soHieuVb: existingDoc && existingDoc.soHieuVb ? existingDoc.soHieuVb : '',
          loaiVb: fData.templateType,
          tieuDe: fData.tieuDe,
          ngayLap: fData.ngayLap,
          phamViNganh: fData.phamViNganh,
          trangThai: document.getElementById('v4DocStatus').value,
          formData: fData,
          noiDungHtml: htmlA4,
        });
    });
  }

  window.BMBS_V4_DOCS = {
    DEFAULT_IDENTITY: DEFAULT_IDENTITY,
    DOC_TYPES_META: DOC_TYPES_META,
    getIdentityConfig: getIdentityConfig,
    renderA4HeaderBlock: renderA4HeaderBlock,
    generateA4HtmlFromForm: generateA4HtmlFromForm,
    renderDocumentsPanel: renderDocumentsPanel,
    openDocComposerModal: openDocComposerModal,
    openDocPreviewA4Modal: openDocPreviewA4Modal,
    fitA4PreviewScale: fitA4PreviewScale,
  };
})();
