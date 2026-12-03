/**
 * ============================================================================
 * BMBS V4 ENTERPRISE MODULES (public/bmbs-v4-features.js)
 * 1. Quản trị Phân quyền Chi tiết (2-Tier RBAC)
 * 2. Hệ thống Soạn thảo & Quản lý Văn bản Hành chính TNTT (7 mẫu + A4 + Word .doc)
 * 3. Mở rộng Hồ sơ Cá nhân Huynh trưởng (Completion % + Liên hệ khẩn cấp + Năng khiếu)
 * 4. Tab Quỹ: Sổ Thu - Chi, Tự động lập Phiếu Thu/Chi & Tính lại / Đối soát Quỹ thực tế
 * ============================================================================
 */
(function () {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  var PERM_META = [
    { code: 'PERM_SCHEDULE', label: 'Lịch trực & Điểm danh', desc: 'Chia lịch, đổi ca, điểm danh ca trực' },
    { code: 'PERM_DISCIPLINE', label: 'Chuyên cần & Kỷ luật', desc: 'Chấm điểm chuyên cần, ghi nhận thành tích' },
    { code: 'PERM_TREASURY', label: 'Quỹ 5k & Sổ Thu Chi', desc: 'Thu quỹ 5k, khai báo thu chi & đối soát' },
    { code: 'PERM_APPROVE_LEAVE', label: 'Duyệt Đơn phép & Đổi ca', desc: 'Phê duyệt đơn vắng và đổi ca trực' },
    { code: 'PERM_KHSH_TRAINING', label: 'KHSH & Huấn luyện', desc: 'Soạn KHSH và ghi nhận Sa mạc' },
    { code: 'PERM_DOCUMENTS', label: 'Văn bản Hành chính', desc: 'Soạn thảo, xem và in ấn văn bản A4' },
    { code: 'PERM_PROFILES', label: 'Quản lý Nhân sự', desc: 'Chỉnh sửa hồ sơ Trưởng trong phạm vi' },
  ];

  var ROLE_OPTIONS = [
    { value: 'ADMIN', label: 'System Admin' },
    { value: 'BAN_DIEU_HANH', label: 'Ban Điều Hành' },
    { value: 'THU_KY', label: 'Thư ký Đoàn' },
    { value: 'THU_QUY', label: 'Thủ quỹ Đoàn/Ngành' },
    { value: 'TRUONG_NGANH', label: 'Trưởng / Phó Ngành' },
    { value: 'KY_LUAT', label: 'Ban Chuyên cần' },
    { value: 'TUYEN_UY', label: 'Cha Tuyên Úy' },
    { value: 'TRO_UY', label: 'Quý Thầy / Sơ Trợ Úy' },
    { value: 'HT_DONG_HANH', label: 'HT Đồng hành' },
    { value: 'MEMBER', label: 'Huynh trưởng / Dự trưởng' },
  ];

  var DOC_TYPES_META = {
    BIEN_BAN_HOP: { label: 'Biên bản họp', badge: 'Biên bản họp' },
    PHIEU_THU: { label: 'Phiếu Thu', badge: 'Phiếu Thu' },
    PHIEU_CHI: { label: 'Phiếu Chi', badge: 'Phiếu Chi' },
    BIEN_BAN_KY_LUAT: { label: 'Biên bản Kỷ luật / Nhắc nhở', badge: 'BB Kỷ luật' },
    KE_HOACH: { label: 'Kế hoạch Hoạt động / Sự kiện', badge: 'Kế hoạch' },
    QUYET_DINH_NHAN_SU: { label: 'Quyết định / TB Nhân sự', badge: 'Quyết định NS' },
    BAO_CAO_TO_TRINH: { label: 'Tờ trình / Báo cáo Tổng kết', badge: 'Báo cáo / Tờ trình' },
  };

  var TALENT_PRESETS = [
    'Đàn',
    'Hát',
    'Hoạt náo',
    'Truyền thông',
    'Thiết kế',
    'Ẩm thực / Hậu cần',
    'Y tế',
    'Nghi thức TNTT',
    'MC / Dẫn chương trình',
  ];

  var state = {
    initialized: false,
    quySubTab: 'DUES',
    ledgerScopeFilter: 'TOAN_DOAN',
    ledgerTypeFilter: 'ALL',
    ledgerMonthFilter: 'ALL',
    ledgerKeyword: '',
    permDataLoaded: false,
    permAccounts: [],
    permUnlinked: [],
    permKeyword: '',
    permRoleFilter: 'ALL',
    permBranchFilter: 'ALL',
    permStatusFilter: 'ALL',
    docsList: [],
    docTypeFilter: 'ALL',
    docStatusFilter: 'ALL',
    docKeyword: '',
    editingPermRow: null,
    editingDocRow: null,
    composerBudgetRows: [{ item: 'Nước uống & hậu cần', qty: 1, unitPrice: 100000 }],
    composerSelectedAttendees: new Set(),
    previewDocObj: null,
    reconcileOpen: false,
  };

  function core() {
    return window.__bmbsCore || null;
  }

  function esc(str) {
    var c = core();
    if (c && c.escapeHtml) return c.escapeHtml(str);
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function fmtVND(val) {
    var num = Number(val || 0);
    return (Number.isFinite(num) ? Math.round(num) : 0).toLocaleString('vi-VN') + 'đ';
  }

  function todayStrVN() {
    try {
      return new Date().toLocaleDateString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });
    } catch (e) {
      var d = new Date();
      return d.getDate() + '/' + (d.getMonth() + 1) + '/' + d.getFullYear();
    }
  }

  function docSoTienTiengViet(amount) {
    var n = Math.round(Number(amount));
    if (!Number.isFinite(n) || n === 0) return n === 0 ? 'Không đồng' : '';
    var digits = ['không', 'một', 'hai', 'ba', 'bốn', 'năm', 'sáu', 'bảy', 'tám', 'chín'];
    var scales = ['', 'nghìn', 'triệu', 'tỷ', 'nghìn tỷ', 'triệu tỷ'];
    var isNeg = n < 0;
    var absVal = Math.abs(n);
    var groups = [];
    while (absVal > 0) {
      groups.push(absVal % 1000);
      absVal = Math.floor(absVal / 1000);
    }

    function readThree(num, zeroHundreds) {
      var tram = Math.floor(num / 100);
      var chuc = Math.floor((num % 100) / 10);
      var dv = num % 10;
      var parts = [];
      if (tram > 0 || zeroHundreds) parts.push(digits[tram] + ' trăm');
      if (chuc > 1) {
        parts.push(digits[chuc] + ' mươi');
        if (dv === 1) parts.push('mốt');
        else if (dv === 4) parts.push('tư');
        else if (dv === 5) parts.push('lăm');
        else if (dv > 0) parts.push(digits[dv]);
      } else if (chuc === 1) {
        parts.push('mười');
        if (dv === 5) parts.push('lăm');
        else if (dv > 0) parts.push(digits[dv]);
      } else if (dv > 0) {
        if (tram > 0 || zeroHundreds) parts.push('linh');
        parts.push(digits[dv]);
      }
      return parts.join(' ').trim();
    }

    var out = [];
    for (var i = groups.length - 1; i >= 0; i--) {
      if (groups[i] === 0) continue;
      var words = readThree(groups[i], i !== groups.length - 1);
      if (words) out.push(scales[i] ? words + ' ' + scales[i] : words);
    }
    var res = out.join(' ').replace(/\s+/g, ' ').trim();
    if (isNeg) res = 'Âm ' + res;
    return res.charAt(0).toUpperCase() + res.slice(1) + ' đồng chẵn';
  }

  function animateModalElement(modalEl) {
    var g = window.gsap;
    if (!g || !modalEl) return;
    var panel = modalEl.querySelector(':scope > div');
    if (!panel) return;
    g.fromTo(modalEl, { opacity: 0 }, { opacity: 1, duration: 0.18, ease: 'power2.out', clearProps: 'opacity' });
    g.fromTo(
      panel,
      { scale: 0.94, y: 14, opacity: 0 },
      { scale: 1, y: 0, opacity: 1, duration: 0.26, ease: 'back.out(1.6)', clearProps: 'transform,opacity' }
    );
  }

  var activeModalResizeCleanup = null;

  function closeV4Modal() {
    if (typeof activeModalResizeCleanup === 'function') {
      try {
        activeModalResizeCleanup();
      } catch (e) {}
      activeModalResizeCleanup = null;
    }
    var root = document.getElementById('v4ModalsRoot');
    if (root) root.innerHTML = '';
  }

  function showV4Modal(innerHtml) {
    if (typeof activeModalResizeCleanup === 'function') {
      try {
        activeModalResizeCleanup();
      } catch (e) {}
      activeModalResizeCleanup = null;
    }
    var root = document.getElementById('v4ModalsRoot');
    if (!root) return null;
    root.innerHTML =
      '<div id="v4ActiveModal" class="fixed inset-0 bg-slate-900/35 z-[65] flex items-center justify-center p-3 sm:p-4 backdrop-blur-md">' +
      innerHtml +
      '</div>';
    var modal = document.getElementById('v4ActiveModal');
    if (modal) {
      modal.addEventListener('click', function (ev) {
        if (ev.target === modal) closeV4Modal();
      });
      animateModalElement(modal);
    }
    return modal;
  }

  window.__bmbsV4Shared = {
    core: core,
    esc: esc,
    fmtVND: fmtVND,
    todayStrVN: todayStrVN,
    docSoTienTiengViet: docSoTienTiengViet,
    showV4Modal: showV4Modal,
    closeV4Modal: closeV4Modal,
    setModalCleanup: function (fn) {
      activeModalResizeCleanup = fn;
    },
  };

  function renderQuickDocsCardInCommunion() {
    var c = core();
    if (!c) return;
    var user = c.getCurrentUser();
    var hub = document.getElementById('communionHubWidget');
    if (!hub || !user) return;
    var canDocs = Boolean(
      user.canManageDocuments || user.isAdmin || user.isBdh || user.isSecretary || user.isTreasurer || user.role === 'TRUONG_NGANH'
    );
    var existing = document.getElementById('v4QuickDocsShortcut');
    if (!canDocs) {
      if (existing && existing.parentNode) existing.parentNode.removeChild(existing);
      return;
    }
    if (existing) return;
    var card = document.createElement('div');
    card.id = 'v4QuickDocsShortcut';
    card.className = 'v4-card p-3 flex items-center justify-between gap-2';
    card.innerHTML =
      '<div class="min-w-0">' +
      '  <p class="text-xs font-extrabold text-slate-900 flex items-center gap-1.5">' +
      '    <i class="fa-solid fa-file-signature text-[#B4121B]"></i> Văn bản Hành chính TNTT' +
      '  </p>' +
      '  <p class="text-[10.5px] text-slate-500 truncate">Biên bản họp, Phiếu Thu/Chi A4, Kế hoạch & Báo cáo tự động</p>' +
      '</div>' +
      '<button type="button" id="v4BtnQuickOpenDocs" class="px-3 py-1.5 rounded-full bg-blue-600 text-white text-[11px] font-bold shrink-0">' +
      '  Mở kho VB' +
      '</button>';
    hub.appendChild(card);
    var btn = document.getElementById('v4BtnQuickOpenDocs');
    if (btn) {
      btn.addEventListener('click', function () {
        c.switchTab('ThongKe');
        c.switchMgmtSubTab('DOCUMENTS');
      });
    }
  }

  // ==========================================================================
  // TÍNH NĂNG 1: ADMIN CẤP QUYỀN CHI TIẾT (2-TIER RBAC)
  // ==========================================================================
  function loadPermissionsFromServer(silent) {
    var c = core();
    if (!c) return;
    var user = c.getCurrentUser();
    if (!user || (!user.isAdmin && !user.canManagePermissions)) return;
    if (!silent) c.showLoading('Đang tải danh sách Phân quyền...');
    window.google.script.run
      .withSuccessHandler(function (res) {
        if (!silent) c.hideLoading();
        if (res && res.success) {
          state.permDataLoaded = true;
          state.permAccounts = res.accounts || [];
          state.permUnlinked = res.unlinkedMembers || [];
          renderPermissionsPanel();
        } else if (!silent && res && res.message) {
          c.showToast(res.message, 'error');
        }
      })
      .withFailureHandler(function (err) {
        if (!silent) c.hideLoading();
        c.showToast('Lỗi tải phân quyền: ' + (err && err.message ? err.message : err), 'error');
      })
      .apiLayDanhSachPhanQuyen();
  }

  function renderPermissionsPanel() {
    var host = document.getElementById('mgmtPanelPermissions');
    var c = core();
    if (!host || !c) return;
    var user = c.getCurrentUser();
    if (!user || (!user.isAdmin && !user.canManagePermissions)) {
      host.innerHTML = '';
      return;
    }

    var appData = c.getAppData();
    if (!state.permDataLoaded && Array.isArray(appData.taiKhoan) && appData.taiKhoan.length > 0) {
      state.permAccounts = appData.taiKhoan;
    }

    var kw = String(state.permKeyword || '').trim().toLowerCase();
    var filtered = (state.permAccounts || []).filter(function (acc) {
      if (state.permRoleFilter !== 'ALL' && String(acc.role || '').toUpperCase() !== state.permRoleFilter) return false;
      if (state.permBranchFilter !== 'ALL' && String(acc.nganh || '') !== state.permBranchFilter) return false;
      if (state.permStatusFilter !== 'ALL') {
        var st = acc.trangThaiTk || (acc.active ? 'ACTIVE' : 'LOCKED');
        if (st !== state.permStatusFilter) return false;
      }
      if (kw) {
        var hay = (acc.fullName + ' ' + acc.username + ' ' + acc.note).toLowerCase();
        if (hay.indexOf(kw) === -1) return false;
      }
      return true;
    });

    var roleOptsHtml = ['<option value="ALL">Mọi vai trò</option>']
      .concat(
        ROLE_OPTIONS.map(function (r) {
          return '<option value="' + r.value + '"' + (state.permRoleFilter === r.value ? ' selected' : '') + '>' + esc(r.label) + '</option>';
        })
      )
      .join('');

    var cardsHtml = filtered
      .map(function (acc) {
        var isLocked = acc.trangThaiTk === 'LOCKED' || !acc.active;
        var perms = Array.isArray(acc.quyenBoSung) ? acc.quyenBoSung : [];
        var badges = perms
          .map(function (p) {
            var meta = PERM_META.find(function (m) { return m.code === p; });
            return '<span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200/70">' + esc(meta ? meta.label : p) + '</span>';
          })
          .join('');
        return (
          '<div class="v4-card p-3.5 space-y-2.5">' +
          '  <div class="flex items-start justify-between gap-2">' +
          '    <div class="min-w-0">' +
          '      <div class="flex items-center gap-1.5 flex-wrap">' +
          '        <span class="text-xs font-extrabold text-slate-900">' + esc(acc.fullName || acc.username) + '</span>' +
          '        <span class="text-[10px] font-bold px-2 py-0.5 rounded-full ' + (isLocked ? 'bg-rose-50 text-rose-700' : 'bg-emerald-50 text-emerald-700') + '">' + (isLocked ? 'ĐÃ KHÓA' : 'ACTIVE') + '</span>' +
          '      </div>' +
          '      <p class="text-[11px] text-slate-500 mt-0.5">@' + esc(acc.username) + ' • Role: <b>' + esc(acc.role) + '</b> • Phạm vi: <b>' + esc(acc.phamViNganh || acc.nganh) + '</b></p>' +
          '    </div>' +
          '    <div class="flex items-center gap-1 shrink-0">' +
          '      <button type="button" class="v4-btn-edit-perm px-2.5 py-1.5 rounded-full bg-blue-600 text-white text-[11px] font-bold" data-row="' + acc.rowIndex + '">Cấp quyền</button>' +
          '      <button type="button" class="v4-btn-reset-pin px-2.5 py-1.5 rounded-full bg-white text-slate-700 border border-slate-200 text-[11px] font-semibold" data-row="' + acc.rowIndex + '" title="Đặt lại PIN">PIN</button>' +
          '    </div>' +
          '  </div>' +
          (badges ? '<div class="flex flex-wrap gap-1 pt-1">' + badges + '</div>' : '<p class="text-[10.5px] text-slate-400">Dùng quyền mặc định theo Vai trò chính</p>') +
          (acc.capNhatBoi ? '<p class="text-[10px] text-slate-400">Cập nhật: ' + esc(acc.capNhatBoi) + ' (' + esc(acc.capNhatLuc) + ')</p>' : '') +
          '</div>'
        );
      })
      .join('');

    host.innerHTML =
      '<div class="v4-card p-4 space-y-3">' +
      '  <div class="flex items-center justify-between gap-2 flex-wrap">' +
      '    <div>' +
      '      <h3 class="text-xs font-extrabold uppercase tracking-wider text-slate-900 flex items-center gap-1.5">' +
      '        <i class="fa-solid fa-user-lock text-[#B4121B]"></i> Phân quyền & Tài khoản' +
      '      </h3>' +
      '      <p class="text-[11px] text-slate-500 mt-0.5">Cấp vai trò chính + 7 quyền chức năng lẻ, có hiệu lực ngay lập tức</p>' +
      '    </div>' +
      '    <div class="flex items-center gap-1.5">' +
      '      <button type="button" id="v4BtnReloadPerms" class="px-2.5 py-1.5 rounded-full bg-white border border-slate-200 text-[11px] font-semibold text-slate-700"><i class="fa-solid fa-rotate mr-1"></i>Tải lại</button>' +
      '      <button type="button" id="v4BtnCreateLinkedAcc" class="px-3 py-1.5 rounded-full bg-blue-600 text-white text-[11px] font-bold">+ Tạo TK liên kết</button>' +
      '    </div>' +
      '  </div>' +
      '  <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">' +
      '    <input id="v4PermSearchInput" type="text" value="' + esc(state.permKeyword) + '" placeholder="Tìm tên Thánh, Họ tên, username..." class="w-full px-3 py-2 rounded-2xl border border-slate-200 bg-white text-xs">' +
      '    <div class="v4-perm-filters-grid grid grid-cols-3 gap-1.5">' +
      '      <select id="v4PermRoleFilter" class="px-2 py-2 rounded-2xl border border-slate-200 bg-white text-xs font-semibold">' + roleOptsHtml + '</select>' +
      '      <select id="v4PermBranchFilter" class="px-2 py-2 rounded-2xl border border-slate-200 bg-white text-xs font-semibold">' +
      '        <option value="ALL"' + (state.permBranchFilter === 'ALL' ? ' selected' : '') + '>Mọi ngành</option>' +
      '        <option value="Tất cả"' + (state.permBranchFilter === 'Tất cả' ? ' selected' : '') + '>Toàn Đoàn</option>' +
      '        <option value="Chiên"' + (state.permBranchFilter === 'Chiên' ? ' selected' : '') + '>Chiên</option>' +
      '        <option value="Ấu"' + (state.permBranchFilter === 'Ấu' ? ' selected' : '') + '>Ấu</option>' +
      '        <option value="Thiếu"' + (state.permBranchFilter === 'Thiếu' ? ' selected' : '') + '>Thiếu</option>' +
      '        <option value="Nghĩa"' + (state.permBranchFilter === 'Nghĩa' ? ' selected' : '') + '>Nghĩa</option>' +
      '        <option value="Hiệp"' + (state.permBranchFilter === 'Hiệp' ? ' selected' : '') + '>Hiệp</option>' +
      '      </select>' +
      '      <select id="v4PermStatusFilter" class="px-2 py-2 rounded-2xl border border-slate-200 bg-white text-xs font-semibold">' +
      '        <option value="ALL"' + (state.permStatusFilter === 'ALL' ? ' selected' : '') + '>Mọi TT</option>' +
      '        <option value="ACTIVE"' + (state.permStatusFilter === 'ACTIVE' ? ' selected' : '') + '>Active</option>' +
      '        <option value="LOCKED"' + (state.permStatusFilter === 'LOCKED' ? ' selected' : '') + '>Locked</option>' +
      '      </select>' +
      '    </div>' +
      '  </div>' +
      '</div>' +
      '<div class="space-y-2.5">' + (cardsHtml || '<div class="v4-card p-6 text-center text-xs text-slate-400">Không có tài khoản nào khớp bộ lọc.</div>') + '</div>';

    document.getElementById('v4BtnReloadPerms')?.addEventListener('click', function () {
      loadPermissionsFromServer(false);
    });
    document.getElementById('v4BtnCreateLinkedAcc')?.addEventListener('click', openCreateLinkedAccountModal);
    document.getElementById('v4PermSearchInput')?.addEventListener('input', function (e) {
      state.permKeyword = e.target.value;
      renderPermissionsPanel();
    });
    document.getElementById('v4PermRoleFilter')?.addEventListener('change', function (e) {
      state.permRoleFilter = e.target.value;
      renderPermissionsPanel();
    });
    document.getElementById('v4PermBranchFilter')?.addEventListener('change', function (e) {
      state.permBranchFilter = e.target.value;
      renderPermissionsPanel();
    });
    document.getElementById('v4PermStatusFilter')?.addEventListener('change', function (e) {
      state.permStatusFilter = e.target.value;
      renderPermissionsPanel();
    });

    host.querySelectorAll('.v4-btn-edit-perm').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var rIdx = Number(btn.getAttribute('data-row'));
        var acc = (state.permAccounts || []).find(function (a) { return Number(a.rowIndex) === rIdx; });
        if (acc) openEditPermModal(acc);
      });
    });
    host.querySelectorAll('.v4-btn-reset-pin').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var rIdx = Number(btn.getAttribute('data-row'));
        var acc = (state.permAccounts || []).find(function (a) { return Number(a.rowIndex) === rIdx; });
        if (acc) openResetPinModal(acc);
      });
    });
  }

  function openEditPermModal(acc) {
    var c = core();
    if (!c) return;
    var selectedPerms = new Set(Array.isArray(acc.quyenBoSung) ? acc.quyenBoSung : []);
    var isLocked = acc.trangThaiTk === 'LOCKED' || !acc.active;
    var scopeVal = acc.phamViNganh || acc.nganh || 'Tất cả';

    var roleOptions = ROLE_OPTIONS.map(function (r) {
      return '<option value="' + r.value + '"' + (String(acc.role || '').toUpperCase() === r.value ? ' selected' : '') + '>' + esc(r.label) + '</option>';
    }).join('');

    var switchesHtml = PERM_META.map(function (pm) {
      var on = selectedPerms.has(pm.code);
      return (
        '<div class="flex items-center justify-between gap-3 p-2.5 v4-subcard">' +
        '  <div class="min-w-0">' +
        '    <p class="text-xs font-bold text-slate-800">' + esc(pm.label) + '</p>' +
        '    <p class="text-[10.5px] text-slate-500">' + esc(pm.desc) + '</p>' +
        '  </div>' +
        '  <button type="button" class="v4-switch ' + (on ? 'is-on' : '') + '" data-perm="' + pm.code + '" role="switch" aria-checked="' + (on ? 'true' : 'false') + '">' +
        '    <span class="v4-switch-thumb"></span>' +
        '  </button>' +
        '</div>'
      );
    }).join('');

    var html =
      '<div class="v4-modal-panel v4-modal-flex bg-white w-full max-w-md rounded-[24px] p-4 sm:p-5 flex flex-col gap-3 shadow-2xl border border-slate-100">' +
      '  <div class="flex items-center justify-between border-b border-slate-100 pb-2.5 shrink-0">' +
      '    <div class="min-w-0 pr-2">' +
      '      <h4 class="text-sm font-extrabold text-slate-900 truncate">Cấp quyền: ' + esc(acc.fullName) + '</h4>' +
      '      <p class="text-[11px] text-slate-500 truncate">@' + esc(acc.username) + ' • ' + esc(acc.personId || '') + '</p>' +
      '    </div>' +
      '    <button type="button" id="v4ClosePermModal" class="w-8 h-8 rounded-full bg-slate-100 text-slate-600 text-xs flex items-center justify-center shrink-0"><i class="fa-solid fa-xmark"></i></button>' +
      '  </div>' +
      '  <div class="v4-modal-scroll space-y-3">' +
      '  <div class="grid grid-cols-2 gap-2">' +
      '    <div class="min-w-0">' +
      '      <label class="text-[11px] font-bold text-slate-700">Vai trò chính (Role)</label>' +
      '      <select id="v4EditPermRole" class="w-full mt-1 px-3 py-2 rounded-2xl border border-slate-200 text-xs font-semibold">' + roleOptions + '</select>' +
      '    </div>' +
      '    <div class="min-w-0">' +
      '      <label class="text-[11px] font-bold text-slate-700">Phạm vi quản lý</label>' +
      '      <select id="v4EditPermScope" class="w-full mt-1 px-3 py-2 rounded-2xl border border-slate-200 text-xs font-semibold">' +
      '        <option value="ALL"' + (scopeVal === 'ALL' || scopeVal === 'Tất cả' || scopeVal === 'TOAN_DOAN' ? ' selected' : '') + '>Toàn Đoàn</option>' +
      '        <option value="Chiên"' + (scopeVal === 'Chiên' ? ' selected' : '') + '>Ngành Chiên</option>' +
      '        <option value="Ấu"' + (scopeVal === 'Ấu' ? ' selected' : '') + '>Ngành Ấu</option>' +
      '        <option value="Thiếu"' + (scopeVal === 'Thiếu' ? ' selected' : '') + '>Ngành Thiếu</option>' +
      '        <option value="Nghĩa"' + (scopeVal === 'Nghĩa' ? ' selected' : '') + '>Ngành Nghĩa</option>' +
      '        <option value="Hiệp"' + (scopeVal === 'Hiệp' ? ' selected' : '') + '>Ngành Hiệp</option>' +
      '      </select>' +
      '    </div>' +
      '  </div>' +
      '  <div class="flex items-center justify-between gap-2 p-2.5 v4-subcard">' +
      '    <div class="min-w-0">' +
      '      <p class="text-xs font-bold text-slate-800">Trạng thái tài khoản</p>' +
      '      <p class="text-[10.5px] text-slate-500">Khóa tài khoản sẽ chặn mọi API & đăng nhập</p>' +
      '    </div>' +
      '    <select id="v4EditPermStatus" class="px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-bold shrink-0">' +
      '      <option value="ACTIVE"' + (!isLocked ? ' selected' : '') + '>Hoạt động (ACTIVE)</option>' +
      '      <option value="LOCKED"' + (isLocked ? ' selected' : '') + '>Tạm khóa (LOCKED)</option>' +
      '    </select>' +
      '  </div>' +
      '  <div class="space-y-1.5">' +
      '    <p class="text-[11px] font-extrabold uppercase tracking-wider text-slate-600">7 Quyền chức năng cấp lẻ</p>' +
      switchesHtml +
      '  </div>' +
      '  </div>' +
      '  <div class="flex gap-2 pt-1 shrink-0 border-t border-slate-100">' +
      '    <button type="button" id="v4CancelPermModal" class="flex-1 py-2.5 rounded-2xl bg-white border border-slate-200 text-slate-700 text-xs font-semibold">Hủy</button>' +
      '    <button type="button" id="v4SavePermModal" class="flex-1 py-2.5 rounded-2xl bg-blue-600 text-white text-xs font-bold">Lưu Phân quyền</button>' +
      '  </div>' +
      '</div>';

    var modal = showV4Modal(html);
    if (!modal) return;
    document.getElementById('v4ClosePermModal')?.addEventListener('click', closeV4Modal);
    document.getElementById('v4CancelPermModal')?.addEventListener('click', closeV4Modal);
    modal.querySelectorAll('.v4-switch[data-perm]').forEach(function (sw) {
      sw.addEventListener('click', function () {
        var code = sw.getAttribute('data-perm');
        if (selectedPerms.has(code)) {
          selectedPerms.delete(code);
          sw.classList.remove('is-on');
          sw.setAttribute('aria-checked', 'false');
        } else {
          selectedPerms.add(code);
          sw.classList.add('is-on');
          sw.setAttribute('aria-checked', 'true');
        }
      });
    });

    document.getElementById('v4SavePermModal')?.addEventListener('click', function () {
      var role = document.getElementById('v4EditPermRole').value;
      var phamViNganh = document.getElementById('v4EditPermScope').value;
      var trangThaiTk = document.getElementById('v4EditPermStatus').value;
      c.showLoading('Đang lưu phân quyền...');
      window.google.script.run
        .withSuccessHandler(function (res) {
          c.hideLoading();
          c.showToast(res.message, res.success ? 'success' : 'error');
          if (res.success) {
            closeV4Modal();
            loadPermissionsFromServer(true);
            c.loadAppData();
          }
        })
        .withFailureHandler(function (err) {
          c.hideLoading();
          c.showToast('Lỗi: ' + (err && err.message ? err.message : err), 'error');
        })
        .apiCapNhatPhanQuyenTaiKhoan({
          rowIndex: acc.rowIndex,
          username: acc.username,
          role: role,
          phamViNganh: phamViNganh,
          trangThaiTk: trangThaiTk,
          quyenBoSung: Array.from(selectedPerms),
        });
    });
  }

  function openResetPinModal(acc) {
    var c = core();
    if (!c) return;
    var html =
      '<div class="v4-modal-panel bg-white w-full max-w-xs rounded-[24px] p-5 space-y-3 shadow-2xl border border-slate-100">' +
      '  <h4 class="text-sm font-extrabold text-slate-900">Đặt lại mã PIN nhanh</h4>' +
      '  <p class="text-xs text-slate-600">Tài khoản: <b>' + esc(acc.fullName) + '</b> (@' + esc(acc.username) + ')</p>' +
      '  <input id="v4NewPinInput" type="password" placeholder="Nhập PIN mới (tối thiểu 4 ký tự)..." class="w-full px-3.5 py-2.5 rounded-2xl border border-slate-200 text-xs">' +
      '  <div class="flex gap-2 pt-1">' +
      '    <button type="button" id="v4CancelResetPin" class="flex-1 py-2.5 rounded-2xl bg-white border border-slate-200 text-xs font-semibold">Hủy</button>' +
      '    <button type="button" id="v4ConfirmResetPin" class="flex-1 py-2.5 rounded-2xl bg-blue-600 text-white text-xs font-bold">Đặt lại PIN</button>' +
      '  </div>' +
      '</div>';
    showV4Modal(html);
    document.getElementById('v4CancelResetPin')?.addEventListener('click', closeV4Modal);
    document.getElementById('v4ConfirmResetPin')?.addEventListener('click', function () {
      var newPin = document.getElementById('v4NewPinInput').value.trim();
      if (newPin.length < 4) {
        c.showToast('PIN mới phải có ít nhất 4 ký tự!', 'warning');
        return;
      }
      c.showLoading('Đang đặt lại PIN...');
      window.google.script.run
        .withSuccessHandler(function (res) {
          c.hideLoading();
          c.showToast(res.message, res.success ? 'success' : 'error');
          if (res.success) closeV4Modal();
        })
        .withFailureHandler(function (err) {
          c.hideLoading();
          c.showToast('Lỗi: ' + (err && err.message ? err.message : err), 'error');
        })
        .apiDatLaiPinTaiKhoan({ rowIndex: acc.rowIndex, username: acc.username, newPin: newPin });
    });
  }

  function openCreateLinkedAccountModal() {
    var c = core();
    if (!c) return;
    var unlinked = state.permUnlinked || [];
    var opts = unlinked
      .map(function (m) {
        return '<option value="' + m.dsRowIndex + '">' + esc(m.name) + ' (' + esc(m.nganh) + ')</option>';
      })
      .join('');
    var roleOpts = ROLE_OPTIONS.map(function (r) {
      return '<option value="' + r.value + '"' + (r.value === 'MEMBER' ? ' selected' : '') + '>' + esc(r.label) + '</option>';
    }).join('');

    var html =
      '<div class="v4-modal-panel bg-white w-full max-w-sm rounded-[24px] p-5 space-y-3 shadow-2xl border border-slate-100">' +
      '  <div class="flex items-center justify-between border-b border-slate-100 pb-2">' +
      '    <h4 class="text-sm font-extrabold text-slate-900">Tạo tài khoản từ Nhân sự chưa có TK</h4>' +
      '    <button type="button" id="v4CloseLinkedModal" class="text-slate-400 text-xs p-1"><i class="fa-solid fa-xmark"></i></button>' +
      '  </div>' +
      (unlinked.length === 0
        ? '<p class="text-xs text-slate-500 py-4 text-center">Tất cả thành viên trong DANH_SACH đều đã có tài khoản liên kết trong TAI_KHOAN.</p>'
        : '  <div><label class="text-[11px] font-bold text-slate-700">Chọn thành viên trong DANH_SACH</label><select id="v4LinkDsSelect" class="w-full mt-1 px-3 py-2 rounded-2xl border border-slate-200 text-xs font-semibold">' + opts + '</select></div>' +
          '  <div class="grid grid-cols-2 gap-2">' +
          '    <div><label class="text-[11px] font-bold text-slate-700">Username mới</label><input id="v4LinkUsername" type="text" placeholder="vd: ht.vana" class="w-full mt-1 px-3 py-2 rounded-2xl border border-slate-200 text-xs"></div>' +
          '    <div><label class="text-[11px] font-bold text-slate-700">PIN mặc định</label><input id="v4LinkPin" type="text" value="0000" class="w-full mt-1 px-3 py-2 rounded-2xl border border-slate-200 text-xs"></div>' +
          '  </div>' +
          '  <div><label class="text-[11px] font-bold text-slate-700">Vai trò chính</label><select id="v4LinkRole" class="w-full mt-1 px-3 py-2 rounded-2xl border border-slate-200 text-xs font-semibold">' + roleOpts + '</select></div>' +
          '  <div class="flex gap-2 pt-1"><button type="button" id="v4CancelLinkedModal" class="flex-1 py-2.5 rounded-2xl bg-white border border-slate-200 text-xs font-semibold">Đóng</button><button type="button" id="v4SaveLinkedModal" class="flex-1 py-2.5 rounded-2xl bg-blue-600 text-white text-xs font-bold">Tạo Tài khoản</button></div>') +
      '</div>';

    showV4Modal(html);
    document.getElementById('v4CloseLinkedModal')?.addEventListener('click', closeV4Modal);
    document.getElementById('v4CancelLinkedModal')?.addEventListener('click', closeV4Modal);
    document.getElementById('v4SaveLinkedModal')?.addEventListener('click', function () {
      var dsRowIndex = Number(document.getElementById('v4LinkDsSelect').value);
      var username = document.getElementById('v4LinkUsername').value.trim().toLowerCase();
      var pin = document.getElementById('v4LinkPin').value.trim();
      var role = document.getElementById('v4LinkRole').value;
      c.showLoading('Đang tạo tài khoản liên kết...');
      window.google.script.run
        .withSuccessHandler(function (res) {
          c.hideLoading();
          c.showToast(res.message, res.success ? 'success' : 'error');
          if (res.success) {
            closeV4Modal();
            loadPermissionsFromServer(true);
            c.loadAppData();
          }
        })
        .withFailureHandler(function (err) {
          c.hideLoading();
          c.showToast('Lỗi: ' + (err && err.message ? err.message : err), 'error');
        })
        .apiTaoTaiKhoanLienKet({ dsRowIndex: dsRowIndex, username: username, pin: pin, role: role });
    });
  }

  // ==========================================================================
  // TÍNH NĂNG 2: DELEGATE SANG MODULE CHUẨN BẾN SIÊU (bmbs-v4-docs.js)
  // ==========================================================================
  function generateA4HtmlFromForm(loaiVb, formData, soHieu) {
    if (window.BMBS_V4_DOCS && typeof window.BMBS_V4_DOCS.generateA4HtmlFromForm === 'function') {
      return window.BMBS_V4_DOCS.generateA4HtmlFromForm(loaiVb, formData, soHieu);
    }
    return '<div class="v4-a4-paper"><p>' + esc((formData && formData.noiDungChinh) || '') + '</p></div>';
  }

  function renderDocumentsPanel() {
    if (window.BMBS_V4_DOCS && typeof window.BMBS_V4_DOCS.renderDocumentsPanel === 'function') {
      window.BMBS_V4_DOCS.renderDocumentsPanel(state);
    }
  }

  function openDocComposerModal(existingDoc) {
    if (window.BMBS_V4_DOCS && typeof window.BMBS_V4_DOCS.openDocComposerModal === 'function') {
      window.BMBS_V4_DOCS.openDocComposerModal(existingDoc, state);
    }
  }

  function openDocPreviewA4Modal(docObj) {
    if (window.BMBS_V4_DOCS && typeof window.BMBS_V4_DOCS.openDocPreviewA4Modal === 'function') {
      window.BMBS_V4_DOCS.openDocPreviewA4Modal(docObj);
    }
  }

  // ==========================================================================
  // TÍNH NĂNG 3: MỞ RỘNG CHỈNH SỬA THÔNG TIN TRANG CÁ NHÂN
  // ==========================================================================
  function renderProfileExtensions(member, user) {
    var compHost = document.getElementById('v4ProfileCompletionHost');
    var readHost = document.getElementById('v4ProfileExtendedReadHost');
    var formHost = document.getElementById('v4ProfileExtendedFormHost');
    if (!member) return;

    var fieldsCheck = [
      member.baptismalName,
      member.feastDay,
      member.birthDate,
      member.phone,
      member.email,
      member.gender,
      member.address,
      member.emergencyPhone,
      member.trainingLevel || member.capBac,
      member.talents,
    ];
    var filled = fieldsCheck.filter(function (v) { return Boolean(String(v || '').trim()); }).length;
    var pct = Math.round((filled / fieldsCheck.length) * 100);

    if (compHost) {
      compHost.innerHTML =
        '<div class="v4-subcard p-2.5 space-y-1.5">' +
        '  <div class="flex items-center justify-between text-[11px]">' +
        '    <span class="font-bold text-slate-700">Mức độ hoàn thiện hồ sơ Huynh trưởng</span>' +
        '    <span class="font-extrabold text-[#B4121B]">' + pct + '%</span>' +
        '  </div>' +
        '  <div class="w-full h-2 rounded-full bg-slate-200 overflow-hidden">' +
        '    <div class="h-full rounded-full bg-[#B4121B] transition-all duration-500" style="width:' + pct + '%"></div>' +
        '  </div>' +
        '</div>';
    }

    if (readHost) {
      var talentTags = String(member.talents || '')
        .split(/[,;|]+/)
        .map(function (s) { return s.trim(); })
        .filter(Boolean)
        .map(function (t) {
          return '<span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">' + esc(t) + '</span>';
        })
        .join('');

      readHost.innerHTML =
        '<div class="grid grid-cols-1 sm:grid-cols-2 gap-2">' +
        '  <div class="v4-subcard p-3 space-y-1">' +
        '    <p class="text-[10px] font-extrabold uppercase text-slate-500">Liên hệ & Khẩn cấp</p>' +
        '    <p class="text-xs text-slate-800"><b>Giới tính:</b> ' + esc(member.gender || 'Chưa cập nhật') + '</p>' +
        '    <p class="text-xs text-slate-800"><b>Địa chỉ:</b> ' + esc(member.address || 'Chưa cập nhật') + '</p>' +
        '    <p class="text-xs text-slate-800"><b>LH Khẩn cấp:</b> ' + esc(member.emergencyContactName || '—') + (member.emergencyPhone ? ' (' + esc(member.emergencyPhone) + ')' : '') + '</p>' +
        '  </div>' +
        '  <div class="v4-subcard p-3 space-y-1.5">' +
        '    <p class="text-[10px] font-extrabold uppercase text-slate-500">Hành trình TNTT & Năng khiếu</p>' +
        '    <p class="text-xs text-slate-800"><b>Cấp huấn luyện:</b> ' + esc(member.trainingLevel || member.capBac || 'Dự trưởng') + '</p>' +
        (talentTags ? '<div class="flex flex-wrap gap-1">' + talentTags + '</div>' : '<p class="text-xs text-slate-500">Chưa chọn năng khiếu phục vụ</p>') +
        (member.personalBio ? '<p class="text-[11px] italic text-slate-600">“' + esc(member.personalBio) + '”</p>' : '') +
        '  </div>' +
        '</div>';
    }

    if (formHost) {
      var selectedTalents = new Set(
        String(member.talents || '')
          .split(/[,;|]+/)
          .map(function (s) { return s.trim(); })
          .filter(Boolean)
      );
      var talentChipsHtml = TALENT_PRESETS.map(function (t) {
        var on = selectedTalents.has(t);
        return '<button type="button" class="v4-talent-chip ' + (on ? 'is-selected' : '') + '" data-talent="' + esc(t) + '">' + esc(t) + '</button>';
      }).join('');

      formHost.innerHTML =
        '<div class="v4-subcard p-3 space-y-2.5">' +
        '  <p class="text-[11px] font-extrabold uppercase tracking-wider text-[#B4121B]">Thông tin Định danh, Liên hệ Khẩn cấp & Năng khiếu</p>' +
        '  <div class="grid grid-cols-2 gap-2">' +
        '    <div><label class="text-[11px] font-bold text-slate-700">Họ và tên hiển thị</label><input id="v4ProfFullName" type="text" value="' + esc(member.canonicalName || (user && user.fullName) || '') + '" class="w-full mt-0.5 px-3 py-2 rounded-2xl border border-slate-200 text-xs font-semibold"></div>' +
        '    <div><label class="text-[11px] font-bold text-slate-700">Giới tính</label><select id="v4ProfGender" class="w-full mt-0.5 px-3 py-2 rounded-2xl border border-slate-200 text-xs font-semibold">' +
        '      <option value="">-- Chọn --</option><option value="Nam"' + (member.gender === 'Nam' ? ' selected' : '') + '>Nam</option><option value="Nữ"' + (member.gender === 'Nữ' ? ' selected' : '') + '>Nữ</option>' +
        '    </select></div>' +
        '  </div>' +
        '  <div><label class="text-[11px] font-bold text-slate-700">Địa chỉ hiện tại</label><input id="v4ProfAddress" type="text" value="' + esc(member.address || '') + '" placeholder="Số nhà, ấp/khu phố, giáo khu..." class="w-full mt-0.5 px-3 py-2 rounded-2xl border border-slate-200 text-xs"></div>' +
        '  <div class="grid grid-cols-2 gap-2">' +
        '    <div><label class="text-[11px] font-bold text-slate-700">Người liên hệ khẩn cấp</label><input id="v4ProfEmergName" type="text" value="' + esc(member.emergencyContactName || '') + '" placeholder="Ba/Mẹ hoặc người thân" class="w-full mt-0.5 px-3 py-2 rounded-2xl border border-slate-200 text-xs"></div>' +
        '    <div><label class="text-[11px] font-bold text-slate-700">SĐT Khẩn cấp</label><input id="v4ProfEmergPhone" type="tel" value="' + esc(member.emergencyPhone || '') + '" placeholder="090..." class="w-full mt-0.5 px-3 py-2 rounded-2xl border border-slate-200 text-xs"></div>' +
        '  </div>' +
        '  <div><label class="text-[11px] font-bold text-slate-700">Cấp bậc Huấn luyện TNTT</label><select id="v4ProfTrainingLevel" class="w-full mt-0.5 px-3 py-2 rounded-2xl border border-slate-200 text-xs font-semibold">' +
        '    <option value="">-- Chọn cấp bậc --</option>' +
        ['Dự trưởng', 'Huynh trưởng Cấp I', 'Huynh trưởng Cấp II', 'Huynh trưởng Cấp III', 'Huấn Luyện Viên', 'Trợ Tá']
          .map(function (lv) {
            return '<option value="' + lv + '"' + ((member.trainingLevel || member.capBac) === lv ? ' selected' : '') + '>' + lv + '</option>';
          })
          .join('') +
        '  </select></div>' +
        '  <div><label class="text-[11px] font-bold text-slate-700 block mb-1">Năng khiếu Phụng vụ (chạm để bật/tắt)</label><div id="v4ProfTalentChips" class="flex flex-wrap gap-1.5">' + talentChipsHtml + '</div><input id="v4ProfTalentsInput" type="hidden" value="' + esc(Array.from(selectedTalents).join(', ')) + '"></div>' +
        '  <div><label class="text-[11px] font-bold text-slate-700">Ghi chú cá nhân / Khẩu hiệu phụng sự</label><textarea id="v4ProfBio" rows="2" placeholder="Đôi dòng giới thiệu bản thân..." class="w-full mt-0.5 px-3 py-2 rounded-2xl border border-slate-200 text-xs">' + esc(member.personalBio || '') + '</textarea></div>' +
        '</div>';

      formHost.querySelectorAll('.v4-talent-chip').forEach(function (chip) {
        chip.addEventListener('click', function () {
          var t = chip.getAttribute('data-talent');
          if (selectedTalents.has(t)) {
            selectedTalents.delete(t);
            chip.classList.remove('is-selected');
          } else {
            selectedTalents.add(t);
            chip.classList.add('is-selected');
          }
          var inp = document.getElementById('v4ProfTalentsInput');
          if (inp) inp.value = Array.from(selectedTalents).join(', ');
        });
      });
    }
  }

  function collectExtendedProfilePayload() {
    var out = {};
    var elName = document.getElementById('v4ProfFullName');
    var elGender = document.getElementById('v4ProfGender');
    var elAddr = document.getElementById('v4ProfAddress');
    var elEmName = document.getElementById('v4ProfEmergName');
    var elEmPhone = document.getElementById('v4ProfEmergPhone');
    var elTr = document.getElementById('v4ProfTrainingLevel');
    var elTal = document.getElementById('v4ProfTalentsInput');
    var elBio = document.getElementById('v4ProfBio');

    if (elName && elName.value.trim()) out.fullName = elName.value.trim();
    if (elGender) out.gender = elGender.value;
    if (elAddr) out.address = elAddr.value.trim();
    if (elEmName) out.emergencyContactName = elEmName.value.trim();
    if (elEmPhone) out.emergencyPhone = elEmPhone.value.trim();
    if (elTr) out.trainingLevel = elTr.value;
    if (elTal) out.talents = elTal.value.trim();
    if (elBio) out.personalBio = elBio.value.trim();
    return out;
  }

  // ==========================================================================
  // TÍNH NĂNG 4: TAB QUỸ — SỔ THU CHI & TÍNH LẠI TỔNG QUỸ THỰC TẾ
  // ==========================================================================
  function switchQuySubTab(mode) {
    state.quySubTab = mode === 'LEDGER' ? 'LEDGER' : 'DUES';
    var pDues = document.getElementById('panelQuyDues5k');
    var pLedger = document.getElementById('panelQuyLedgerV4');
    var bDues = document.getElementById('btnQuySubTabDues');
    var bLedger = document.getElementById('btnQuySubTabLedger');
    if (state.quySubTab === 'LEDGER') {
      if (pDues) pDues.classList.add('hidden');
      if (pLedger) pLedger.classList.remove('hidden');
      if (bLedger) bLedger.className = 'py-2 px-3 rounded-full text-xs font-bold bg-blue-600 text-white shadow-2xs transition';
      if (bDues) bDues.className = 'py-2 px-3 rounded-full text-xs font-semibold text-slate-600 hover:text-slate-900 transition';
      renderTreasuryLedgerPanel();
    } else {
      if (pLedger) pLedger.classList.add('hidden');
      if (pDues) pDues.classList.remove('hidden');
      if (bDues) bDues.className = 'py-2 px-3 rounded-full text-xs font-bold bg-blue-600 text-white shadow-2xs transition';
      if (bLedger) bLedger.className = 'py-2 px-3 rounded-full text-xs font-semibold text-slate-600 hover:text-slate-900 transition';
    }
  }

  function renderTreasuryLedgerPanel() {
    var host = document.getElementById('panelQuyLedgerV4');
    var c = core();
    if (!host || !c) return;
    var user = c.getCurrentUser();
    if (!user) return;
    var appData = c.getAppData();
    var summaryObj = appData.tongHopQuyThucTe || {};
    var byBranch = summaryObj.byBranch || {};
    var scopeKey = state.ledgerScopeFilter || 'TOAN_DOAN';
    var bucket = byBranch[scopeKey] || summaryObj.toanDoan || {
      tongThuQuy5k: 0,
      tonDauKy: 0,
      tongThuKhac: 0,
      tongChi: 0,
      dieuChinhTang: 0,
      dieuChinhGiam: 0,
      tongQuyThucTe: 0,
    };
    var canManage = Boolean(user.canManageTreasury);
    var lastRec = summaryObj.lastReconciliation;

    var allTx = appData.soThuChi || [];
    var kw = String(state.ledgerKeyword || '').trim().toLowerCase();
    var filtered = allTx.filter(function (tx) {
      if (scopeKey !== 'TOAN_DOAN' && tx.phamViNganh !== scopeKey) return false;
      if (state.ledgerTypeFilter !== 'ALL' && tx.loaiGd !== state.ledgerTypeFilter) return false;
      if (kw) {
        var hay = (tx.noiDungLyDo + ' ' + tx.nguoiNopNhan + ' ' + tx.danhMuc + ' ' + tx.maPhieuVb).toLowerCase();
        if (hay.indexOf(kw) === -1) return false;
      }
      return true;
    });

    var txCards = filtered
      .map(function (tx) {
        var isCanceled = tx.trangThai === 'DA_HUY';
        var isOut = tx.loaiGd === 'CHI' || (tx.loaiGd === 'DIEU_CHINH' && tx.soTien < 0);
        var sign = isOut ? '-' : '+';
        var amtColor = isCanceled ? 'text-slate-400 line-through' : isOut ? 'text-[#B4121B]' : 'text-emerald-700';
        var typeBadge =
          tx.loaiGd === 'THU'
            ? 'bg-emerald-50 text-emerald-700'
            : tx.loaiGd === 'CHI'
              ? 'bg-rose-50 text-rose-700'
              : 'bg-amber-50 text-amber-800';
        return (
          '<div class="v4-card p-3.5 space-y-2 ' + (isCanceled ? 'opacity-65' : '') + '">' +
          '  <div class="flex items-start justify-between gap-2">' +
          '    <div class="min-w-0">' +
          '      <div class="flex items-center gap-1.5 flex-wrap">' +
          '        <span class="text-[10px] font-bold px-2 py-0.5 rounded-full ' + typeBadge + '">' + esc(tx.loaiGd) + '</span>' +
          '        <span class="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">' + esc(tx.danhMuc) + '</span>' +
          (isCanceled ? '<span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-50 text-rose-700">ĐÃ HỦY</span>' : '') +
          '      </div>' +
          '      <h4 class="text-xs font-extrabold text-slate-900 mt-1">' + esc(tx.noiDungLyDo) + '</h4>' +
          '      <p class="text-[10.5px] text-slate-500 mt-0.5">' + esc(tx.ngayGd) + ' • Nộp/Nhận: <b>' + esc(tx.nguoiNopNhan) + '</b> • Lập: ' + esc(tx.nguoiTao) + '</p>' +
          (tx.maPhieuVb ? '<p class="text-[10px] font-mono text-slate-500">Chứng từ: ' + esc(tx.maPhieuVb) + '</p>' : '') +
          '    </div>' +
          '    <div class="text-right shrink-0">' +
          '      <p class="text-sm font-extrabold ' + amtColor + '">' + sign + fmtVND(Math.abs(tx.soTien)) + '</p>' +
          '      <p class="text-[10px] text-slate-400">' + esc(tx.phamViNganh === 'TOAN_DOAN' ? 'Toàn Đoàn' : tx.phamViNganh) + '</p>' +
          '    </div>' +
          '  </div>' +
          '  <div class="flex items-center gap-1.5 pt-1">' +
          '    <button type="button" class="v4-tx-print px-2.5 py-1 rounded-full bg-white border border-slate-200 text-slate-700 text-[11px] font-semibold" data-tx="' + esc(tx.txId) + '">🖨️ Phiếu Thu/Chi</button>' +
          (canManage && !isCanceled
            ? '<button type="button" class="v4-tx-edit px-2.5 py-1 rounded-full bg-white border border-slate-200 text-slate-700 text-[11px] font-semibold" data-row="' + tx.rowIndex + '">Sửa</button>' +
              '<button type="button" class="v4-tx-cancel px-2.5 py-1 rounded-full bg-rose-50 text-rose-700 text-[11px] font-semibold" data-row="' + tx.rowIndex + '">Hủy</button>'
            : '') +
          '  </div>' +
          '</div>'
        );
      })
      .join('');

    host.innerHTML =
      '<div class="grid grid-cols-2 gap-2.5">' +
      '  <div class="v4-card p-3"><p class="text-[10.5px] font-semibold text-slate-500">1. Tổng Thu Quỹ 5k</p><p class="text-sm font-extrabold text-emerald-700 mt-1">' + fmtVND(bucket.tongThuQuy5k) + '</p></div>' +
      '  <div class="v4-card p-3"><p class="text-[10.5px] font-semibold text-slate-500">2. Tồn Đầu & Thu Khác</p><p class="text-sm font-extrabold text-slate-900 mt-1">' + fmtVND((bucket.tonDauKy || 0) + (bucket.tongThuKhac || 0) + (bucket.dieuChinhTang || 0)) + '</p></div>' +
      '  <div class="v4-card p-3"><p class="text-[10.5px] font-semibold text-slate-500">3. Tổng Đã Chi</p><p class="text-sm font-extrabold text-[#B4121B] mt-1">' + fmtVND((bucket.tongChi || 0) + (bucket.dieuChinhGiam || 0)) + '</p></div>' +
      '  <div class="p-3 rounded-[20px] bg-[#B4121B] text-white shadow-[0_8px_20px_rgba(180,18,27,0.22)]"><p class="text-[10.5px] font-semibold opacity-90">4. TỒN QUỸ THỰC TẾ</p><p class="text-base font-extrabold mt-1">' + fmtVND(bucket.tongQuyThucTe) + '</p></div>' +
      '</div>' +
      '<div class="v4-card p-3.5 space-y-2.5">' +
      '  <div class="v4-ledger-row-1">' +
      '    <select id="v4LedgerScopeSelect" class="px-3 py-1.5 rounded-2xl border border-slate-200 text-xs font-bold">' +
      '      <option value="TOAN_DOAN"' + (scopeKey === 'TOAN_DOAN' ? ' selected' : '') + '>Xem: Toàn Xứ Đoàn</option>' +
      '      <option value="Chiên"' + (scopeKey === 'Chiên' ? ' selected' : '') + '>Ngành Chiên</option>' +
      '      <option value="Ấu"' + (scopeKey === 'Ấu' ? ' selected' : '') + '>Ngành Ấu</option>' +
      '      <option value="Thiếu"' + (scopeKey === 'Thiếu' ? ' selected' : '') + '>Ngành Thiếu</option>' +
      '      <option value="Nghĩa"' + (scopeKey === 'Nghĩa' ? ' selected' : '') + '>Ngành Nghĩa</option>' +
      '      <option value="Hiệp"' + (scopeKey === 'Hiệp' ? ' selected' : '') + '>Ngành Hiệp</option>' +
      '    </select>' +
      '    <button type="button" id="v4BtnReconcileNow" class="v4-btn-reconcile" title="Tính lại & Đối soát Quỹ thực tế"><i id="v4SpinSyncIcon" class="fa-solid fa-arrows-rotate text-[#B4121B]"></i><span>Đối soát Quỹ</span></button>' +
      '  </div>' +
      (canManage
        ? '<div class="v4-ledger-row-2">' +
          '  <button type="button" id="v4BtnAddThu" class="v4-btn-thu">+ Khai báo Thu</button>' +
          '  <button type="button" id="v4BtnAddChi" class="v4-btn-chi">- Khai báo Chi</button>' +
          '  <button type="button" id="v4BtnAddTon" class="v4-btn-ton">Tồn đầu / ĐC</button>' +
          '</div>'
        : '') +
      (lastRec
        ? '<p class="text-[10.5px] text-slate-500">Đối soát gần nhất (' + esc(lastRec.reconciledAt) + ' • ' + esc(lastRec.reconciledBy) + '): Thực đếm <b>' + fmtVND(lastRec.actualCashCounted) + '</b> • Lệch: <b>' + fmtVND(lastRec.variance) + '</b></p>'
        : '') +
      '  <div class="v4-ledger-row-3">' +
      '    <select id="v4LedgerTypeFilter" class="px-2.5 py-1.5 rounded-2xl border border-slate-200 text-xs font-semibold">' +
      '      <option value="ALL"' + (state.ledgerTypeFilter === 'ALL' ? ' selected' : '') + '>Tất cả loại GD</option>' +
      '      <option value="THU"' + (state.ledgerTypeFilter === 'THU' ? ' selected' : '') + '>Khoản Thu (+)</option>' +
      '      <option value="CHI"' + (state.ledgerTypeFilter === 'CHI' ? ' selected' : '') + '>Khoản Chi (-)</option>' +
      '      <option value="TON_DAU_KY"' + (state.ledgerTypeFilter === 'TON_DAU_KY' ? ' selected' : '') + '>Tồn đầu kỳ</option>' +
      '      <option value="DIEU_CHINH"' + (state.ledgerTypeFilter === 'DIEU_CHINH' ? ' selected' : '') + '>Điều chỉnh</option>' +
      '    </select>' +
      '    <input id="v4LedgerKeyword" type="text" value="' + esc(state.ledgerKeyword) + '" placeholder="Tìm nội dung, người..." class="px-3 py-1.5 rounded-2xl border border-slate-200 text-xs">' +
      '  </div>' +
      '</div>' +
      '<div class="space-y-2.5">' + (txCards || '<div class="v4-card p-6 text-center text-xs text-slate-400">Chưa có giao dịch Thu - Chi nào khớp bộ lọc.</div>') + '</div>';

    document.getElementById('v4LedgerScopeSelect')?.addEventListener('change', function (e) {
      state.ledgerScopeFilter = e.target.value;
      renderTreasuryLedgerPanel();
    });
    document.getElementById('v4LedgerTypeFilter')?.addEventListener('change', function (e) {
      state.ledgerTypeFilter = e.target.value;
      renderTreasuryLedgerPanel();
    });
    document.getElementById('v4LedgerKeyword')?.addEventListener('input', function (e) {
      state.ledgerKeyword = e.target.value;
      renderTreasuryLedgerPanel();
    });
    document.getElementById('v4BtnAddThu')?.addEventListener('click', function () {
      openTreasuryTxModal('THU', null);
    });
    document.getElementById('v4BtnAddChi')?.addEventListener('click', function () {
      openTreasuryTxModal('CHI', null);
    });
    document.getElementById('v4BtnAddTon')?.addEventListener('click', function () {
      openTreasuryTxModal('TON_DAU_KY', null);
    });
    document.getElementById('v4BtnReconcileNow')?.addEventListener('click', function () {
      openReconcileModal(bucket);
    });

    host.querySelectorAll('.v4-tx-edit').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var rIdx = Number(btn.getAttribute('data-row'));
        var tx = allTx.find(function (x) { return Number(x.rowIndex) === rIdx; });
        if (tx) openTreasuryTxModal(tx.loaiGd, tx);
      });
    });
    host.querySelectorAll('.v4-tx-cancel').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var rIdx = Number(btn.getAttribute('data-row'));
        c.askConfirm('Hủy giao dịch Thu - Chi', 'Hủy giao dịch này và tính lại Quỹ thực tế?', function () {
          c.showLoading('Đang hủy giao dịch...');
          window.google.script.run
            .withSuccessHandler(function (res) {
              c.hideLoading();
              c.showToast(res.message, res.success ? 'success' : 'error');
              if (res.success) {
                c.setAppDataFields({
                  soThuChi: res.soThuChi || [],
                  tongHopQuyThucTe: res.tongHopQuyThucTe || null,
                });
                renderTreasuryLedgerPanel();
              }
            })
            .apiXoaGiaoDichThuChi({ rowIndex: rIdx, mode: 'SOFT' });
        });
      });
    });
    host.querySelectorAll('.v4-tx-print').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var txId = btn.getAttribute('data-tx');
        var tx = allTx.find(function (x) { return x.txId === txId; });
        if (!tx) return;
        var docLoai = tx.loaiGd === 'CHI' ? 'PHIEU_CHI' : 'PHIEU_THU';
        var htmlA4 = generateA4HtmlFromForm(
          docLoai,
          {
            headerStyle: 'NOI_BO',
            ngayLap: tx.ngayGd,
            phamViNganh: tx.phamViNganh,
            paymentMethod: 'TIEN_MAT',
            nguoiNopNhan: tx.nguoiNopNhan,
            noiDung: tx.noiDungLyDo,
            soTien: Math.abs(tx.soTien),
            soTienChu: docSoTienTiengViet(Math.abs(tx.soTien)),
            chungTuKemTheo: tx.chungTuGhiChu,
            nguoiLapPhieu: tx.nguoiTao,
          },
          tx.maPhieuVb || tx.txId
        );
        openDocPreviewA4Modal({
          tieuDe: (docLoai === 'PHIEU_CHI' ? 'Phiếu Chi: ' : 'Phiếu Thu: ') + tx.noiDungLyDo,
          soHieuVb: tx.maPhieuVb || tx.txId,
          ngayLap: tx.ngayGd,
          noiDungHtml: htmlA4,
        });
      });
    });
  }

  function openTreasuryTxModal(defaultType, existingTx) {
    var c = core();
    if (!c) return;
    var user = c.getCurrentUser();
    var loaiGd = existingTx ? existingTx.loaiGd : defaultType || 'THU';
    var canAll = Boolean(user.canManageAllTreasuryBranches || user.isAdmin || user.isBdh || user.isTreasurer);
    var defaultScope = existingTx ? existingTx.phamViNganh : canAll ? 'TOAN_DOAN' : user.nganh || 'Chiên';

    var html =
      '<div class="v4-modal-panel v4-modal-flex bg-white w-full max-w-sm rounded-[24px] p-4 sm:p-5 flex flex-col gap-3 shadow-2xl border border-slate-100">' +
      '  <div class="flex items-center justify-between border-b border-slate-100 pb-2 shrink-0">' +
      '    <h4 class="text-sm font-extrabold text-slate-900">' + (existingTx ? 'Chỉnh sửa Khoản Thu/Chi' : 'Khai báo Sổ Thu - Chi') + '</h4>' +
      '    <button type="button" id="v4CloseTxModal" class="w-8 h-8 rounded-full bg-slate-100 text-slate-600 text-xs flex items-center justify-center"><i class="fa-solid fa-xmark"></i></button>' +
      '  </div>' +
      '  <div class="v4-modal-scroll space-y-2.5">' +
      '  <div class="grid grid-cols-2 gap-2">' +
      '    <div class="min-w-0"><label class="text-[11px] font-bold text-slate-700">Loại giao dịch</label><select id="v4TxLoai" class="w-full mt-0.5 px-3 py-2 rounded-2xl border border-slate-200 text-xs font-semibold">' +
      '      <option value="THU"' + (loaiGd === 'THU' ? ' selected' : '') + '>Khoản Thu (+)</option>' +
      '      <option value="CHI"' + (loaiGd === 'CHI' ? ' selected' : '') + '>Khoản Chi (-)</option>' +
      '      <option value="TON_DAU_KY"' + (loaiGd === 'TON_DAU_KY' ? ' selected' : '') + '>Tồn đầu kỳ</option>' +
      '      <option value="DIEU_CHINH"' + (loaiGd === 'DIEU_CHINH' ? ' selected' : '') + '>Điều chỉnh (+/-)</option>' +
      '    </select></div>' +
      '    <div class="min-w-0"><label class="text-[11px] font-bold text-slate-700">Phạm vi</label><select id="v4TxScope" class="w-full mt-0.5 px-3 py-2 rounded-2xl border border-slate-200 text-xs font-semibold"' + (!canAll ? ' disabled' : '') + '>' +
      '      <option value="TOAN_DOAN"' + (defaultScope === 'TOAN_DOAN' ? ' selected' : '') + '>Toàn Xứ Đoàn</option>' +
      '      <option value="Chiên"' + (defaultScope === 'Chiên' ? ' selected' : '') + '>Ngành Chiên</option>' +
      '      <option value="Ấu"' + (defaultScope === 'Ấu' ? ' selected' : '') + '>Ngành Ấu</option>' +
      '      <option value="Thiếu"' + (defaultScope === 'Thiếu' ? ' selected' : '') + '>Ngành Thiếu</option>' +
      '      <option value="Nghĩa"' + (defaultScope === 'Nghĩa' ? ' selected' : '') + '>Ngành Nghĩa</option>' +
      '      <option value="Hiệp"' + (defaultScope === 'Hiệp' ? ' selected' : '') + '>Ngành Hiệp</option>' +
      '    </select></div>' +
      '  </div>' +
      '  <div class="grid grid-cols-2 gap-2">' +
      '    <div class="min-w-0"><label class="text-[11px] font-bold text-slate-700">Ngày GD</label><input id="v4TxNgay" value="' + esc((existingTx && existingTx.ngayGd) || todayStrVN()) + '" class="w-full mt-0.5 px-3 py-2 rounded-2xl border border-slate-200 text-xs"></div>' +
      '    <div class="min-w-0"><label class="text-[11px] font-bold text-slate-700">Danh mục</label><input id="v4TxDanhMuc" value="' + esc((existingTx && existingTx.danhMuc) || (loaiGd === 'CHI' ? 'Chi sinh hoạt' : 'Tài trợ / Ủng hộ')) + '" class="w-full mt-0.5 px-3 py-2 rounded-2xl border border-slate-200 text-xs"></div>' +
      '  </div>' +
      '  <div><label class="text-[11px] font-bold text-slate-700">Số tiền (VNĐ) *</label><input id="v4TxSoTien" type="number" value="' + (existingTx ? existingTx.soTien : '') + '" placeholder="VD: 250000" class="w-full mt-0.5 px-3 py-2 rounded-2xl border border-slate-200 text-xs font-extrabold"></div>' +
      '  <p id="v4TxAmountWords" class="text-[11px] italic font-semibold text-rose-700">' + (existingTx ? esc(docSoTienTiengViet(existingTx.soTien)) : 'Nhập số tiền...') + '</p>' +
      '  <div><label class="text-[11px] font-bold text-slate-700">Người nộp / Người nhận</label><input id="v4TxNguoi" value="' + esc((existingTx && existingTx.nguoiNopNhan) || user.fullName) + '" class="w-full mt-0.5 px-3 py-2 rounded-2xl border border-slate-200 text-xs"></div>' +
      '  <div><label class="text-[11px] font-bold text-slate-700">Nội dung / Lý do chi tiết *</label><textarea id="v4TxLyDo" rows="2" class="w-full mt-0.5 px-3 py-2 rounded-2xl border border-slate-200 text-xs">' + esc((existingTx && existingTx.noiDungLyDo) || '') + '</textarea></div>' +
      '  <div><label class="text-[11px] font-bold text-slate-700">Ghi chú chứng từ</label><input id="v4TxChungTu" value="' + esc((existingTx && existingTx.chungTuGhiChu) || '') + '" class="w-full mt-0.5 px-3 py-2 rounded-2xl border border-slate-200 text-xs"></div>' +
      (!existingTx
        ? '<label class="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer"><input id="v4TxAutoVoucher" type="checkbox" checked class="rounded"><span>Tự động lập Phiếu Thu / Phiếu Chi bên kho Văn bản</span></label>'
        : '') +
      '  </div>' +
      '  <div class="flex gap-2 pt-1 shrink-0 border-t border-slate-100"><button type="button" id="v4CancelTxModal" class="flex-1 py-2.5 rounded-2xl bg-white border border-slate-200 text-xs font-semibold">Hủy</button><button type="button" id="v4SaveTxModal" class="flex-1 py-2.5 rounded-2xl bg-blue-600 text-white text-xs font-bold">Lưu Giao Dịch</button></div>' +
      '</div>';

    showV4Modal(html);
    document.getElementById('v4CloseTxModal')?.addEventListener('click', closeV4Modal);
    document.getElementById('v4CancelTxModal')?.addEventListener('click', closeV4Modal);
    document.getElementById('v4TxSoTien')?.addEventListener('input', function (e) {
      var val = Number(e.target.value || 0);
      var p = document.getElementById('v4TxAmountWords');
      if (p) p.textContent = val !== 0 ? docSoTienTiengViet(val) : 'Nhập số tiền...';
    });
    document.getElementById('v4SaveTxModal')?.addEventListener('click', function () {
      var payload = {
        rowIndex: existingTx ? existingTx.rowIndex : undefined,
        loaiGd: document.getElementById('v4TxLoai').value,
        phamViNganh: document.getElementById('v4TxScope').value,
        ngayGd: document.getElementById('v4TxNgay').value.trim(),
        danhMuc: document.getElementById('v4TxDanhMuc').value.trim(),
        soTien: Number(document.getElementById('v4TxSoTien').value || 0),
        nguoiNopNhan: document.getElementById('v4TxNguoi').value.trim(),
        noiDungLyDo: document.getElementById('v4TxLyDo').value.trim(),
        chungTuGhiChu: document.getElementById('v4TxChungTu').value.trim(),
        autoCreateVoucher: Boolean(document.getElementById('v4TxAutoVoucher')?.checked),
      };
      c.showLoading('Đang lưu & cập nhật số dư Quỹ...');
      window.google.script.run
        .withSuccessHandler(function (res) {
          c.hideLoading();
          c.showToast(res.message, res.success ? 'success' : 'error');
          if (res.success) {
            closeV4Modal();
            c.setAppDataFields({
              soThuChi: res.soThuChi || c.getAppData().soThuChi,
              tongHopQuyThucTe: res.tongHopQuyThucTe || c.getAppData().tongHopQuyThucTe,
            });
            renderTreasuryLedgerPanel();
            c.loadAppData();
          }
        })
        .withFailureHandler(function (err) {
          c.hideLoading();
          c.showToast('Lỗi: ' + (err && err.message ? err.message : err), 'error');
        })
        .apiLuuGiaoDichThuChi(payload);
    });
  }

  function openReconcileModal(bucket) {
    var c = core();
    if (!c) return;
    var scope = state.ledgerScopeFilter || 'TOAN_DOAN';
    var html =
      '<div class="v4-modal-panel bg-white w-full max-w-sm rounded-[24px] p-5 space-y-3 shadow-2xl border border-slate-100">' +
      '  <div class="flex items-center justify-between border-b border-slate-100 pb-2">' +
      '    <h4 class="text-sm font-extrabold text-slate-900">Tính lại & Đối soát Quỹ thực tế</h4>' +
      '    <button type="button" id="v4CloseRecModal" class="w-8 h-8 rounded-full bg-slate-100 text-slate-600 text-xs flex items-center justify-center"><i class="fa-solid fa-xmark"></i></button>' +
      '  </div>' +
      '  <div class="v4-subcard p-3 text-xs space-y-1">' +
      '    <p>Phạm vi: <b>' + esc(scope === 'TOAN_DOAN' ? 'Toàn Xứ Đoàn' : 'Ngành ' + scope) + '</b></p>' +
      '    <p>Tồn quỹ theo sổ sách hiện tính: <b class="text-[#B4121B]">' + fmtVND(bucket.tongQuyThucTe) + '</b></p>' +
      '  </div>' +
      '  <div><label class="text-[11px] font-bold text-slate-700">Số tiền thực đếm trong két / tài khoản (bỏ trống nếu chỉ quét tính lại)</label><input id="v4RecActualCash" type="number" placeholder="VD: ' + Number(bucket.tongQuyThucTe || 0) + '" class="w-full mt-1 px-3 py-2 rounded-2xl border border-slate-200 text-xs font-bold"></div>' +
      '  <p id="v4RecVarianceText" class="text-xs font-bold text-slate-600"></p>' +
      '  <div><label class="text-[11px] font-bold text-slate-700">Ghi chú đối soát</label><input id="v4RecNote" type="text" placeholder="VD: Kiểm đếm cuối tháng 12..." class="w-full mt-1 px-3 py-2 rounded-2xl border border-slate-200 text-xs"></div>' +
      '  <div class="flex gap-2 pt-1"><button type="button" id="v4CancelRecModal" class="flex-1 py-2.5 rounded-2xl bg-white border border-slate-200 text-xs font-semibold">Đóng</button><button type="button" id="v4ConfirmRecModal" class="flex-1 py-2.5 rounded-2xl bg-blue-600 text-white text-xs font-bold">Xác nhận Quét & Lưu</button></div>' +
      '</div>';

    showV4Modal(html);
    document.getElementById('v4CloseRecModal')?.addEventListener('click', closeV4Modal);
    document.getElementById('v4CancelRecModal')?.addEventListener('click', closeV4Modal);
    document.getElementById('v4RecActualCash')?.addEventListener('input', function (e) {
      var raw = e.target.value;
      var p = document.getElementById('v4RecVarianceText');
      if (!p) return;
      if (!raw) {
        p.textContent = '';
        return;
      }
      var diff = Number(raw) - Number(bucket.tongQuyThucTe || 0);
      p.textContent = diff === 0 ? '✓ Khớp 100% với sổ sách!' : 'Chênh lệch (Thực đếm - Sổ sách): ' + (diff > 0 ? '+' : '') + fmtVND(diff);
    });
    document.getElementById('v4ConfirmRecModal')?.addEventListener('click', function () {
      var actualStr = document.getElementById('v4RecActualCash').value.trim();
      var note = document.getElementById('v4RecNote').value.trim();
      var g = window.gsap;
      var spinEl = document.getElementById('v4SpinSyncIcon');
      if (g && spinEl) g.fromTo(spinEl, { rotation: 0 }, { rotation: 360, duration: 0.7, ease: 'power2.out', clearProps: 'transform' });

      c.showLoading('Đang xóa cache & tính lại toàn bộ Quỹ thực tế...');
      window.google.script.run
        .withSuccessHandler(function (res) {
          c.hideLoading();
          c.showToast(res.message, res.success ? 'success' : 'error');
          if (res.success) {
            closeV4Modal();
            c.setAppDataFields({ tongHopQuyThucTe: res.tongHopQuyThucTe });
            renderTreasuryLedgerPanel();
          }
        })
        .withFailureHandler(function (err) {
          c.hideLoading();
          c.showToast('Lỗi: ' + (err && err.message ? err.message : err), 'error');
        })
        .apiTinhLaiTongQuyThucTe({
          scope: scope,
          soTienThucDem: actualStr === '' ? undefined : Number(actualStr),
          ghiChuDoiSoat: note,
        });
    });
  }

  // ==========================================================================
  // PUBLIC LIFECYCLE API FOR bmbs-app.js & app/page.tsx
  // ==========================================================================
  window.BMBS_V4 = {
    init: function () {
      if (state.initialized) return;
      state.initialized = true;
      var c = core();
      if (c && c.getCurrentUser()) {
        this.onDataLoaded(c.getAppData(), c.getCurrentUser());
      }
    },
    onDataLoaded: function (appData, user) {
      state.docsList = (appData && appData.vanBanHanhChinh) || [];
      renderQuickDocsCardInCommunion();
      if (state.quySubTab === 'LEDGER') renderTreasuryLedgerPanel();
      if (user && (user.isAdmin || user.canManagePermissions)) {
        renderPermissionsPanel();
      }
      renderDocumentsPanel();
    },
    onMgmtSubTabChanged: function (mode) {
      if (mode === 'PERMISSIONS') {
        renderPermissionsPanel();
        loadPermissionsFromServer(true);
      } else if (mode === 'DOCUMENTS') {
        renderDocumentsPanel();
      }
    },
    onProfileRendered: function (member, user) {
      renderProfileExtensions(member, user);
    },
    collectExtendedProfilePayload: collectExtendedProfilePayload,
    switchQuySubTab: switchQuySubTab,
    docSoTienTiengViet: docSoTienTiengViet,
  };
})();
