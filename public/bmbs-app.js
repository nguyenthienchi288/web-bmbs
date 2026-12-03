  // =========================================================================
  // MODULE FRONTEND JAVASCRIPT CHUYÊN NGHIỆP (bmbs-app.js - BMBS v3.0 TNTT)
  // =========================================================================
  const LOGO_URL = '/logo.png';
  const STORAGE_KEY_USER = 'BMBS_SAVED_USER_V2';
  const DUES_RATE_DEFAULT = 5000;
  let currentUser = null;
  let appData = {
    dbVersion: '3.0.0',
    systemConfig: {},
    duesWeeklyRate: 5000,
    danhSach: [],
    masterPersons: [],
    taiKhoan: [],
    lich: [],
    logTruc: [],
    khsh: [],
    thongKe: [],
    phanHoi: [],
    kyLuat: [],
    quanLyQuy: [],
    soThuChi: [],
    tongHopQuyThucTe: null,
    vanBanHanhChinh: [],
    leaveRequests: [],
    trainingRecords: [],
    announcements: [],
    auditLogs: [],
    termArchives: [],
    upcomingFeasts: [],
    startNganhDefault: 'Chiên'
  };

  let selectedWeekTab = 'ALL';
  let filterMyScheduleOnly = false;
  let selectedFilterKhshNganh = 'ALL';
  let selectedKlLoai = 'Đi trễ / Trễ ca trực';
  let isKlBatchMode = false;
  let selectedFixedDaysSet = new Set();
  let profileInlineFixedDaysSet = new Set();
  let selectedProfileAuditSubTab = 'UPCOMING';
  let treasuryChecklistState = {};

  // Sub-tabs state
  let selectedKhshSubTab = 'KHSH';
  let selectedDisciplineSubTab = 'DISCIPLINE';
  let selectedMgmtSubTab = 'ROSTER';

  // Notifications
  let userNotifications = [];
  let unreadNotificationCount = 0;
  let notificationFilterMode = 'ALL';

  // =========================================================================
  // KHỞI TẠO ỨNG DỤNG & TIỆN ÍCH CHUẨN HÓA ĐỊNH DANH TNTT
  // =========================================================================
  window.onload = function() {
    const loginLogo = document.getElementById('loginLogo');
    const headerLogo = document.getElementById('headerLogo');
    if (loginLogo) loginLogo.src = LOGO_URL;
    if (headerLogo) headerLogo.src = LOGO_URL;
    initMonthYearSelectors();
    initBillingCycleOptions();
    const klNgay = document.getElementById('klNgay');
    if (klNgay) klNgay.valueAsDate = new Date();
    const lrDate = document.getElementById('lrTargetDate');
    if (lrDate) lrDate.valueAsDate = new Date();
    restoreSavedSession();
  };

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function normalizeText(str) {
    return String(str || '')
      .normalize('NFC')
      .trim()
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/\s+/g, ' ');
  }

  function stripRoleTagsClient(rawName) {
    return String(rawName || '')
      .normalize('NFC')
      .replace(/\s*\([^)]*\)\s*/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function normalizeSaintAndFullNameClient(rawName) {
    return normalizeText(stripRoleTagsClient(rawName));
  }

  function getPersonKey(objOrName) {
    if (!objOrName) return '';
    if (typeof objOrName === 'object') {
      if (objOrName.personId) return String(objOrName.personId).trim();
      return 'P_' + normalizeSaintAndFullNameClient(objOrName.canonicalName || objOrName.name || objOrName.fullName || '').replace(/[^a-z0-9]+/g, '_');
    }
    const norm = normalizeSaintAndFullNameClient(objOrName);
    const matched = (appData.masterPersons || []).find(
      m => normalizeSaintAndFullNameClient(m.canonicalName) === norm ||
           (m.linkedDisplayNames || []).some(d => normalizeSaintAndFullNameClient(d) === norm) ||
           (m.linkedUsernames || []).includes(String(objOrName).trim().toLowerCase())
    );
    return matched ? matched.personId : ('P_' + norm.replace(/[^a-z0-9]+/g, '_'));
  }

  function isCurrentUserPerson(itemName, itemPersonId) {
    if (!currentUser) return false;
    if (currentUser.personId && itemPersonId && currentUser.personId === itemPersonId) return true;
    const myNorm = normalizeSaintAndFullNameClient(currentUser.fullName);
    if (itemName && normalizeSaintAndFullNameClient(itemName) === myNorm) return true;
    return false;
  }

  function getDeduplicatedMasters() {
    if (Array.isArray(appData.masterPersons) && appData.masterPersons.length > 0) {
      return appData.masterPersons;
    }
    const map = new Map();
    (appData.danhSach || []).forEach(m => {
      const key = m.personId || getPersonKey(m);
      if (!map.has(key)) {
        map.set(key, {
          ...m,
          personId: key,
          canonicalName: m.canonicalName || stripRoleTagsClient(m.name),
          linkedUsernames: m.username ? [m.username] : [],
          linkedDisplayNames: [m.name],
          roles: []
        });
      }
    });
    return Array.from(map.values());
  }

  function formatVND(amount) {
    return Number(amount || 0).toLocaleString('vi-VN') + 'đ';
  }

  function showToast(message, type = 'info') {
    const container = document.getElementById('toastContainer');
    if (!container) return;

    const styles = {
      success: 'bg-emerald-600/90 text-white border-white/40 shadow-[0_12px_32px_rgba(5,150,105,0.3)]',
      error: 'bg-rose-600/90 text-white border-white/40 shadow-[0_12px_32px_rgba(225,29,72,0.3)]',
      warning: 'bg-amber-500/90 text-white border-white/40 shadow-[0_12px_32px_rgba(245,158,11,0.3)]',
      info: 'bg-slate-900/90 text-white border-white/30 shadow-[0_12px_32px_rgba(15,23,42,0.28)]'
    };
    const icons = {
      success: 'fa-circle-check',
      error: 'fa-circle-exclamation',
      warning: 'fa-triangle-exclamation',
      info: 'fa-bell'
    };

    const cleanMsg = String(message || '').replace(/^[✅🗑️ℹ️⚠️]+\s*/, '');
    const toast = document.createElement('div');
    toast.className = `toast-enter pointer-events-auto backdrop-blur-2xl flex items-center gap-2.5 px-4 py-3 rounded-3xl border text-xs font-bold ${styles[type] || styles.info}`;
    toast.innerHTML = `
      <i class="fa-solid ${icons[type] || icons.info} text-sm shrink-0"></i>
      <span class="flex-1 leading-snug">${escapeHtml(cleanMsg)}</span>
    `;
    container.appendChild(toast);

    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transition = 'opacity 0.25s ease';
      setTimeout(() => toast.remove(), 260);
    }, 3600);
  }

  function askConfirm(title, message, onConfirm) {
    const modal = document.getElementById('confirmModal');
    document.getElementById('confirmModalTitle').textContent = title || 'Xác nhận';
    document.getElementById('confirmModalMessage').textContent = message || '';
    modal.classList.remove('hidden');

    const okBtn = document.getElementById('confirmOkBtn');
    const cancelBtn = document.getElementById('confirmCancelBtn');

    const cleanup = () => {
      modal.classList.add('hidden');
      okBtn.onclick = null;
      cancelBtn.onclick = null;
    };

    cancelBtn.onclick = cleanup;
    okBtn.onclick = () => {
      cleanup();
      if (typeof onConfirm === 'function') onConfirm();
    };
  }

  function initMonthYearSelectors() {
    const now = new Date();
    const mSel = document.getElementById('genMonth');
    const ySel = document.getElementById('genYear');
    if (!mSel || !ySel) return;
    mSel.innerHTML = '';
    ySel.innerHTML = '';

    for (let m = 1; m <= 12; m++) {
      const opt = document.createElement('option');
      opt.value = m;
      opt.textContent = 'Tháng ' + m;
      if (m === now.getMonth() + 1) opt.selected = true;
      mSel.appendChild(opt);
    }
    for (let y = now.getFullYear() - 1; y <= now.getFullYear() + 2; y++) {
      const opt = document.createElement('option');
      opt.value = y;
      opt.textContent = 'Năm ' + y;
      if (y === now.getFullYear()) opt.selected = true;
      ySel.appendChild(opt);
    }
  }

  function showLoading(text) {
    document.getElementById('loadingText').textContent = text || 'Đang xử lý...';
    document.getElementById('loadingOverlay').classList.remove('hidden');
  }

  function hideLoading() {
    document.getElementById('loadingOverlay').classList.add('hidden');
  }

  function togglePasswordVisibility() {
    const passInput = document.getElementById('loginPass');
    const eyeIcon = document.getElementById('loginPassEye');
    if (passInput.type === 'password') {
      passInput.type = 'text';
      eyeIcon.className = 'fa-regular fa-eye-slash';
    } else {
      passInput.type = 'password';
      eyeIcon.className = 'fa-regular fa-eye';
    }
  }

  // =========================================================================
  // 1. ĐĂNG NHẬP, LƯU PHIÊN & THIẾT LẬP PHÂN QUYỀN RBAC CHUẨN XỨ ĐOÀN
  // =========================================================================
  function syncGlobalSessionHeaders(user) {
    if (user) {
      window.__bmbsSessionToken = user.sessionToken || '';
      window.__bmbsSessionUser = user.username || user.fullName || '';
    } else {
      window.__bmbsSessionToken = '';
      window.__bmbsSessionUser = '';
    }
  }

  function restoreSavedSession() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY_USER);
      if (raw) {
        const savedUser = JSON.parse(raw);
        if (savedUser && savedUser.fullName && savedUser.role) {
          currentUser = savedUser;
          syncGlobalSessionHeaders(currentUser);
          setupUserPermissionsUI();
          loadAppData();
        }
      }
    } catch (e) {}
  }

  function handleLogin() {
    const u = document.getElementById('loginUser').value.trim();
    const p = document.getElementById('loginPass').value.trim();
    if (!u || !p) {
      showToast('Vui lòng nhập Mã tài khoản / Họ tên và Mật khẩu!', 'warning');
      return;
    }
    showLoading('Đang xác thực tài khoản Ban Huynh Trưởng...');
    google.script.run
      .withSuccessHandler(res => {
        hideLoading();
        if (!res.success) {
          showToast(res.message, 'error');
          return;
        }
        currentUser = res.user;
        syncGlobalSessionHeaders(currentUser);
        if (document.getElementById('rememberMe').checked) {
          try { localStorage.setItem(STORAGE_KEY_USER, JSON.stringify(currentUser)); } catch (e) {}
        }
        showToast('Chào Trưởng ' + currentUser.fullName + '!', 'success');
        setupUserPermissionsUI();
        loadAppData();
      })
      .withFailureHandler(err => {
        hideLoading();
        showToast('Lỗi kết nối: ' + err.message, 'error');
      })
      .apiLogin(u, p);
  }

  function setupUserPermissionsUI() {
    document.getElementById('loginScreen').classList.add('hidden');
    document.getElementById('mainApp').classList.remove('hidden');
    document.getElementById('userFullName').textContent = currentUser.fullName;

    const headerAvatar = document.getElementById('headerLogo');
    if (headerAvatar) {
      headerAvatar.src = currentUser.avatarUrl || LOGO_URL;
    }

    let badgeLabel = currentUser.note || 'Dự Trưởng';
    if (currentUser.isAdmin) {
      badgeLabel = 'System Admin • Ban Điều Hành';
    } else if (currentUser.isClergy) {
      badgeLabel = 'Tuyên Úy / Trợ Úy Xứ Đoàn';
    } else if (currentUser.isBdh || currentUser.isSupervisor) {
      badgeLabel = 'Ban Điều Hành Xứ Đoàn';
    } else if (currentUser.role === 'THU_QUY' || currentUser.isTreasurer) {
      badgeLabel = 'Thư Ký - Thủ Quỹ (' + (currentUser.nganh || 'Toàn Đoàn') + ')';
    } else if (currentUser.role === 'TRUONG_NGANH') {
      badgeLabel = 'Ngành Trưởng ' + currentUser.nganh;
    } else if (currentUser.role === 'KY_LUAT') {
      badgeLabel = 'Ban Chuyên Cần & Kỷ Luật';
    } else if (currentUser.role === 'HT_DONG_HANH') {
      badgeLabel = 'Huynh Trưởng Đồng Hành • Ngành ' + (currentUser.nganh || 'Chung');
    } else {
      badgeLabel = `${currentUser.capBac || 'Dự Trưởng'} • ${currentUser.roleTitle || 'Trưởng'} (${currentUser.nganh || 'Chung'})`;
    }
    document.getElementById('userRoleBadge').textContent = badgeLabel;

    document.getElementById('phName').value = currentUser.fullName;
    if (['Chiên', 'Ấu', 'Thiếu', 'Nghĩa', 'Hiệp'].includes(currentUser.nganh)) {
      document.getElementById('phNganh').value = currentUser.nganh;
      document.getElementById('genTargetNganh').value = currentUser.nganh;
      document.getElementById('khshNganh').value = currentUser.nganh;
      document.getElementById('duesBranchSelect').value = currentUser.nganh;
    }

    const availCard = document.getElementById('mySelfAvailabilityCard');
    const quickAvailBtn = document.getElementById('btnQuickOpenAvailCust');
    const custAvailTabBtn = document.getElementById('tabBtnCustAvailability');
    if (currentUser.role === 'HT_DONG_HANH' || currentUser.isClergy) {
      document.getElementById('boxGuiPhanHoi').classList.add('hidden');
      if (availCard) availCard.classList.add('hidden');
      if (quickAvailBtn) quickAvailBtn.classList.add('hidden');
      if (custAvailTabBtn) custAvailTabBtn.classList.add('hidden');
    } else {
      document.getElementById('boxGuiPhanHoi').classList.remove('hidden');
      if (availCard) availCard.classList.remove('hidden');
      if (quickAvailBtn) quickAvailBtn.classList.remove('hidden');
      if (custAvailTabBtn) custAvailTabBtn.classList.remove('hidden');
    }

    // 1. Chuyên cần & Kỷ luật
    if (currentUser.canManageDiscipline) {
      document.getElementById('formKyLuatBox').classList.remove('hidden');
    } else {
      document.getElementById('formKyLuatBox').classList.add('hidden');
    }

    // 2. KHSH & Sa mạc
    if (currentUser.canManageKHSH) {
      document.getElementById('btnOpenKHSHForm').classList.remove('hidden');
      document.getElementById('khshNganh').disabled = (currentUser.role === 'TRUONG_NGANH' && !currentUser.isBdh && !currentUser.isAdmin);
    } else {
      document.getElementById('btnOpenKHSHForm').classList.add('hidden');
      document.getElementById('formKHSHBox').classList.add('hidden');
    }

    const btnTraining = document.getElementById('btnOpenTrainingModal');
    if (btnTraining) {
      if (currentUser.canManageTraining || currentUser.isAdmin || currentUser.isBdh) {
        btnTraining.classList.remove('hidden');
      } else {
        btnTraining.classList.add('hidden');
      }
    }

    // 3. Quỹ 5k
    const canAllScheduleBranches = Boolean(currentUser.isAdmin || currentUser.isBdh || currentUser.isSupervisor);
    const canManageTreasury = Boolean(
      currentUser.canManageTreasury ||
      currentUser.isAdmin ||
      currentUser.isBdh ||
      currentUser.isSupervisor ||
      currentUser.role === 'THU_QUY' ||
      currentUser.role === 'TRUONG_NGANH' ||
      normalizeText(currentUser.roleTitle || '').includes('thu quy') ||
      normalizeText(currentUser.roleTitle || '').includes('thu ky')
    );
    const canManageAllTreasuryBranches = Boolean(
      currentUser.canManageAllTreasuryBranches ||
      currentUser.isAdmin ||
      currentUser.isBdh ||
      currentUser.isSupervisor ||
      currentUser.role === 'THU_QUY' ||
      currentUser.isTreasurer ||
      currentUser.nganh === 'Tất cả'
    );
    currentUser.canManageTreasury = canManageTreasury;
    currentUser.canManageAllTreasuryBranches = canManageAllTreasuryBranches;

    const batchBox = document.getElementById('boxTreasurerBatchChecklist');
    if (batchBox) {
      if (canManageTreasury) {
        batchBox.classList.remove('hidden');
        const branchSel = document.getElementById('duesBranchSelect');
        if (branchSel) {
          branchSel.disabled = !canManageAllTreasuryBranches;
          if (!canManageAllTreasuryBranches && ['Chiên', 'Ấu', 'Thiếu', 'Nghĩa', 'Hiệp'].includes(currentUser.nganh)) {
            branchSel.value = currentUser.nganh;
          }
        }
      } else {
        batchBox.classList.add('hidden');
      }
    }

    const boxMergeDues = document.getElementById('boxAdminMergeDuesBtn');
    if (boxMergeDues) {
      if (currentUser.isAdmin) boxMergeDues.classList.remove('hidden');
      else boxMergeDues.classList.add('hidden');
    }

    // 4. Chia lịch & Backup
    if (currentUser.canManageSchedule) {
      document.getElementById('boxChiaLich').classList.remove('hidden');
      document.getElementById('genTargetNganh').disabled = !canAllScheduleBranches;
      if (canAllScheduleBranches) {
        document.getElementById('btnAdminChotLich').classList.remove('hidden');
        document.getElementById('genTargetNganh').value = 'Tất cả';
      } else {
        document.getElementById('btnAdminChotLich').classList.add('hidden');
      }
    } else {
      document.getElementById('boxChiaLich').classList.add('hidden');
    }

    if (currentUser.isAdmin || currentUser.isBdh || currentUser.isSupervisor) {
      document.getElementById('boxCapPhatTaiKhoan').classList.remove('hidden');
    } else {
      document.getElementById('boxCapPhatTaiKhoan').classList.add('hidden');
    }

    // 5. Super Admin Console, Reports, Văn bản & Phân quyền Tab
    const btnSuperAdmin = document.getElementById('btnMgmtTabSuperAdmin');
    if (btnSuperAdmin) {
      if (currentUser.isAdmin) btnSuperAdmin.classList.remove('hidden');
      else btnSuperAdmin.classList.add('hidden');
    }

    const btnPermissions = document.getElementById('btnMgmtTabPermissions');
    if (btnPermissions) {
      if (currentUser.isAdmin || currentUser.canManagePermissions) btnPermissions.classList.remove('hidden');
      else btnPermissions.classList.add('hidden');
    }

    const btnDocuments = document.getElementById('btnMgmtTabDocuments');
    if (btnDocuments) {
      if (currentUser.canManageDocuments || currentUser.isAdmin || currentUser.isBdh || currentUser.isSecretary || currentUser.isTreasurer || currentUser.role === 'TRUONG_NGANH') {
        btnDocuments.classList.remove('hidden');
      } else {
        btnDocuments.classList.add('hidden');
      }
    }

    const btnReports = document.getElementById('btnMgmtTabReports');
    if (btnReports) {
      if (currentUser.canViewUnitReports || currentUser.isAdmin || currentUser.isBdh || currentUser.isClergy || currentUser.isTreasurer || currentUser.role === 'TRUONG_NGANH') {
        btnReports.classList.remove('hidden');
      } else {
        btnReports.classList.add('hidden');
      }
    }
  }

  function handleLogout() {
    currentUser = null;
    syncGlobalSessionHeaders(null);
    userNotifications = [];
    unreadNotificationCount = 0;
    try { localStorage.removeItem(STORAGE_KEY_USER); } catch (e) {}
    document.getElementById('loginPass').value = '';
    document.getElementById('mainApp').classList.add('hidden');
    document.getElementById('loginScreen').classList.remove('hidden');
    showToast('Đã đăng xuất khỏi hệ thống.', 'info');
  }

  // =========================================================================
  // 2. ĐỒNG BỘ DỮ LIỆU & CHUYỂN TAB
  // =========================================================================
  function loadAppData() {
    showLoading('Đang đồng bộ dữ liệu Xứ Đoàn...');
    google.script.run
      .withSuccessHandler(data => {
        hideLoading();
        appData = data || appData;

        if (appData.startNganhDefault) {
          const stSel = document.getElementById('genStartNganh');
          if (stSel) stSel.value = appData.startNganhDefault;
        }
        const verEl = document.getElementById('dbVersionBadge');
        if (verEl) verEl.textContent = 'v' + (appData.dbVersion || '3.0.0');

        syncCurrentUserFromDanhSach();

        renderCommunionHub();
        populateKyLuatMembers();
        fillQuickMembersForKHSH();
        buildWeekSelectorTabs();
        renderMyUpcomingBanner();
        renderLich();
        populateKhshTuanFilter();
        renderKHSH();
        renderTrainingAndEvaluation();
        renderKyLuat();
        populateLeaveFormOptions();
        renderLeaveRequests();
        initBillingCycleOptions();
        renderQuyTab();
        renderThongKe();
        renderUnitReportsDashboard();
        renderSuperAdminConsole();
        renderCaNhan();
        populateMyQuickShiftsForPhanHoi();
        renderPhanHoi();
        updatePendingFeedbackBadge();

        refreshNotifications(false);
        if (window.BMBS_V4 && typeof window.BMBS_V4.onDataLoaded === 'function') {
          window.BMBS_V4.onDataLoaded(appData, currentUser);
        }
      })
      .withFailureHandler(err => {
        hideLoading();
        showToast('Lỗi tải dữ liệu: ' + err.message, 'error');
      })
      .apiGetAppData();
  }

  function syncCurrentUserFromDanhSach() {
    if (!currentUser) return;
    const masters = getDeduplicatedMasters();
    const myMaster = masters.find(m =>
      (currentUser.personId && m.personId === currentUser.personId) ||
      (currentUser.username && (m.linkedUsernames || []).includes(currentUser.username.toLowerCase())) ||
      normalizeSaintAndFullNameClient(m.canonicalName) === normalizeSaintAndFullNameClient(currentUser.fullName)
    );
    if (myMaster) {
      currentUser.personId = myMaster.personId;
      currentUser.fullName = myMaster.canonicalName;
      currentUser.linkedUsernames = myMaster.linkedUsernames || [];
      currentUser.avatarUrl = myMaster.avatarUrl || currentUser.avatarUrl || '';
      currentUser.phone = myMaster.phone || currentUser.phone || '';
      currentUser.email = myMaster.email || currentUser.email || '';
      currentUser.baptismalName = myMaster.baptismalName || currentUser.baptismalName || '';
      currentUser.feastDay = myMaster.feastDay || currentUser.feastDay || '';
      currentUser.birthDate = myMaster.birthDate || currentUser.birthDate || '';
      currentUser.promiseDate = myMaster.promiseDate || currentUser.promiseDate || '';
      currentUser.catechismClass = myMaster.catechismClass || currentUser.catechismClass || '';
      currentUser.activityStatus = myMaster.activityStatus || 'Đang phục vụ';
      currentUser.isExemptSystemAccount = Boolean(myMaster.isExemptSystemAccount);
      currentUser.roleTitle = myMaster.roleTitle || currentUser.roleTitle || 'Trưởng';
      currentUser.status = myMaster.status || 'Tốt';
      currentUser.diligenceScore = myMaster.diligenceScore !== undefined ? myMaster.diligenceScore : 90;
      currentUser.totalDuesPaid = myMaster.totalDuesPaid || 0;
      currentUser.gender = myMaster.gender || currentUser.gender || '';
      currentUser.address = myMaster.address || currentUser.address || '';
      currentUser.emergencyPhone = myMaster.emergencyPhone || currentUser.emergencyPhone || '';
      currentUser.emergencyContactName = myMaster.emergencyContactName || currentUser.emergencyContactName || '';
      currentUser.trainingLevel = myMaster.trainingLevel || currentUser.trainingLevel || '';
      currentUser.talents = myMaster.talents || currentUser.talents || '';
      currentUser.personalBio = myMaster.personalBio || currentUser.personalBio || '';
      if (appData.currentUserPermissions && typeof appData.currentUserPermissions === 'object') {
        Object.assign(currentUser, appData.currentUserPermissions);
        setupUserPermissionsUI();
      }

      const headerAvatar = document.getElementById('headerLogo');
      if (headerAvatar) headerAvatar.src = currentUser.avatarUrl || LOGO_URL;
      const userFullNameEl = document.getElementById('userFullName');
      if (userFullNameEl) userFullNameEl.textContent = currentUser.fullName;

      syncGlobalSessionHeaders(currentUser);
      try {
        if (localStorage.getItem(STORAGE_KEY_USER)) {
          localStorage.setItem(STORAGE_KEY_USER, JSON.stringify(currentUser));
        }
      } catch (e) {}
    }
  }

  function switchTab(tabName) {
    const allTabs = ['Lich', 'KHSH', 'KyLuat', 'Quy', 'ThongKe', 'CaNhan', 'PhanHoi'];
    allTabs.forEach(t => {
      const sec = document.getElementById('tab' + t);
      if (sec) sec.classList.add('hidden');
      const nav = document.getElementById('nav' + t);
      if (nav) {
        nav.className = 'nav-item flex flex-col items-center justify-center rounded-full text-slate-500 hover:text-slate-800 font-medium text-[10px] py-1.5 px-2.5 transition-all duration-200 relative';
      }
    });

    const targetSec = document.getElementById('tab' + tabName);
    if (targetSec) targetSec.classList.remove('hidden');

    const activeNav = document.getElementById('nav' + tabName);
    if (activeNav) {
      activeNav.className = 'nav-item flex flex-col items-center justify-center rounded-full bg-blue-600/12 text-blue-600 font-bold text-[10px] py-1.5 px-2.5 transition-all duration-200 relative shadow-[inset_0_1px_2px_rgba(255,255,255,0.8)]';
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function switchKhshSubTab(mode) {
    selectedKhshSubTab = mode;
    const pKhsh = document.getElementById('panelKhshMain');
    const pTrain = document.getElementById('panelTrainingEvaluation');
    const bKhsh = document.getElementById('btnSubTabKhsh');
    const bTrain = document.getElementById('btnSubTabTraining');
    if (mode === 'TRAINING') {
      pKhsh.classList.add('hidden');
      pTrain.classList.remove('hidden');
      bTrain.className = 'py-2 px-3 rounded-full text-xs font-bold bg-indigo-600 text-white shadow-2xs transition';
      bKhsh.className = 'py-2 px-3 rounded-full text-xs font-semibold text-slate-600 hover:text-slate-900 transition';
    } else {
      pTrain.classList.add('hidden');
      pKhsh.classList.remove('hidden');
      bKhsh.className = 'py-2 px-3 rounded-full text-xs font-bold bg-blue-600 text-white shadow-2xs transition';
      bTrain.className = 'py-2 px-3 rounded-full text-xs font-semibold text-slate-600 hover:text-slate-900 transition';
    }
  }

  function switchDisciplineSubTab(mode) {
    selectedDisciplineSubTab = mode;
    const pDisc = document.getElementById('panelDisciplineMain');
    const pLeave = document.getElementById('panelLeaveRequests');
    const bDisc = document.getElementById('btnSubTabDiscipline');
    const bLeave = document.getElementById('btnSubTabLeave');
    if (mode === 'LEAVE') {
      pDisc.classList.add('hidden');
      pLeave.classList.remove('hidden');
      bLeave.className = 'py-2 px-3 rounded-full text-xs font-bold bg-blue-600 text-white shadow-2xs transition relative';
      bDisc.className = 'py-2 px-3 rounded-full text-xs font-semibold text-slate-600 hover:text-slate-900 transition';
    } else {
      pLeave.classList.add('hidden');
      pDisc.classList.remove('hidden');
      bDisc.className = 'py-2 px-3 rounded-full text-xs font-bold bg-slate-900 text-white shadow-2xs transition';
      bLeave.className = 'py-2 px-3 rounded-full text-xs font-semibold text-slate-600 hover:text-slate-900 transition relative';
    }
  }

  function switchMgmtSubTab(mode) {
    selectedMgmtSubTab = mode;
    const panels = {
      ROSTER: 'mgmtPanelRoster',
      SCHEDULE: 'mgmtPanelSchedule',
      DOCUMENTS: 'mgmtPanelDocuments',
      REPORTS: 'mgmtPanelReports',
      PERMISSIONS: 'mgmtPanelPermissions',
      SUPER_ADMIN: 'mgmtPanelSuperAdmin'
    };
    const btns = {
      ROSTER: 'btnMgmtTabRoster',
      SCHEDULE: 'btnMgmtTabSchedule',
      DOCUMENTS: 'btnMgmtTabDocuments',
      REPORTS: 'btnMgmtTabReports',
      PERMISSIONS: 'btnMgmtTabPermissions',
      SUPER_ADMIN: 'btnMgmtTabSuperAdmin'
    };
    Object.keys(panels).forEach(k => {
      const p = document.getElementById(panels[k]);
      const b = document.getElementById(btns[k]);
      if (p) {
        if (k === mode) p.classList.remove('hidden');
        else p.classList.add('hidden');
      }
      if (b) {
        if (k === mode) {
          b.className = `px-3 py-1.5 rounded-full text-[11px] font-bold ${k === 'SUPER_ADMIN' ? 'bg-purple-600 text-white' : 'bg-blue-600 text-white'} shrink-0 transition`;
        } else {
          b.className = `px-3 py-1.5 rounded-full text-[11px] font-semibold ${k === 'SUPER_ADMIN' ? 'text-purple-700' : 'text-slate-600'} shrink-0 transition`;
        }
      }
    });
    if (window.BMBS_V4 && typeof window.BMBS_V4.onMgmtSubTabChanged === 'function') {
      window.BMBS_V4.onMgmtSubTabChanged(mode);
    }
  }

  function updatePendingFeedbackBadge() {
    const badge = document.getElementById('badgePendingPhanHoi');
    if (!badge || !currentUser) return;
    const pendingLeaves = (appData.leaveRequests || []).filter(lr => {
      const isPendingSubForMe = lr.substituteStatus === 'PENDING_SUB' && isCurrentUserPerson(lr.substituteName, lr.substitutePersonId);
      const isPendingApproval = lr.approverStatus === 'PENDING' && (currentUser.isAdmin || currentUser.isBdh || (currentUser.role === 'TRUONG_NGANH' && lr.branch === currentUser.nganh));
      return isPendingSubForMe || isPendingApproval;
    }).length;
    const pendingPh = (appData.phanHoi || []).filter(item => {
      if (item.trangThai === 'Đã xử lý') return false;
      if (!currentUser.canManageSchedule && !currentUser.isAdmin) return false;
      if (currentUser.role === 'TRUONG_NGANH' && !currentUser.isBdh && item.nganh !== currentUser.nganh) return false;
      return true;
    }).length;

    const total = pendingLeaves + pendingPh;
    if (total > 0) {
      badge.textContent = String(total);
      badge.classList.remove('hidden');
    } else {
      badge.classList.add('hidden');
    }
  }

  // =========================================================================
  // 2B. TRUNG TÂM THÔNG BÁO IN-APP (BELL) & BẢNG TIN HIỆP THÔNG
  // =========================================================================
  function refreshNotifications(showToastFeedback) {
    if (!currentUser) return;
    const identifier = currentUser.personId || currentUser.username || currentUser.fullName;

    google.script.run
      .withSuccessHandler(res => {
        if (res && res.success) {
          userNotifications = res.notifications || [];
          unreadNotificationCount = Number(res.unreadCount || 0);
          updateNotificationBellBadge();
          renderNotificationCenter();
          if (showToastFeedback) showToast('Đã cập nhật Trung tâm Thông báo!', 'info');
        }
      })
      .withFailureHandler(err => {
        if (showToastFeedback) showToast('Không thể tải thông báo: ' + err.message, 'error');
      })
      .apiGetThongBao(identifier);
  }

  function updateNotificationBellBadge() {
    const badge = document.getElementById('badgeUnreadThongBao');
    const subtitle = document.getElementById('notifCenterSubtitle');
    if (!badge) return;

    const unread = userNotifications.filter(n => n.status === 'Unread').length;
    unreadNotificationCount = unread;

    if (unread > 0) {
      badge.textContent = unread > 99 ? '99+' : String(unread);
      badge.classList.remove('hidden');
    } else {
      badge.classList.add('hidden');
    }

    if (subtitle) {
      subtitle.textContent = unread > 0
        ? `Bạn có ${unread} thông báo chưa đọc (đã gộp theo Person_ID)`
        : `Tất cả ${userNotifications.length} thông báo đã được đọc`;
    }
  }

  function openNotificationCenter() {
    const modal = document.getElementById('notificationCenterModal');
    if (!modal) return;
    modal.classList.remove('hidden');
    renderNotificationCenter();
    refreshNotifications(false);
  }

  function closeNotificationCenter() {
    const modal = document.getElementById('notificationCenterModal');
    if (modal) modal.classList.add('hidden');
  }

  function setNotificationFilter(mode) {
    notificationFilterMode = mode || 'ALL';
    const btnAll = document.getElementById('btnNotifFilterAll');
    const btnUnread = document.getElementById('btnNotifFilterUnread');
    if (btnAll && btnUnread) {
      if (notificationFilterMode === 'UNREAD') {
        btnUnread.className = 'px-3 py-1 rounded-full text-[11px] font-bold bg-slate-900 text-white transition';
        btnAll.className = 'px-3 py-1 rounded-full text-[11px] font-semibold text-slate-600 hover:text-slate-900 transition';
      } else {
        btnAll.className = 'px-3 py-1 rounded-full text-[11px] font-bold bg-slate-900 text-white transition';
        btnUnread.className = 'px-3 py-1 rounded-full text-[11px] font-semibold text-slate-600 hover:text-slate-900 transition';
      }
    }
    renderNotificationCenter();
  }

  function getNotificationCategoryMeta(title) {
    const t = normalizeText(title);
    if (t.includes('chuyen can') || t.includes('ky luat') || t.includes('hoan tra')) {
      return { icon: 'fa-shield-halved', iconBg: 'bg-amber-500 text-white', tag: 'Chuyên Cần & Phụng Sự' };
    }
    if (t.includes('quy 5k')) {
      return { icon: 'fa-coins', iconBg: 'bg-emerald-600 text-white', tag: 'Quỹ 5k Xứ Đoàn' };
    }
    if (t.includes('don') || t.includes('nhan thay') || t.includes('doi ca')) {
      return { icon: 'fa-file-signature', iconBg: 'bg-purple-600 text-white', tag: 'Đơn Phép & Đổi Trực' };
    }
    if (t.includes('lich truc') || t.includes('chot lich') || t.includes('phan cong')) {
      return { icon: 'fa-calendar-check', iconBg: 'bg-blue-600 text-white', tag: 'Lịch Trực Tuần' };
    }
    return { icon: 'fa-bell', iconBg: 'bg-indigo-600 text-white', tag: 'Bảng Tin Xứ Đoàn' };
  }

  function renderNotificationCenter() {
    const container = document.getElementById('notificationStackContainer');
    if (!container) return;

    const filtered = userNotifications.filter(n => notificationFilterMode === 'UNREAD' ? n.status === 'Unread' : true);
    if (filtered.length === 0) {
      container.innerHTML = `
        <div class="bg-white/55 backdrop-blur-xl p-8 rounded-3xl border border-white/50 text-center space-y-2 my-2">
          <div class="w-12 h-12 rounded-full bg-indigo-500/10 text-indigo-500 flex items-center justify-center mx-auto text-lg">
            <i class="fa-regular fa-bell-slash"></i>
          </div>
          <p class="text-xs font-bold text-slate-700">Chưa có thông báo nào</p>
        </div>
      `;
      return;
    }

    container.innerHTML = filtered.map(item => {
      const isUnread = item.status === 'Unread';
      const meta = getNotificationCategoryMeta(item.title);
      return `
        <div onclick="handleClickNotificationCard('${escapeHtml(item.notificationId)}')" class="ios-notif-card cursor-pointer p-3.5 rounded-3xl border transition relative ${isUnread ? 'bg-white/85 border-blue-300/80 shadow-[0_10px_28px_rgba(37,99,235,0.10)]' : 'bg-white/55 border-white/50 opacity-85 hover:opacity-100'}">
          <div class="flex items-start justify-between gap-2.5">
            <div class="flex items-center gap-2 min-w-0">
              <div class="w-7 h-7 rounded-xl ${meta.iconBg} flex items-center justify-center text-xs shrink-0 shadow-2xs">
                <i class="fa-solid ${meta.icon}"></i>
              </div>
              <div class="min-w-0">
                <div class="flex items-center gap-1.5">
                  <span class="text-[10px] font-extrabold uppercase tracking-wider text-slate-500">${escapeHtml(meta.tag)}</span>
                  ${isUnread ? `<span class="w-2 h-2 rounded-full bg-blue-600 inline-block animate-pulse"></span>` : ''}
                </div>
                <p class="text-[10px] text-slate-400 font-medium">${escapeHtml(item.timestamp)}</p>
              </div>
            </div>
            <span class="text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 ${isUnread ? 'bg-blue-600 text-white' : 'bg-slate-200/70 text-slate-600'}">
              ${isUnread ? 'Mới' : 'Đã đọc'}
            </span>
          </div>
          <h4 class="text-xs font-extrabold text-slate-900 mt-2 leading-snug">${escapeHtml(item.title)}</h4>
          <div class="text-[11px] text-slate-600 mt-1 leading-relaxed pre-line bg-white/50 p-2.5 rounded-2xl border border-white/60">${escapeHtml(item.content)}</div>
        </div>
      `;
    }).join('');
  }

  function handleClickNotificationCard(notificationId) {
    if (!notificationId) return;
    const target = userNotifications.find(n => n.notificationId === notificationId);
    if (!target || target.status === 'Read') return;
    target.status = 'Read';
    updateNotificationBellBadge();
    renderNotificationCenter();
    const identifier = currentUser ? (currentUser.personId || currentUser.username || currentUser.fullName) : '';
    google.script.run.apiMarkThongBaoRead(notificationId, identifier);
  }

  function handleMarkAllNotificationsRead() {
    const unreadItems = userNotifications.filter(n => n.status === 'Unread');
    if (unreadItems.length === 0) {
      showToast('Tất cả thông báo đều đã được đọc!', 'info');
      return;
    }
    unreadItems.forEach(n => { n.status = 'Read'; });
    updateNotificationBellBadge();
    renderNotificationCenter();
    const identifier = currentUser ? (currentUser.personId || currentUser.username || currentUser.fullName) : '';
    google.script.run
      .withSuccessHandler(res => showToast(res && res.message ? res.message : 'Đã đọc tất cả thông báo!', 'success'))
      .apiMarkThongBaoRead('ALL', identifier);
  }

  // Widget Hiệp Thông (Lễ Bổn Mạng / Sinh nhật & Bảng tin Xứ Đoàn)
  function renderCommunionHub() {
    const el = document.getElementById('communionHubWidget');
    if (!el || !currentUser) return;

    const feasts = appData.upcomingFeasts || [];
    const anns = (appData.announcements || []).filter(
      a => a.targetBranch === 'Tất cả' || a.targetBranch === currentUser.nganh || currentUser.isAdmin || currentUser.isBdh
    );
    const canPost = currentUser.canPostAnnouncement || currentUser.isAdmin || currentUser.isBdh || currentUser.isClergy || currentUser.role === 'TRUONG_NGANH';

    const feastChips = feasts.slice(0, 6).map(f => `
      <div class="px-3 py-1.5 rounded-2xl bg-white/75 border border-amber-200/70 shrink-0 flex items-center gap-2">
        <span class="text-xs">${f.type === 'BON_MANG' ? '🕊️' : '🎂'}</span>
        <div>
          <p class="text-[11px] font-bold text-slate-800">${escapeHtml(f.name)}</p>
          <p class="text-[9px] font-semibold text-amber-700">${f.type === 'BON_MANG' ? 'Lễ Bổn Mạng' : 'Sinh nhật'} • ${escapeHtml(f.dateStr)} (${f.daysLeft === 0 ? 'Hôm nay!' : `còn ${f.daysLeft} ngày`})</p>
        </div>
      </div>
    `).join('');

    const sortedAnns = [...anns].sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0));
    const myPid = currentUser.personId || getPersonKey(currentUser.fullName);

    const annCards = sortedAnns.slice(0, 3).map(a => {
      const hasRead = (a.readByPersonIds || []).includes(myPid);
      return `
        <div class="p-3 rounded-2xl bg-white/70 border ${a.pinned ? 'border-blue-300/80' : 'border-white/60'} space-y-1">
          <div class="flex items-center justify-between gap-2">
            <span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-500/15 text-indigo-800">${a.pinned ? '📌 ' : ''}${escapeHtml(a.category)} • ${escapeHtml(a.targetBranch)}</span>
            <span class="text-[10px] text-slate-400">${escapeHtml(a.createdAt)}</span>
          </div>
          <h5 class="text-xs font-extrabold text-slate-900">${escapeHtml(a.title)}</h5>
          <p class="text-[11px] text-slate-600 pre-line leading-relaxed">${escapeHtml(a.content)}</p>
          <div class="flex items-center justify-between pt-1">
            <span class="text-[10px] text-slate-400">Đăng bởi: <b>${escapeHtml(a.authorName)}</b> • ${(a.readByPersonIds || []).length} Trưởng đã đọc</span>
            ${!hasRead ? `
              <button type="button" onclick="handleAckAnnouncement(${a.rowIndex})" class="px-2.5 py-0.5 rounded-full bg-blue-600 text-white text-[10px] font-bold">
                ✓ Xác nhận Đã đọc
              </button>
            ` : `<span class="text-[10px] font-bold text-emerald-700">✓ Đã đọc</span>`}
          </div>
        </div>
      `;
    }).join('');

    if (!feasts.length && !sortedAnns.length && !canPost) {
      el.innerHTML = '';
      return;
    }

    el.innerHTML = `
      <div class="bg-white/65 backdrop-blur-2xl p-3.5 rounded-3xl border border-white/45 shadow-2xs space-y-2.5">
        <div class="flex items-center justify-between">
          <div>
            <h4 class="text-xs font-extrabold text-slate-900 flex items-center gap-1.5">
              <i class="fa-solid fa-church text-indigo-600"></i> Hiệp Thông Ban Huynh Trưởng
            </h4>
            <p class="text-[10px] text-slate-500">${escapeHtml(appData.systemConfig?.CURRENT_TERM || 'Xứ Đoàn Lòng Chúa Thương Xót')}</p>
          </div>
          ${canPost ? `
            <button type="button" onclick="openAnnouncementModal()" class="px-2.5 py-1 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white text-[10px] font-bold transition">
              + Đăng tin
            </button>
          ` : ''}
        </div>
        ${feasts.length > 0 ? `
          <div class="flex gap-2 overflow-x-auto no-scrollbar pb-0.5">
            ${feastChips}
          </div>
        ` : ''}
        ${annCards ? `<div class="space-y-2">${annCards}</div>` : ''}
      </div>
    `;
  }

  function openAnnouncementModal() {
    document.getElementById('annTitleInput').value = '';
    document.getElementById('annContentInput').value = '';
    document.getElementById('announcementModal').classList.remove('hidden');
  }

  function closeAnnouncementModal() {
    document.getElementById('announcementModal').classList.add('hidden');
  }

  function handlePostAnnouncement() {
    const title = document.getElementById('annTitleInput').value.trim();
    const content = document.getElementById('annContentInput').value.trim();
    const category = document.getElementById('annCategorySelect').value;
    const targetBranch = document.getElementById('annTargetBranchSelect').value;
    const pinned = document.getElementById('annPinnedCheck').checked;
    const sendBell = document.getElementById('annSendBellCheck').checked;
    const sendEmail = document.getElementById('annSendEmailCheck').checked;

    if (!title || !content) {
      showToast('Vui lòng nhập Tiêu đề và Nội dung!', 'warning');
      return;
    }
    showLoading('Đang đăng Bảng tin Hiệp thông...');
    google.script.run
      .withSuccessHandler(res => {
        hideLoading();
        showToast(res.message, res.success ? 'success' : 'error');
        if (res.success) {
          closeAnnouncementModal();
          loadAppData();
        }
      })
      .withFailureHandler(err => {
        hideLoading();
        showToast('Lỗi: ' + err.message, 'error');
      })
      .apiDangThongBaoDoan({
        authorName: currentUser.fullName,
        title,
        content,
        category,
        targetBranch,
        pinned,
        sendBell,
        sendEmail
      });
  }

  function handleAckAnnouncement(rowIndex) {
    const id = currentUser.personId || currentUser.fullName;
    google.script.run
      .withSuccessHandler(() => loadAppData())
      .apiXacNhanDaDocThongBaoDoan(rowIndex, id);
  }

  // =========================================================================
  // 3. GIAO DIỆN LỊCH TRỰC, ĐIỂM DANH CA TRỰC, XUẤT ẢNH PNG & COPY ZALO
  // =========================================================================
  function getNganhTheme(nganh) {
    if (nganh === 'Chiên') return { badge: 'bg-pink-500/15 text-pink-800 border-pink-300/60', cardBorder: 'border-pink-200/70', headerBg: 'bg-pink-500/10 text-pink-900', banner: 'from-pink-600 to-rose-500' };
    if (nganh === 'Ấu') return { badge: 'bg-emerald-500/15 text-emerald-800 border-emerald-300/60', cardBorder: 'border-emerald-200/70', headerBg: 'bg-emerald-500/10 text-emerald-900', banner: 'from-emerald-600 to-teal-500' };
    if (nganh === 'Thiếu') return { badge: 'bg-blue-500/15 text-blue-800 border-blue-300/60', cardBorder: 'border-blue-200/70', headerBg: 'bg-blue-500/10 text-blue-900', banner: 'from-blue-600 to-indigo-500' };
    if (nganh === 'Hiệp') return { badge: 'bg-violet-500/15 text-violet-800 border-violet-300/60', cardBorder: 'border-violet-200/70', headerBg: 'bg-violet-500/10 text-violet-900', banner: 'from-violet-600 to-purple-500' };
    return { badge: 'bg-amber-500/15 text-amber-800 border-amber-300/60', cardBorder: 'border-amber-200/70', headerBg: 'bg-amber-500/10 text-amber-900', banner: 'from-amber-500 to-orange-500' };
  }

  function renderMyUpcomingBanner() {
    const el = document.getElementById('myUpcomingBanner');
    if (!currentUser || !el) return;
    const myShifts = (appData.lich || []).filter(item => isCurrentUserPerson(item.nguoi, item.personId));
    if (myShifts.length === 0) {
      el.innerHTML = '';
      return;
    }
    const nextShift = myShifts[0];
    el.innerHTML = `
      <div class="bg-white/65 backdrop-blur-2xl p-3.5 rounded-3xl border border-white/60 shadow-[0_12px_32px_rgba(37,99,235,0.08)] flex items-center justify-between gap-2">
        <div class="flex items-center gap-2.5 min-w-0">
          <div class="w-10 h-10 rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white flex flex-col items-center justify-center shrink-0 font-extrabold text-xs shadow-sm">
            <span>${myShifts.length}</span>
            <span class="text-[8px] font-medium uppercase">Ca</span>
          </div>
          <div class="min-w-0">
            <p class="text-xs font-extrabold text-slate-800 truncate">Trưởng có ${myShifts.length} ca trực trong lịch này</p>
            <p class="text-[11px] text-slate-500 truncate">Gần nhất: <b class="text-blue-600">${escapeHtml(nextShift.thu)} (${escapeHtml(nextShift.ngayStr)})</b> • ${escapeHtml(nextShift.congViec)}</p>
          </div>
        </div>
        <button onclick="toggleMyScheduleOnly()" class="px-3 py-1.5 rounded-full bg-blue-500/15 hover:bg-blue-500/25 text-blue-700 text-[11px] font-bold shrink-0 transition">
          ${filterMyScheduleOnly ? 'Xem tất cả' : 'Xem ngay'}
        </button>
      </div>
    `;
  }

  function buildWeekSelectorTabs() {
    const container = document.getElementById('weekTabsContainer');
    const lich = appData.lich || [];
    const weekMap = {};
    lich.forEach(item => {
      if (!weekMap[item.tuan]) weekMap[item.tuan] = { tuan: item.tuan, nganh: item.nganh, start: item.ngayStr, end: item.ngayStr };
      else weekMap[item.tuan].end = item.ngayStr;
    });
    const weeks = Object.values(weekMap);
    if (weeks.length === 0) {
      container.innerHTML = '';
      return;
    }
    if (selectedWeekTab !== 'ALL' && !weekMap[selectedWeekTab]) selectedWeekTab = 'ALL';

    let html = `
      <button onclick="selectWeekTab('ALL')" class="px-3.5 py-2 rounded-2xl text-xs font-bold shrink-0 border transition ${selectedWeekTab === 'ALL' ? 'bg-slate-900 text-white border-slate-900 shadow-sm' : 'bg-white/55 text-slate-600 border-white/60 hover:bg-white/80'}">
        Cả tháng (${lich.length})
      </button>
    `;
    weeks.forEach(w => {
      const isSelected = selectedWeekTab === w.tuan;
      html += `
        <button onclick="selectWeekTab('${escapeHtml(w.tuan)}')" class="px-3.5 py-1.5 rounded-2xl text-left shrink-0 border transition ${isSelected ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white border-blue-500 shadow-sm' : 'bg-white/55 text-slate-700 border-white/60 hover:bg-white/80'}">
          <div class="text-xs font-bold">${escapeHtml(w.tuan)} • ${escapeHtml(w.nganh)}</div>
          <div class="text-[10px] ${isSelected ? 'text-blue-100' : 'text-slate-400'}">${escapeHtml(w.start.slice(0, 5))} ➔ ${escapeHtml(w.end.slice(0, 5))}</div>
        </button>
      `;
    });
    container.innerHTML = html;
  }

  function selectWeekTab(tuan) {
    selectedWeekTab = tuan;
    buildWeekSelectorTabs();
    renderLich();
  }

  function toggleMyScheduleOnly() {
    filterMyScheduleOnly = !filterMyScheduleOnly;
    const btn = document.getElementById('btnMySchedule');
    btn.className = filterMyScheduleOnly
      ? 'text-[11px] font-bold px-3 py-1 rounded-full bg-blue-600 text-white shadow-2xs transition'
      : 'text-[11px] font-semibold px-3 py-1 rounded-full bg-white/75 border border-white/60 text-slate-600 transition';
    renderMyUpcomingBanner();
    renderLich();
  }

  function getFilteredSchedule() {
    const keyword = normalizeText(document.getElementById('searchName').value);
    return (appData.lich || []).filter(item => {
      if (selectedWeekTab !== 'ALL' && item.tuan !== selectedWeekTab) return false;
      if (filterMyScheduleOnly && !isCurrentUserPerson(item.nguoi, item.personId)) return false;
      if (keyword) {
        const matchName = normalizeText(item.nguoi).includes(keyword);
        const matchJob = normalizeText(item.congViec).includes(keyword);
        const matchDate = item.ngayStr.toLowerCase().includes(keyword);
        if (!matchName && !matchJob && !matchDate) return false;
      }
      return true;
    });
  }

  function renderLich() {
    const container = document.getElementById('lichContainer');
    const banner = document.getElementById('weekSummaryBanner');
    const searchVal = document.getElementById('searchName').value;
    const clearBtn = document.getElementById('clearSearchBtn');
    if (clearBtn) {
      if (searchVal) clearBtn.classList.remove('hidden');
      else clearBtn.classList.add('hidden');
    }

    const filtered = getFilteredSchedule();
    if (filtered.length === 0) {
      banner.innerHTML = '';
      container.innerHTML = `
        <div class="bg-white/60 backdrop-blur-2xl p-8 rounded-3xl border border-white/50 text-center space-y-2">
          <i class="fa-regular fa-calendar-xmark text-2xl text-slate-300"></i>
          <p class="text-xs font-medium text-slate-400">Không tìm thấy ca trực nào phù hợp bộ lọc.</p>
        </div>
      `;
      return;
    }

    const masterMap = {};
    getDeduplicatedMasters().forEach(m => { masterMap[m.personId] = m; });

    if (selectedWeekTab !== 'ALL') {
      const sample = filtered[0];
      const last = filtered[filtered.length - 1];
      const theme = getNganhTheme(sample.nganh);
      banner.innerHTML = `
        <div class="bg-gradient-to-r ${theme.banner} text-white p-4 rounded-3xl shadow-[0_12px_28px_rgba(37,99,235,0.16)] flex items-center justify-between">
          <div>
            <p class="text-[10px] uppercase tracking-wider font-semibold opacity-90">${escapeHtml(sample.tuan)} (${escapeHtml(sample.ngayStr)} ➔ ${escapeHtml(last.ngayStr)})</p>
            <h4 class="text-sm font-extrabold mt-0.5">Phân Đoàn Trực: Ngành ${escapeHtml(sample.nganh)}</h4>
          </div>
          <span class="text-xs font-bold bg-white/20 backdrop-blur-md px-3 py-1 rounded-full border border-white/25">${filtered.length} nhiệm vụ</span>
        </div>
      `;
    } else {
      banner.innerHTML = '';
    }

    const now = new Date();
    const todayStr = `${String(now.getDate()).padStart(2, '0')}/${String(now.getMonth() + 1).padStart(2, '0')}/${now.getFullYear()}`;

    const dayGroups = [];
    const dayMap = {};
    filtered.forEach(item => {
      const key = item.tuan + '_' + item.ngayStr;
      if (!dayMap[key]) {
        dayMap[key] = { tuan: item.tuan, nganh: item.nganh, ngayStr: item.ngayStr, thu: item.thu, tasks: [] };
        dayGroups.push(dayMap[key]);
      }
      dayMap[key].tasks.push(item);
    });

    container.innerHTML = dayGroups.map(group => {
      const isCN = group.thu === 'CN';
      const isToday = group.ngayStr === todayStr;
      const theme = getNganhTheme(group.nganh);
      const thuLabel = isCN ? 'CHÚA NHẬT' : `Thứ ${group.thu.replace('T', '')}`;
      const canEditGroup = currentUser && (currentUser.isAdmin || currentUser.isBdh || currentUser.isSupervisor || (currentUser.role === 'TRUONG_NGANH' && currentUser.nganh === group.nganh));
      const canRollCall = currentUser && (canEditGroup || currentUser.canManageDiscipline);

      const tasksHtml = group.tasks.map(t => {
        const isMe = isCurrentUserPerson(t.nguoi, t.personId);
        const mInfo = masterMap[t.personId || getPersonKey(t.nguoi)];
        const roleTag = mInfo && mInfo.roleTitle && mInfo.roleTitle !== 'Dự trưởng' ? mInfo.roleTitle : '';
        const iconJob = t.congViec.toLowerCase().includes('còi') ? 'fa-bullhorn text-amber-600' :
                        t.congViec.toLowerCase().includes('mic') ? 'fa-microphone-lines text-blue-600' :
                        t.congViec.toLowerCase().includes('cầm cờ') ? 'fa-flag text-rose-600' : 'fa-shield-heart text-emerald-600';
        const attBadge = t.attendanceStatus && t.attendanceStatus !== 'Chờ trực'
          ? `<span class="text-[9px] px-2 py-0.5 rounded-full font-bold ${t.attendanceStatus === 'Đúng giờ' ? 'bg-emerald-500/15 text-emerald-700' : 'bg-rose-500/15 text-rose-700'}">${escapeHtml(t.attendanceStatus)}</span>`
          : '';

        return `
          <div class="py-2.5 px-3.5 flex items-center justify-between gap-2 ${isMe ? 'bg-blue-500/10' : 'hover:bg-white/60'} transition">
            <div class="min-w-0 flex-1">
              <div class="flex items-center gap-1.5 flex-wrap">
                <i class="fa-solid ${iconJob} text-[11px]"></i>
                <span class="text-xs font-semibold text-slate-700">${escapeHtml(t.congViec)}</span>
                ${t.suat > 1 ? `<span class="text-[10px] text-slate-400 font-medium">(Suất ${t.suat})</span>` : ''}
                ${attBadge}
              </div>
              <div class="mt-0.5 flex items-center gap-1.5 flex-wrap">
                <span class="text-xs font-bold ${isMe ? 'text-blue-700 underline' : 'text-slate-900'}">${escapeHtml(t.nguoi)}</span>
                ${isMe ? `<span class="text-[9px] bg-blue-600 text-white px-2 py-0.5 rounded-full font-bold">Ca của bạn</span>` : ''}
                ${roleTag ? `<span class="text-[9px] bg-purple-500/10 text-purple-700 px-2 py-0.5 rounded-full font-semibold">${escapeHtml(roleTag)}</span>` : ''}
              </div>
            </div>
            <div class="flex items-center gap-1 shrink-0">
              ${isMe && currentUser.canSubmitShiftSwap ? `
                <button onclick="quickOpenLeaveForShift(${t.rowIndex}, '${escapeHtml(t.ngayStr)}', '${escapeHtml(t.congViec)}')" class="px-2 py-1 rounded-full bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 text-[10px] font-semibold transition">
                  Xin đổi/Phép
                </button>
              ` : ''}
              ${canRollCall ? `
                <select onchange="handleQuickShiftRollCall(${t.rowIndex}, this.value)" class="text-[10px] font-semibold bg-white/80 border border-white/60 px-1.5 py-1 rounded-full text-slate-700" title="Điểm danh nhanh ca trực">
                  <option value="">Điểm danh</option>
                  <option value="Đúng giờ">✓ Đúng giờ</option>
                  <option value="Đi trễ">⏰ Đi trễ (-5đ)</option>
                  <option value="Vắng không phép">✗ Vắng (-10đ)</option>
                </select>
              ` : ''}
              ${canEditGroup ? `
                <button onclick="openEditModal(${t.rowIndex}, '${escapeHtml(t.nganh)}', '${escapeHtml(t.ngayStr)}', '${escapeHtml(t.congViec)}', '${escapeHtml(t.nguoi)}', '')" class="px-2.5 py-1 rounded-full bg-white/80 hover:bg-blue-50 text-blue-600 border border-white/60 text-[11px] font-semibold transition">
                  Đổi
                </button>
              ` : ''}
            </div>
          </div>
        `;
      }).join('<div class="border-t border-white/50"></div>');

      return `
        <div class="bg-white/65 backdrop-blur-2xl rounded-3xl border ${isCN ? 'border-2 border-blue-400/80 shadow-[0_12px_32px_rgba(37,99,235,0.10)]' : 'border-white/50 shadow-[0_8px_28px_rgb(0,0,0,0.04)]'} overflow-hidden">
          <div class="px-3.5 py-2.5 ${isCN ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white' : theme.headerBg} flex items-center justify-between">
            <div class="flex items-center gap-1.5">
              <span class="text-xs font-extrabold">${thuLabel} • ${escapeHtml(group.ngayStr)}</span>
              ${isToday ? `<span class="text-[9px] bg-rose-500 text-white px-2 py-0.5 rounded-full font-extrabold uppercase">Hôm nay</span>` : ''}
            </div>
            <span class="text-[10px] font-bold px-2.5 py-0.5 rounded-full border ${isCN ? 'bg-white/95 text-blue-700 border-white' : theme.badge}">
              ${escapeHtml(group.tuan)} • Ngành ${escapeHtml(group.nganh)}
            </span>
          </div>
          <div class="divide-y divide-white/50">${tasksHtml}</div>
        </div>
      `;
    }).join('');
  }

  function handleQuickShiftRollCall(rowIndex, attendanceStatus) {
    if (!attendanceStatus) return;
    showLoading('Đang điểm danh ca trực & đồng bộ Chuyên Cần...');
    google.script.run
      .withSuccessHandler(res => {
        hideLoading();
        showToast(res.message, res.success ? 'success' : 'error');
        if (res.success) loadAppData();
      })
      .withFailureHandler(err => {
        hideLoading();
        showToast('Lỗi: ' + err.message, 'error');
      })
      .apiDiemDanhCaTruc({ rowIndex, attendanceStatus, callerName: currentUser.fullName });
  }

  function quickOpenLeaveForShift(rowIndex, ngayStr, congViec) {
    switchTab('KyLuat');
    switchDisciplineSubTab('LEAVE');
    document.getElementById('lrRequestType').value = 'Đổi ca trực / Nhờ dạy thay';
    document.getElementById('lrSessionSlot').value = `${congViec} (${ngayStr})`;
    const parts = ngayStr.split('/');
    if (parts.length === 3) {
      document.getElementById('lrTargetDate').value = `${parts[2]}-${parts[1]}-${parts[0]}`;
    }
    const shiftSel = document.getElementById('lrMyShiftSelect');
    if (shiftSel) shiftSel.value = String(rowIndex);
    showToast('Đã chọn sẵn ca trực. Chọn Trưởng nhận thay và nhập lý do nhé!', 'info');
  }

  function copyScheduleToClipboard() {
    const filtered = getFilteredSchedule();
    if (filtered.length === 0) {
      showToast('Không có dữ liệu lịch để sao chép!', 'warning');
      return;
    }
    const titleScope = selectedWeekTab === 'ALL' ? 'CẢ THÁNG' : `${selectedWeekTab.toUpperCase()} (NGÀNH ${filtered[0].nganh.toUpperCase()})`;
    const lines = [`LỊCH TRỰC BAN HUYNH TRƯỞNG GX BẾN SIÊU - ${titleScope}`, `────────────────────`];
    const byDay = {};
    filtered.forEach(item => {
      const k = `${item.thu} (${item.ngayStr}) - ${item.tuan} [Ngành ${item.nganh}]`;
      if (!byDay[k]) byDay[k] = [];
      byDay[k].push(`  • ${item.congViec}${item.suat > 1 ? ` (Suất ${item.suat})` : ''}: ${item.nguoi}`);
    });
    Object.keys(byDay).forEach(dayHeader => {
      lines.push(`📅 ${dayHeader}:`);
      lines.push(...byDay[dayHeader]);
    });
    navigator.clipboard.writeText(lines.join('\n'))
      .then(() => showToast('Đã sao chép lịch trực!', 'success'))
      .catch(() => showToast('Không thể truy cập bộ nhớ tạm.', 'error'));
  }

  function exportSchedulePNG() {
    const target = document.getElementById('scheduleCaptureArea');
    if (!target || (appData.lich || []).length === 0) {
      showToast('Chưa có lịch trực để xuất ảnh!', 'warning');
      return;
    }
    showLoading('Đang tạo hình ảnh lịch trực...');
    html2canvas(target, { scale: 2, backgroundColor: '#eef2ff', useCORS: true })
      .then(canvas => {
        hideLoading();
        const link = document.createElement('a');
        const suffix = selectedWeekTab === 'ALL' ? 'Ca_Thang' : selectedWeekTab.replace(/\s+/g, '_');
        link.download = `Lich_Truc_BMBS_${suffix}.png`;
        link.href = canvas.toDataURL('image/png');
        link.click();
        showToast('Đã tải ảnh lịch trực (PNG)!', 'success');
      })
      .catch(err => {
        hideLoading();
        showToast('Lỗi tạo ảnh: ' + err.message, 'error');
      });
  }

  function quickReportBusy(ngayStr, congViec) {
    switchTab('PhanHoi');
    document.getElementById('phNgay').value = ngayStr;
    document.getElementById('phCongViec').value = congViec;
    document.getElementById('phNoiDung').focus();
  }

  // =========================================================================
  // 4. MODAL LỊCH BẬN CÁ NHÂN
  // =========================================================================
  function openAvailabilityModal(targetMemberName) {
    if (!currentUser) return;
    if (currentUser.role === 'HT_DONG_HANH' || currentUser.isClergy) {
      showToast('Tài khoản này không tham gia chia ca trực.', 'info');
      return;
    }
    const nameToEdit = targetMemberName || currentUser.fullName;
    const member = getDeduplicatedMasters().find(m => getPersonKey(m) === getPersonKey(nameToEdit)) ||
                   (appData.danhSach || []).find(m => normalizeSaintAndFullNameClient(m.name) === normalizeSaintAndFullNameClient(nameToEdit));
    if (!member) {
      showToast('Không tìm thấy hồ sơ Trưởng trong DANH_SACH.', 'warning');
      return;
    }
    document.getElementById('availTargetName').textContent = `${member.canonicalName || member.name} (Ngành ${member.nganh})`;
    document.getElementById('availTargetName').dataset.exactName = member.canonicalName || member.name;
    document.getElementById('availTargetNganh').value = member.nganh;
    document.getElementById('availBusyDates').value = member.busyDates || '';
    document.getElementById('availCanWeekday').checked = member.canWeekday !== false;
    selectedFixedDaysSet = new Set((member.busyFixed || '').split(/[,;|]/).map(s => s.trim().toUpperCase()).filter(Boolean));
    renderFixedDayButtons();
    document.getElementById('availabilityModal').classList.remove('hidden');
  }

  function closeAvailabilityModal() {
    document.getElementById('availabilityModal').classList.add('hidden');
  }

  function toggleFixedDayBtn(day) {
    if (selectedFixedDaysSet.has(day)) selectedFixedDaysSet.delete(day);
    else selectedFixedDaysSet.add(day);
    renderFixedDayButtons();
  }

  function renderFixedDayButtons() {
    document.querySelectorAll('.avail-day-btn').forEach(btn => {
      const d = btn.dataset.day;
      btn.className = selectedFixedDaysSet.has(d)
        ? 'avail-day-btn py-1.5 rounded-xl text-xs font-bold border border-rose-500 bg-rose-50 text-rose-700 shadow-2xs'
        : 'avail-day-btn py-1.5 rounded-xl text-xs font-bold border border-white/60 bg-white/60 text-slate-600';
    });
  }

  function handleSaveAvailability() {
    const exactName = document.getElementById('availTargetName').dataset.exactName || currentUser.fullName;
    const targetNganh = document.getElementById('availTargetNganh').value;
    const busyFixed = Array.from(selectedFixedDaysSet).join(', ');
    const busyDates = document.getElementById('availBusyDates').value.trim();
    const canWeekday = document.getElementById('availCanWeekday').checked;

    showLoading('Đang lưu cấu hình lịch bận...');
    google.script.run
      .withSuccessHandler(res => {
        hideLoading();
        showToast(res.message, res.success ? 'success' : 'error');
        if (res.success) {
          closeAvailabilityModal();
          loadAppData();
        }
      })
      .withFailureHandler(err => {
        hideLoading();
        showToast('Lỗi: ' + err.message, 'error');
      })
      .apiCapNhatLichBanCaNhan(currentUser.role, currentUser.nganh, currentUser.fullName, {
        name: exactName,
        personId: getPersonKey(exactName),
        nganh: targetNganh,
        busyFixed,
        busyDates,
        canWeekday
      });
  }

  // =========================================================================
  // 5. MODULE KHSH / GIÁO ÁN & LỘ TRÌNH SA MẠC HUẤN LUYỆN
  // =========================================================================
  function toggleKHSHForm() {
    const box = document.getElementById('formKHSHBox');
    if (box.classList.contains('hidden')) {
      resetKHSHForm();
      box.classList.remove('hidden');
    } else {
      box.classList.add('hidden');
    }
  }

  function closeKHSHForm() {
    document.getElementById('formKHSHBox').classList.add('hidden');
  }

  function resetKHSHForm() {
    document.getElementById('khshRowIndex').value = '';
    document.getElementById('khshFormTitle').innerHTML = '<i class="fa-solid fa-file-signature"></i> Soạn Kế Hoạch Sinh Hoạt / Giáo Án';
    document.getElementById('khshTuan').value = '';
    document.getElementById('khshNgayCN').value = '';
    if (document.getElementById('khshDeadline')) document.getElementById('khshDeadline').value = '';
    if (document.getElementById('khshOnTimeFlag')) document.getElementById('khshOnTimeFlag').value = 'Đúng hạn';
    if (currentUser && ['Chiên', 'Ấu', 'Thiếu', 'Nghĩa', 'Hiệp'].includes(currentUser.nganh)) {
      document.getElementById('khshNganh').value = currentUser.nganh;
    }
    document.getElementById('khshNoiDung').value = '';
    document.getElementById('khshChiTiet').value = '';
    document.getElementById('khshPhanCong').value = '';
    document.getElementById('khshVatDung').value = '';
    fillQuickMembersForKHSH();
  }

  function insertTemplateNoiDung() {
    const el = document.getElementById('khshNoiDung');
    if (!el.value.trim()) el.value = 'I. Ôn tập Phong Trào: \nII. Giáo Lý / Kỹ Năng: \nIII. Sinh Hoạt Bầu Khí: \nIV. Vị Trí: ';
  }

  function insertTemplatePhanCong() {
    const el = document.getElementById('khshPhanCong');
    if (!el.value.trim()) el.value = '- Ôn tập phong trào: \n- Đứng lớp Giáo lý / Kỹ năng: \n- Sinh hoạt: \n- Giữ trật tự: \n- Truyền thông: ';
  }

  function fillQuickMembersForKHSH() {
    const nganh = document.getElementById('khshNganh').value;
    const container = document.getElementById('khshMemberQuickTags');
    if (!container) return;
    const members = getDeduplicatedMasters().filter(m => m.nganh === nganh && !m.isExemptSystemAccount);
    container.innerHTML = members.map(m => {
      const shortName = m.canonicalName.split(' ').slice(-2).join(' ');
      return `<button type="button" onclick="appendMemberToPhanCong('${escapeHtml(shortName)}')" class="px-2.5 py-1 rounded-full bg-white/75 hover:bg-blue-50 border border-white/60 text-slate-700 text-[10px] font-semibold shrink-0 transition">+ ${escapeHtml(shortName)}</button>`;
    }).join('');
  }

  function appendMemberToPhanCong(shortName) {
    const el = document.getElementById('khshPhanCong');
    el.value = el.value + (el.value.endsWith(' ') || el.value.endsWith(':') || !el.value ? '' : ', ') + shortName;
    el.focus();
  }

  function handleLuuKHSH() {
    const payload = {
      rowIndex: document.getElementById('khshRowIndex').value,
      tuan: document.getElementById('khshTuan').value.trim(),
      nganh: document.getElementById('khshNganh').value,
      ngayCN: document.getElementById('khshNgayCN').value.trim(),
      deadline: document.getElementById('khshDeadline')?.value.trim() || '',
      onTimeFlag: document.getElementById('khshOnTimeFlag')?.value || 'Đúng hạn',
      noiDung: document.getElementById('khshNoiDung').value.trim(),
      keHoachChiTiet: document.getElementById('khshChiTiet').value.trim(),
      phanCongNhanSu: document.getElementById('khshPhanCong').value.trim(),
      vatDung: document.getElementById('khshVatDung').value.trim()
    };

    if (!payload.tuan || !payload.noiDung || !payload.phanCongNhanSu) {
      showToast('Vui lòng nhập đầy đủ: Tuần, Nội dung và Phân công Trưởng phụ trách!', 'warning');
      return;
    }

    showLoading('Đang lưu Giáo án / KHSH...');
    google.script.run
      .withSuccessHandler(res => {
        hideLoading();
        showToast(res.message, res.success ? 'success' : 'error');
        if (res.success) {
          closeKHSHForm();
          loadAppData();
        }
      })
      .withFailureHandler(err => {
        hideLoading();
        showToast('Lỗi: ' + err.message, 'error');
      })
      .apiLuuKHSH(currentUser.role, currentUser.nganh, currentUser.fullName, payload);
  }

  function editKHSHRecord(rowIndex) {
    const item = (appData.khsh || []).find(k => k.rowIndex === rowIndex);
    if (!item) return;
    document.getElementById('khshRowIndex').value = item.rowIndex;
    document.getElementById('khshFormTitle').innerHTML = `<i class="fa-solid fa-pen"></i> Cập nhật KHSH (${escapeHtml(item.tuan)} - ${escapeHtml(item.chiDoan)})`;
    document.getElementById('khshTuan').value = item.tuan;
    document.getElementById('khshNganh').value = item.nganh;
    document.getElementById('khshNgayCN').value = item.ngayCN;
    if (document.getElementById('khshDeadline')) document.getElementById('khshDeadline').value = item.deadline || '';
    if (document.getElementById('khshOnTimeFlag')) document.getElementById('khshOnTimeFlag').value = item.onTimeFlag || 'Đúng hạn';
    document.getElementById('khshNoiDung').value = item.noiDung;
    document.getElementById('khshChiTiet').value = item.keHoachChiTiet;
    document.getElementById('khshPhanCong').value = item.phanCongNhanSu;
    document.getElementById('khshVatDung').value = item.vatDung;
    fillQuickMembersForKHSH();
    document.getElementById('formKHSHBox').classList.remove('hidden');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function copyKHSHItem(rowIndex) {
    const item = (appData.khsh || []).find(k => k.rowIndex === rowIndex);
    if (!item) return;
    const text = [
      `KẾ HOẠCH SINH HOẠT ${item.tuan} - CHI ĐOÀN ${item.chiDoan.toUpperCase()}`,
      item.ngayCN ? `Ngày Chúa Nhật: ${item.ngayCN}` : '',
      `────────────────────`,
      `1️⃣ NỘI DUNG & VỊ TRÍ:\n${item.noiDung}`,
      item.keHoachChiTiet ? `\n2️⃣ KẾ HOẠCH CHI TIẾT:\n${item.keHoachChiTiet}` : '',
      `\n3️⃣ PHÂN CÔNG TRƯỞNG PHỤ TRÁCH:\n${item.phanCongNhanSu}`,
      `\nVật dụng: ${item.vatDung || 'Không có'}`
    ].filter(Boolean).join('\n');
    navigator.clipboard.writeText(text)
      .then(() => showToast(`Đã copy KHSH [${item.tuan} - ${item.chiDoan}]!`, 'success'))
      .catch(() => showToast('Không thể sao chép.', 'error'));
  }

  function populateKhshTuanFilter() {
    const sel = document.getElementById('filterKhshTuan');
    if (!sel) return;
    const currentVal = sel.value;
    const tuans = [...new Set((appData.khsh || []).map(k => k.tuan))];
    sel.innerHTML = '<option value="ALL">Tất cả các Tuần</option>';
    tuans.forEach(t => {
      const opt = document.createElement('option');
      opt.value = t;
      opt.textContent = t;
      if (t === currentVal) opt.selected = true;
      sel.appendChild(opt);
    });
  }

  function setFilterKhshNganh(nganh) {
    selectedFilterKhshNganh = nganh;
    document.querySelectorAll('.khsh-chip').forEach(btn => {
      btn.className = btn.dataset.nganh === nganh
        ? 'khsh-chip px-3 py-1 rounded-full text-[11px] font-bold bg-blue-600 text-white shadow-2xs'
        : 'khsh-chip px-3 py-1 rounded-full text-[11px] font-semibold bg-white/60 border border-white/50 text-slate-600';
    });
    renderKHSH();
  }

  function renderKHSH() {
    const container = document.getElementById('khshContainer');
    const filterTuan = document.getElementById('filterKhshTuan').value;
    const filtered = (appData.khsh || []).filter(item => {
      if (filterTuan !== 'ALL' && item.tuan !== filterTuan) return false;
      if (selectedFilterKhshNganh !== 'ALL' && item.nganh !== selectedFilterKhshNganh) return false;
      return true;
    });

    if (filtered.length === 0) {
      container.innerHTML = `<div class="bg-white/60 backdrop-blur-2xl p-6 rounded-3xl border border-white/50 text-center text-xs text-slate-400">Chưa có Giáo án / KHSH nào cho bộ lọc này.</div>`;
      return;
    }

    container.innerHTML = filtered.map(item => {
      const theme = getNganhTheme(item.nganh);
      const canEditItem = currentUser && (currentUser.isAdmin || currentUser.isBdh || (currentUser.role === 'TRUONG_NGANH' && currentUser.nganh === item.nganh));
      const canApprove = currentUser && (currentUser.canApproveKHSH || currentUser.isAdmin || currentUser.isBdh || currentUser.isClergy);
      const isApproved = item.trangThai === 'Đã duyệt';

      return `
        <div class="bg-white/65 backdrop-blur-2xl rounded-3xl border border-white/50 overflow-hidden shadow-[0_8px_30px_rgb(0,0,0,0.04)]">
          <div class="px-4 py-2.5 ${theme.headerBg} flex items-center justify-between gap-2">
            <div class="min-w-0">
              <span class="text-xs font-extrabold uppercase">${escapeHtml(item.tuan)} • CHI ĐOÀN ${escapeHtml(item.chiDoan.toUpperCase())}</span>
              ${item.ngayCN ? `<span class="text-[11px] opacity-80 ml-1">(${escapeHtml(item.ngayCN)})</span>` : ''}
            </div>
            <div class="flex items-center gap-1.5 shrink-0">
              ${item.onTimeFlag === 'Nộp trễ' ? `<span class="text-[9px] font-bold px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-700">Nộp trễ</span>` : ''}
              <button onclick="copyKHSHItem(${item.rowIndex})" class="px-2.5 py-0.5 rounded-full bg-white/80 hover:bg-white text-slate-700 text-[10px] font-semibold border border-white/60">Copy</button>
              <span class="text-[10px] font-bold px-2.5 py-0.5 rounded-full ${isApproved ? 'bg-emerald-500/15 text-emerald-800' : 'bg-amber-500/15 text-amber-800'}">${escapeHtml(item.trangThai)}</span>
            </div>
          </div>
          <div class="p-4 space-y-2.5 text-xs">
            ${item.deadline ? `<p class="text-[10px] text-slate-500">Hạn nộp: <b>${escapeHtml(item.deadline)}</b> • Tiến độ: <b>${escapeHtml(item.onTimeFlag || 'Đúng hạn')}</b></p>` : ''}
            <div>
              <p class="text-[10px] font-bold uppercase text-slate-400 mb-1">I. Nội dung & Vị trí</p>
              <div class="text-slate-800 bg-white/60 border border-white/60 p-3 rounded-2xl pre-line leading-relaxed">${escapeHtml(item.noiDung)}</div>
            </div>
            ${item.keHoachChiTiet ? `
              <div>
                <p class="text-[10px] font-bold uppercase text-slate-400 mb-1">II. Kế hoạch chi tiết & Thời lượng</p>
                <div class="text-slate-700 bg-white/60 border border-white/60 p-3 rounded-2xl pre-line leading-relaxed">${escapeHtml(item.keHoachChiTiet)}</div>
              </div>
            ` : ''}
            <div>
              <p class="text-[10px] font-bold uppercase text-slate-400 mb-1">III. Phân công Trưởng phụ trách</p>
              <div class="text-slate-900 font-medium bg-blue-500/5 border border-blue-200/60 p-3 rounded-2xl pre-line leading-relaxed">${escapeHtml(item.phanCongNhanSu)}</div>
            </div>
            ${item.reviewComment ? `
              <div class="text-[11px] bg-amber-500/10 border border-amber-200/70 p-2.5 rounded-2xl text-amber-900">
                <b>Góp ý Ban Nghiên Huấn / BĐH:</b> ${escapeHtml(item.reviewComment)}
              </div>
            ` : ''}
            <div class="pt-2 border-t border-white/50 flex items-center justify-between text-[10px] text-slate-400">
              <span>Soạn: <b class="text-slate-600">${escapeHtml(item.nguoiLap)}</b> (${escapeHtml(item.updatedAt)})</span>
              <div class="flex items-center gap-1.5">
                ${canApprove && !isApproved ? `
                  <button onclick="handleActionKHSH(${item.rowIndex}, 'APPROVE')" class="px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-700 font-bold">✓ Duyệt</button>
                ` : ''}
                ${canEditItem ? `
                  <button onclick="editKHSHRecord(${item.rowIndex})" class="px-2.5 py-1 rounded-full bg-blue-500/10 text-blue-600 font-bold">Sửa</button>
                  <button onclick="handleActionKHSH(${item.rowIndex}, 'DELETE')" class="px-2.5 py-1 rounded-full bg-rose-500/10 text-rose-600 font-bold">Xóa</button>
                ` : ''}
              </div>
            </div>
          </div>
        </div>
      `;
    }).join('');
  }

  function handleActionKHSH(rowIndex, action) {
    const execAction = () => {
      showLoading('Đang xử lý KHSH...');
      google.script.run
        .withSuccessHandler(res => {
          hideLoading();
          showToast(res.message, res.success ? 'success' : 'error');
          if (res.success) loadAppData();
        })
        .withFailureHandler(err => {
          hideLoading();
          showToast('Lỗi: ' + err.message, 'error');
        })
        .apiDuyetHoacXoaKHSH(currentUser.role, currentUser.nganh, rowIndex, action, currentUser.fullName);
    };
    if (action === 'DELETE') askConfirm('Xóa Giáo án / KHSH', 'Bạn có chắc muốn xóa bản KHSH này?', execAction);
    else execAction();
  }

  // Sa mạc Huấn luyện & Lượng giá Phụng sự
  function openTrainingModal() {
    const sel = document.getElementById('trMemberSelect');
    if (sel) {
      sel.innerHTML = '';
      getDeduplicatedMasters()
        .filter(m => !m.isExemptSystemAccount)
        .forEach(m => {
          const opt = document.createElement('option');
          opt.value = `${m.personId}|${m.canonicalName}|${m.nganh}`;
          opt.textContent = `${m.canonicalName} (Ngành ${m.nganh})`;
          sel.appendChild(opt);
        });
    }
    document.getElementById('trainingModal').classList.remove('hidden');
  }

  function closeTrainingModal() {
    document.getElementById('trainingModal').classList.add('hidden');
  }

  function handleSaveTrainingRecord() {
    const rawVal = document.getElementById('trMemberSelect').value;
    const [personId, memberName, branch] = rawVal.split('|');
    const payload = {
      callerName: currentUser.fullName,
      personId,
      memberName,
      branch,
      recordType: document.getElementById('trRecordType').value,
      courseName: document.getElementById('trCourseName').value,
      courseDate: document.getElementById('trCourseDate').value.trim(),
      resultStatus: document.getElementById('trResultStatus').value,
      location: document.getElementById('trLocation').value.trim(),
      certificateCode: document.getElementById('trCertCode').value.trim(),
      notes: document.getElementById('trNotes').value.trim()
    };
    showLoading('Đang lưu hồ sơ Sa mạc Huấn luyện...');
    google.script.run
      .withSuccessHandler(res => {
        hideLoading();
        showToast(res.message, res.success ? 'success' : 'error');
        if (res.success) {
          closeTrainingModal();
          loadAppData();
        }
      })
      .withFailureHandler(err => {
        hideLoading();
        showToast('Lỗi: ' + err.message, 'error');
      })
      .apiLuuHoSoHuanLuyen(payload);
  }

  function handleDeleteTrainingRecord(rowIndex) {
    askConfirm('Xóa hồ sơ Sa mạc / Tĩnh tâm', 'Bạn chắc chắn muốn xóa bản ghi này?', () => {
      showLoading('Đang xóa...');
      google.script.run
        .withSuccessHandler(res => {
          hideLoading();
          showToast(res.message, res.success ? 'success' : 'error');
          if (res.success) loadAppData();
        })
        .apiXoaHoSoHuanLuyen(rowIndex, currentUser.fullName);
    });
  }

  function renderTrainingAndEvaluation() {
    const trainEl = document.getElementById('trainingRecordsContainer');
    const evalEl = document.getElementById('periodicEvaluationContainer');
    if (!trainEl || !evalEl) return;

    const records = appData.trainingRecords || [];
    const canManage = currentUser && (currentUser.canManageTraining || currentUser.isAdmin || currentUser.isBdh);

    if (records.length === 0) {
      trainEl.innerHTML = `<div class="bg-white/60 backdrop-blur-2xl p-5 rounded-3xl border border-white/50 text-center text-xs text-slate-400">Chưa có dữ liệu Sa mạc Huấn luyện / Tĩnh tâm nào được ghi nhận.</div>`;
    } else {
      trainEl.innerHTML = records.map(r => `
        <div class="bg-white/65 backdrop-blur-2xl p-3.5 rounded-3xl border border-white/50 flex items-start justify-between gap-2 shadow-2xs">
          <div class="space-y-0.5 min-w-0">
            <div class="flex items-center gap-1.5 flex-wrap">
              <span class="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-indigo-500/15 text-indigo-800">${escapeHtml(r.courseName)}</span>
              <span class="text-xs font-extrabold text-slate-900">${escapeHtml(r.memberName)}</span>
              <span class="text-[10px] text-slate-500">• Ngành ${escapeHtml(r.branch)}</span>
            </div>
            <p class="text-[11px] text-slate-600">${escapeHtml(r.recordType)} • Ngày: <b>${escapeHtml(r.courseDate || '—')}</b> • KQ: <b class="text-emerald-700">${escapeHtml(r.resultStatus)}</b></p>
            ${r.location || r.certificateCode ? `<p class="text-[10px] text-slate-500">Địa điểm: ${escapeHtml(r.location || '—')} • Chứng chỉ: ${escapeHtml(r.certificateCode || '—')}</p>` : ''}
            ${r.notes ? `<p class="text-[10px] text-slate-500 italic">${escapeHtml(r.notes)}</p>` : ''}
          </div>
          ${canManage ? `
            <button onclick="handleDeleteTrainingRecord(${r.rowIndex})" class="text-slate-300 hover:text-rose-600 p-1 text-xs shrink-0"><i class="fa-solid fa-trash-can"></i></button>
          ` : ''}
        </div>
      `).join('');
    }

    // Bảng Lượng giá Tinh thần Phụng sự cuối Học kỳ
    const masters = getDeduplicatedMasters().filter(m => !m.isExemptSystemAccount && m.activityStatus === 'Đang phục vụ');
    const tkMap = {};
    (appData.thongKe || []).forEach(t => { tkMap[t.personId || getPersonKey(t.name)] = t; });
    const trainCountByPid = {};
    records.forEach(r => { trainCountByPid[r.personId] = (trainCountByPid[r.personId] || 0) + 1; });

    const topEval = masters.map(m => {
      const tk = tkMap[m.personId] || { total: 0, diligenceScore: m.diligenceScore };
      const score = Number(tk.diligenceScore ?? 90);
      const shifts = Number(tk.total || 0);
      const trCount = trainCountByPid[m.personId] || 0;
      const rank = score >= 92 && shifts >= 2 ? 'Khen thưởng Tông đồ' : score >= 75 ? 'Đạt chuẩn Phụng sự' : 'Cần khích lệ nâng đỡ';
      return { name: m.canonicalName, nganh: m.nganh, capBac: m.capBac, score, shifts, trCount, rank };
    }).sort((a, b) => b.score - a.score);

    evalEl.innerHTML = `
      <div class="bg-white/65 backdrop-blur-2xl p-4 rounded-3xl border border-white/50 space-y-2.5">
        <h4 class="text-xs font-extrabold uppercase tracking-wider text-slate-800 flex items-center gap-1.5">
          <i class="fa-solid fa-award text-amber-500"></i> Lượng Giá Tinh Thần Phụng Sự Định Kỳ
        </h4>
        <div class="divide-y divide-white/50 max-h-72 overflow-y-auto">
          ${topEval.slice(0, 30).map(e => `
            <div class="py-2 flex items-center justify-between gap-2 text-xs">
              <div class="min-w-0">
                <p class="font-bold text-slate-900 truncate">${escapeHtml(e.name)}</p>
                <p class="text-[10px] text-slate-500">Ngành ${escapeHtml(e.nganh)} • ${escapeHtml(e.capBac)} • ${e.shifts} ca • ${e.trCount} kỳ Sa mạc</p>
              </div>
              <div class="text-right shrink-0">
                <span class="text-xs font-extrabold ${e.score >= 85 ? 'text-emerald-700' : e.score >= 75 ? 'text-blue-700' : 'text-amber-700'}">${e.score}đ</span>
                <p class="text-[9px] font-bold text-slate-500">${escapeHtml(e.rank)}</p>
              </div>
            </div>
          `).join('')}
        </div>
      </div>
    `;
  }

  // =========================================================================
  // 6. KỶ LUẬT, CHUYÊN CẦN (BAO GỒM ADMIN, BATCH, EDIT/UNDO) & ĐƠN XIN PHÉP
  // =========================================================================
  function populateKyLuatMembers() {
    const nganh = document.getElementById('klNganh').value;
    const sel = document.getElementById('klMember');
    const batchBox = document.getElementById('klBatchMembersList');
    if (!sel) return;

    // Dùng danh sách đã khử trùng lặp Master Person ID, KHÔNG loại trừ Admin/BĐH!
    const members = getDeduplicatedMasters().filter(m => {
      if (m.isExemptSystemAccount) return false;
      if (nganh !== 'ALL' && m.nganh !== nganh) return false;
      return true;
    });

    sel.innerHTML = '';
    members.forEach(m => {
      const opt = document.createElement('option');
      opt.value = `${m.personId}|${m.canonicalName}|${m.nganh}`;
      const isAd = (m.roles || []).includes('ADMIN') || (m.linkedUsernames || []).includes('admin');
      opt.textContent = `${m.canonicalName}${isAd ? ' [Admin]' : ''} — Ngành ${m.nganh} (${m.diligenceScore}đ)`;
      sel.appendChild(opt);
    });

    if (batchBox) {
      batchBox.innerHTML = members.map(m => `
        <label class="flex items-center justify-between gap-2 p-1.5 rounded-xl hover:bg-blue-50/60 cursor-pointer text-xs">
          <span class="flex items-center gap-2 min-w-0">
            <input type="checkbox" class="kl-batch-chk rounded text-blue-600" value="${escapeHtml(m.personId)}|${escapeHtml(m.canonicalName)}|${escapeHtml(m.nganh)}">
            <span class="font-semibold text-slate-800 truncate">${escapeHtml(m.canonicalName)}</span>
          </span>
          <span class="text-[10px] text-slate-500 shrink-0">${escapeHtml(m.nganh)} • ${m.diligenceScore}đ</span>
        </label>
      `).join('');
    }
  }

  function toggleKlBatchMode() {
    isKlBatchMode = !isKlBatchMode;
    const singleBox = document.getElementById('klSingleMemberBox');
    const batchBox = document.getElementById('klBatchMemberBox');
    const btn = document.getElementById('btnToggleKlBatchMode');
    if (isKlBatchMode) {
      singleBox.classList.add('hidden');
      batchBox.classList.remove('hidden');
      btn.textContent = 'Chế độ Chọn 1 Trưởng';
      btn.className = 'text-[10px] bg-blue-600 text-white px-2.5 py-0.5 rounded-full font-bold transition';
    } else {
      batchBox.classList.add('hidden');
      singleBox.classList.remove('hidden');
      btn.textContent = 'Chọn nhiều Trưởng';
      btn.className = 'text-[10px] bg-indigo-500/15 text-indigo-800 border border-indigo-300/60 px-2.5 py-0.5 rounded-full font-bold transition';
    }
  }

  function toggleSelectAllKlBatch() {
    const chks = Array.from(document.querySelectorAll('.kl-batch-chk'));
    const allChecked = chks.length > 0 && chks.every(c => c.checked);
    chks.forEach(c => { c.checked = !allChecked; });
  }

  function selectKlLoai(loai, pts) {
    selectedKlLoai = loai;
    const selectEl = document.getElementById('klLoaiSelect');
    const ptsEl = document.getElementById('klCustomPoints');
    if (selectEl) {
      const opt = Array.from(selectEl.options).find(o => o.value === loai);
      if (opt) selectEl.value = loai;
    }
    if (ptsEl && pts !== undefined) ptsEl.value = String(pts);

    document.querySelectorAll('.kl-loai-btn').forEach(btn => {
      const l = btn.dataset.loai;
      if (l === loai) {
        const activeClass = l.includes('trễ') ? 'border-amber-500 bg-amber-50 text-amber-700' :
                            l.includes('đồng phục') || l.includes('khăn') ? 'border-rose-500 bg-rose-50 text-rose-700' :
                            l.includes('Nghỉ phép') ? 'border-blue-500 bg-blue-50 text-blue-700' :
                            'border-emerald-500 bg-emerald-50 text-emerald-700';
        btn.className = `kl-loai-btn py-2 px-2 rounded-2xl text-xs font-bold border ${activeClass}`;
      } else {
        btn.className = 'kl-loai-btn py-2 px-2 rounded-2xl text-xs font-semibold border border-white/60 bg-white/75 text-slate-600';
      }
    });
  }

  function onChangeKlLoaiSelect() {
    const selectEl = document.getElementById('klLoaiSelect');
    if (!selectEl) return;
    selectedKlLoai = selectEl.value;
    const selectedOpt = selectEl.options[selectEl.selectedIndex];
    const pts = selectedOpt?.dataset?.pts;
    if (pts !== undefined) {
      document.getElementById('klCustomPoints').value = pts;
    }
  }

  function handleThemKyLuat() {
    const rawDate = document.getElementById('klNgay').value;
    const lyDo = document.getElementById('klLyDo').value.trim();
    const loai = document.getElementById('klLoaiSelect')?.value || selectedKlLoai;
    const customPts = Number(document.getElementById('klCustomPoints')?.value ?? 0);

    let ngayFormatted = rawDate;
    if (rawDate && rawDate.includes('-')) {
      const parts = rawDate.split('-');
      ngayFormatted = `${parts[2]}/${parts[1]}/${parts[0]}`;
    }

    if (isKlBatchMode) {
      const selected = Array.from(document.querySelectorAll('.kl-batch-chk:checked')).map(c => {
        const [personId, name, nganh] = c.value.split('|');
        return { personId, name, nganh };
      });
      if (selected.length === 0) {
        showToast('Vui lòng tích chọn ít nhất 1 Trưởng!', 'warning');
        return;
      }
      showLoading(`Đang ghi nhận cho ${selected.length} Trưởng...`);
      google.script.run
        .withSuccessHandler(res => {
          hideLoading();
          showToast(res.message, res.success ? 'success' : 'error');
          if (res.success) {
            document.getElementById('klLyDo').value = '';
            loadAppData();
          }
        })
        .withFailureHandler(err => {
          hideLoading();
          showToast('Lỗi: ' + err.message, 'error');
        })
        .apiThemKyLuatHangLoat({
          callerName: currentUser.fullName,
          targets: selected,
          ngay: ngayFormatted,
          loai,
          pointsDelta: customPts,
          lyDo
        });
      return;
    }

    const rawSel = document.getElementById('klMember').value;
    if (!rawSel) {
      showToast('Vui lòng chọn Trưởng cần ghi nhận!', 'warning');
      return;
    }
    const [personId, name, nganh] = rawSel.split('|');

    showLoading('Đang ghi nhận Điểm Chuyên Cần & đồng bộ hồ sơ...');
    google.script.run
      .withSuccessHandler(res => {
        hideLoading();
        showToast(res.message, res.success ? 'success' : 'error');
        if (res.success) {
          document.getElementById('klLyDo').value = '';
          loadAppData();
        }
      })
      .withFailureHandler(err => {
        hideLoading();
        showToast('Lỗi: ' + err.message, 'error');
      })
      .apiThemKyLuat(currentUser.role, currentUser.fullName, {
        personId,
        nganh,
        name,
        ngay: ngayFormatted,
        loai,
        pointsDelta: customPts,
        lyDo
      });
  }

  function renderKyLuat() {
    const list = appData.kyLuat || [];
    let countTre = 0, countDP = 0, countPhep = 0, countKT = 0;
    list.forEach(item => {
      if (item.status === 'REVERTED' || item.status === 'ARCHIVED') return;
      if (normalizeText(item.loai).includes('tre')) countTre++;
      else if (normalizeText(item.loai).includes('dong phuc') || normalizeText(item.loai).includes('khan')) countDP++;
      else if (normalizeText(item.loai).includes('nghi phep')) countPhep++;
      else if (Number(item.pointsDelta || 0) > 0) countKT++;
    });

    document.getElementById('statDiTre').textContent = countTre;
    document.getElementById('statDongPhuc').textContent = countDP;
    document.getElementById('statNghiPhep').textContent = countPhep;
    document.getElementById('statKhenThuong').textContent = countKT;

    const filterLoai = document.getElementById('filterKlLoai').value;
    const filterNganh = document.getElementById('filterKlNganh').value;
    const kw = normalizeText(document.getElementById('searchKlName').value);

    const filtered = list.filter(item => {
      if (filterLoai === 'PENALTY' && Number(item.pointsDelta || 0) >= 0) return false;
      else if (filterLoai === 'MERIT' && Number(item.pointsDelta || 0) <= 0) return false;
      else if (filterLoai === 'Nghỉ phép' && !normalizeText(item.loai).includes('nghi phep')) return false;
      if (filterNganh !== 'ALL' && item.nganh !== filterNganh) return false;
      if (kw && !normalizeText(item.name).includes(kw)) return false;
      return true;
    });

    const container = document.getElementById('kyLuatContainer');
    if (filtered.length === 0) {
      container.innerHTML = `<div class="bg-white/60 backdrop-blur-2xl p-5 rounded-3xl border border-white/50 text-center text-xs text-slate-400">Chưa có ghi nhận chuyên cần nào phù hợp.</div>`;
      return;
    }

    const canManage = currentUser && currentUser.canManageDiscipline;
    const canEditUndo = currentUser && (currentUser.canEditOrUndoDiscipline || currentUser.isAdmin);

    container.innerHTML = filtered.slice(0, 80).map(item => {
      const isReverted = item.status === 'REVERTED';
      const isArchived = item.status === 'ARCHIVED';
      const pts = Number(item.pointsDelta || 0);
      const badge = isReverted ? 'bg-slate-200 text-slate-500 line-through' :
                    pts < 0 ? 'bg-rose-500/15 text-rose-800 border-rose-300/60' :
                    pts > 0 ? 'bg-emerald-500/15 text-emerald-800 border-emerald-300/60' :
                    'bg-blue-500/15 text-blue-800 border-blue-300/60';
      const ptsTag = pts > 0 ? `+${pts}đ` : `${pts}đ`;

      return `
        <div class="bg-white/65 backdrop-blur-2xl p-3.5 rounded-3xl border border-white/50 flex items-start justify-between gap-2 shadow-[0_8px_24px_rgb(0,0,0,0.03)] ${isReverted ? 'opacity-60' : ''}">
          <div class="space-y-1 min-w-0">
            <div class="flex items-center gap-1.5 flex-wrap">
              <span class="text-[10px] font-bold px-2.5 py-0.5 rounded-full border ${badge}">${escapeHtml(item.loai)} (${ptsTag})</span>
              <span class="text-xs font-bold text-slate-800">${escapeHtml(item.name)}</span>
              <span class="text-[11px] text-slate-400">• Ngành ${escapeHtml(item.nganh)}</span>
              ${isReverted ? `<span class="text-[9px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">Đã thu hồi / Hoàn điểm</span>` : ''}
              ${isArchived ? `<span class="text-[9px] font-bold px-2 py-0.5 rounded-full bg-amber-50 text-amber-700">Kỳ trước</span>` : ''}
            </div>
            ${item.lyDo ? `<p class="text-xs text-slate-600">${escapeHtml(item.lyDo)}</p>` : ''}
            <p class="text-[10px] text-slate-400">Ngày: <b>${escapeHtml(item.ngay)}</b> • Ghi bởi: ${escapeHtml(item.nguoiGhi)}</p>
          </div>
          <div class="flex items-center gap-1 shrink-0">
            ${canEditUndo && !isReverted && !isArchived ? `
              <button onclick="openEditDisciplineModal(${item.rowIndex})" class="text-blue-600 hover:bg-blue-50 p-1.5 rounded-full text-xs transition" title="Sửa / Thu hồi hoàn điểm (Admin)">
                <i class="fa-solid fa-pen-to-square"></i>
              </button>
            ` : ''}
            ${canManage ? `
              <button onclick="handleXoaKyLuat(${item.rowIndex})" class="text-slate-300 hover:text-rose-600 p-1.5 text-xs transition" title="Xóa">
                <i class="fa-solid fa-trash-can"></i>
              </button>
            ` : ''}
          </div>
        </div>
      `;
    }).join('');
  }

  function openEditDisciplineModal(rowIndex) {
    const item = (appData.kyLuat || []).find(k => k.rowIndex === rowIndex);
    if (!item) return;
    document.getElementById('editKlRowIndex').value = item.rowIndex;
    document.getElementById('editKlMemberInfo').textContent = `${item.name} • Ngày ${item.ngay}`;
    document.getElementById('editKlLoaiInput').value = item.loai;
    document.getElementById('editKlPointsInput').value = item.pointsDelta;
    document.getElementById('editKlLyDoInput').value = item.lyDo;
    document.getElementById('editDisciplineModal').classList.remove('hidden');
  }

  function closeEditDisciplineModal() {
    document.getElementById('editDisciplineModal').classList.add('hidden');
  }

  function handleSaveEditDisciplineModal() {
    const payload = {
      callerName: currentUser.fullName,
      mode: 'EDIT',
      rowIndex: Number(document.getElementById('editKlRowIndex').value),
      loai: document.getElementById('editKlLoaiInput').value.trim(),
      pointsDelta: Number(document.getElementById('editKlPointsInput').value),
      lyDo: document.getElementById('editKlLyDoInput').value.trim()
    };
    showLoading('Đang cập nhật & tính lại Điểm Chuyên Cần...');
    google.script.run
      .withSuccessHandler(res => {
        hideLoading();
        showToast(res.message, res.success ? 'success' : 'error');
        if (res.success) {
          closeEditDisciplineModal();
          loadAppData();
        }
      })
      .apiSuaHoacThuHoiKyLuat(payload);
  }

  function handleUndoDisciplineFromModal() {
    const rowIndex = Number(document.getElementById('editKlRowIndex').value);
    askConfirm('Thu hồi & Hoàn điểm Chuyên Cần', 'Hệ thống sẽ đánh dấu bản ghi này là Đã thu hồi (REVERTED), tự động hoàn trả điểm và ghi Audit Log. Tiếp tục?', () => {
      showLoading('Đang thu hồi bản ghi...');
      google.script.run
        .withSuccessHandler(res => {
          hideLoading();
          showToast(res.message, res.success ? 'success' : 'error');
          if (res.success) {
            closeEditDisciplineModal();
            loadAppData();
          }
        })
        .apiSuaHoacThuHoiKyLuat({ callerName: currentUser.fullName, mode: 'UNDO', rowIndex });
    });
  }

  function handleXoaKyLuat(rowIndex) {
    askConfirm('Xóa bản ghi chuyên cần', 'Bạn có chắc muốn xóa bản ghi này khỏi sổ theo dõi?', () => {
      showLoading('Đang xóa...');
      google.script.run
        .withSuccessHandler(res => {
          hideLoading();
          showToast(res.message, res.success ? 'success' : 'error');
          if (res.success) loadAppData();
        })
        .withFailureHandler(err => {
          hideLoading();
          showToast('Lỗi: ' + err.message, 'error');
        })
        .apiXoaKyLuat(currentUser.role, currentUser.fullName, rowIndex);
    });
  }

  // ĐƠN XIN PHÉP & ĐỔI CA TRỰC / DẠY THAY
  function populateLeaveFormOptions() {
    if (!currentUser) return;
    const shiftSel = document.getElementById('lrMyShiftSelect');
    const subSel = document.getElementById('lrSubstituteSelect');
    if (shiftSel) {
      const myShifts = (appData.lich || []).filter(s => isCurrentUserPerson(s.nguoi, s.personId));
      shiftSel.innerHTML = '<option value="">-- Không gắn ca trực --</option>';
      myShifts.forEach(s => {
        const opt = document.createElement('option');
        opt.value = String(s.rowIndex);
        opt.dataset.date = s.ngayStr;
        opt.dataset.job = s.congViec;
        opt.textContent = `${s.thu} (${s.ngayStr}) - ${s.congViec}`;
        shiftSel.appendChild(opt);
      });
    }
    if (subSel) {
      subSel.innerHTML = '<option value="">-- Không cần người thay --</option>';
      getDeduplicatedMasters()
        .filter(m => !m.isExemptSystemAccount && m.activityStatus === 'Đang phục vụ' && m.personId !== currentUser.personId)
        .forEach(m => {
          const opt = document.createElement('option');
          opt.value = `${m.personId}|${m.canonicalName}`;
          opt.textContent = `${m.canonicalName} (Ngành ${m.nganh})`;
          subSel.appendChild(opt);
        });
    }
  }

  function onSelectLeaveMyShift() {
    const sel = document.getElementById('lrMyShiftSelect');
    const opt = sel.options[sel.selectedIndex];
    if (!opt || !opt.value) return;
    const dStr = opt.dataset.date || '';
    const parts = dStr.split('/');
    if (parts.length === 3) {
      document.getElementById('lrTargetDate').value = `${parts[2]}-${parts[1]}-${parts[0]}`;
    }
    document.getElementById('lrSessionSlot').value = `${opt.dataset.job || ''} (${dStr})`;
    document.getElementById('lrRequestType').value = 'Đổi ca trực / Nhờ dạy thay';
  }

  function handleSubmitLeaveRequest() {
    const rawDate = document.getElementById('lrTargetDate').value;
    let targetDate = rawDate;
    if (rawDate && rawDate.includes('-')) {
      const p = rawDate.split('-');
      targetDate = `${p[2]}/${p[1]}/${p[0]}`;
    }
    const subVal = document.getElementById('lrSubstituteSelect').value;
    const [substitutePersonId, substituteName] = subVal ? subVal.split('|') : ['', ''];

    const payload = {
      personId: currentUser.personId,
      requesterName: currentUser.fullName,
      branch: currentUser.nganh,
      requestType: document.getElementById('lrRequestType').value,
      targetDate,
      sessionSlot: document.getElementById('lrSessionSlot').value.trim(),
      reason: document.getElementById('lrReason').value.trim(),
      substitutePersonId,
      substituteName,
      shiftRowIndex: document.getElementById('lrMyShiftSelect').value
    };

    if (!payload.targetDate || !payload.reason) {
      showToast('Vui lòng chọn Ngày và nhập Lý do xin phép!', 'warning');
      return;
    }

    showLoading('Đang gửi đơn xin phép...');
    google.script.run
      .withSuccessHandler(res => {
        hideLoading();
        showToast(res.message, res.success ? 'success' : 'error');
        if (res.success) {
          document.getElementById('lrReason').value = '';
          loadAppData();
        }
      })
      .withFailureHandler(err => {
        hideLoading();
        showToast('Lỗi: ' + err.message, 'error');
      })
      .apiGuiDonXinPhep(payload);
  }

  function renderLeaveRequests() {
    const container = document.getElementById('leaveRequestsContainer');
    if (!container || !currentUser) return;
    const filter = document.getElementById('filterLeaveStatus')?.value || 'ALL';

    const list = (appData.leaveRequests || []).filter(lr => {
      if (filter !== 'ALL' && lr.approverStatus !== filter) return false;
      return true;
    });

    if (list.length === 0) {
      container.innerHTML = `<div class="bg-white/60 backdrop-blur-2xl p-5 rounded-3xl border border-white/50 text-center text-xs text-slate-400">Chưa có đơn xin phép hoặc đổi ca trực nào.</div>`;
      return;
    }

    container.innerHTML = list.map(lr => {
      const isSubForMe = lr.substituteStatus === 'PENDING_SUB' && isCurrentUserPerson(lr.substituteName, lr.substitutePersonId);
      const canApprove = (currentUser.isAdmin || currentUser.isBdh || (currentUser.role === 'TRUONG_NGANH' && currentUser.nganh === lr.branch)) &&
                         lr.approverStatus === 'PENDING' &&
                         (lr.substituteStatus === 'NONE' || lr.substituteStatus === 'ACCEPTED');

      const stBadge = lr.approverStatus === 'APPROVED' ? 'bg-emerald-500/15 text-emerald-800' :
                      lr.approverStatus === 'REJECTED' ? 'bg-rose-500/15 text-rose-800' :
                      'bg-amber-500/15 text-amber-800';

      return `
        <div class="bg-white/65 backdrop-blur-2xl p-3.5 rounded-3xl border border-white/50 space-y-2 shadow-2xs">
          <div class="flex items-center justify-between gap-2">
            <div>
              <span class="text-xs font-extrabold text-slate-900">${escapeHtml(lr.requesterName)}</span>
              <span class="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-white/80 text-slate-600 ml-1">Ngành ${escapeHtml(lr.branch)}</span>
            </div>
            <span class="text-[10px] font-bold px-2.5 py-0.5 rounded-full ${stBadge}">${escapeHtml(lr.approverStatus)}</span>
          </div>
          <p class="text-[11px] font-bold text-blue-700">${escapeHtml(lr.requestType)} • Ngày ${escapeHtml(lr.targetDate)} ${lr.sessionSlot ? `(${escapeHtml(lr.sessionSlot)})` : ''}</p>
          <p class="text-xs text-slate-700 bg-white/60 p-2.5 rounded-2xl border border-white/60">${escapeHtml(lr.reason)}</p>
          ${lr.substituteName ? `
            <p class="text-[11px] text-slate-600">
              Trưởng nhận thay: <b>${escapeHtml(lr.substituteName)}</b>
              <span class="text-[10px] font-bold px-2 py-0.5 rounded-full ml-1 ${lr.substituteStatus === 'ACCEPTED' ? 'bg-emerald-50 text-emerald-700' : lr.substituteStatus === 'DECLINED' ? 'bg-rose-50 text-rose-700' : 'bg-amber-50 text-amber-700'}">${escapeHtml(lr.substituteStatus)}</span>
            </p>
          ` : ''}
          ${isSubForMe ? `
            <div class="flex gap-2 justify-end pt-1">
              <button onclick="handleSubstituteResponse(${lr.rowIndex}, 'DECLINE')" class="px-3 py-1 rounded-full bg-rose-50 text-rose-700 text-[11px] font-bold">Chưa thể nhận</button>
              <button onclick="handleSubstituteResponse(${lr.rowIndex}, 'ACCEPT')" class="px-3 py-1 rounded-full bg-emerald-600 text-white text-[11px] font-bold">✓ Đồng ý nhận thay</button>
            </div>
          ` : ''}
          ${canApprove ? `
            <div class="flex gap-2 justify-end pt-1">
              <button onclick="handleApproveLeaveRequest(${lr.rowIndex}, 'REJECTED')" class="px-3 py-1 rounded-full bg-rose-500/15 text-rose-700 text-[11px] font-bold">Không duyệt</button>
              <button onclick="handleApproveLeaveRequest(${lr.rowIndex}, 'APPROVED')" class="px-3 py-1 rounded-full bg-blue-600 text-white text-[11px] font-bold">✓ Phê duyệt đơn</button>
            </div>
          ` : ''}
        </div>
      `;
    }).join('');
  }

  function handleSubstituteResponse(rowIndex, action) {
    showLoading('Đang gửi phản hồi nhận trực thay...');
    google.script.run
      .withSuccessHandler(res => {
        hideLoading();
        showToast(res.message, res.success ? 'success' : 'error');
        if (res.success) loadAppData();
      })
      .apiPhanHoiNhanTrucThay({ rowIndex, action, responderName: currentUser.fullName });
  }

  function handleApproveLeaveRequest(rowIndex, decision) {
    showLoading('Đang xử lý phê duyệt & đồng bộ Lịch/Chuyên cần...');
    google.script.run
      .withSuccessHandler(res => {
        hideLoading();
        showToast(res.message, res.success ? 'success' : 'error');
        if (res.success) loadAppData();
      })
      .apiDuyetDonXinPhep({ rowIndex, decision, approverName: currentUser.fullName });
  }

  // =========================================================================
  // 7. QUẢN LÝ QUỸ 5K BAN HUYNH TRƯỞNG (KHỬ TRÙNG LẶP 100% THEO PERSON ID)
  // =========================================================================
  function initBillingCycleOptions() {
    const sel = document.getElementById('duesBillingCycleSelect');
    if (!sel) return;
    const currentSelected = sel.value;
    const now = new Date();
    const monthStr = `${String(now.getMonth() + 1).padStart(2, '0')}/${now.getFullYear()}`;
    const currentWeekOfMonth = Math.min(5, Math.max(1, Math.ceil(now.getDate() / 7)));
    const defaultCycle = `Tuần ${currentWeekOfMonth} - Tháng ${monthStr}`;

    const cycleSet = new Set();
    for (let w = 1; w <= 5; w++) cycleSet.add(`Tuần ${w} - Tháng ${monthStr}`);
    (appData.quanLyQuy || []).forEach(q => { if (q.billingCycle) cycleSet.add(q.billingCycle); });

    sel.innerHTML = '';
    Array.from(cycleSet).forEach(cycle => {
      const opt = document.createElement('option');
      opt.value = cycle;
      opt.textContent = cycle;
      if (currentSelected ? cycle === currentSelected : cycle === defaultCycle) opt.selected = true;
      sel.appendChild(opt);
    });
    const customOpt = document.createElement('option');
    customOpt.value = 'CUSTOM';
    customOpt.textContent = '+ Nhập kỳ thu quỹ khác...';
    sel.appendChild(customOpt);
  }

  function getActiveBillingCycle() {
    const sel = document.getElementById('duesBillingCycleSelect');
    if (!sel) return '';
    return sel.value === 'CUSTOM' ? document.getElementById('duesCustomCycleInput').value.trim() : sel.value;
  }

  function onChangeBillingCycleSelect() {
    const sel = document.getElementById('duesBillingCycleSelect');
    const customBox = document.getElementById('customBillingCycleBox');
    if (sel.value === 'CUSTOM') {
      customBox.classList.remove('hidden');
      document.getElementById('duesCustomCycleInput').focus();
    } else {
      customBox.classList.add('hidden');
    }
    treasuryChecklistState = {};
    renderTreasuryChecklist();
  }

  function renderQuyTab() {
    renderMyPersonalDuesSummary();
    renderTreasuryHealthDashboard();
    if (currentUser && currentUser.canManageTreasury) renderTreasuryChecklist();
    renderTreasuryLedgerHistory();
  }

  function renderMyPersonalDuesSummary() {
    const el = document.getElementById('myDuesSummaryCard');
    if (!el || !currentUser) return;
    const myRecords = (appData.quanLyQuy || []).filter(r => isCurrentUserPerson(r.memberName, r.personId));
    const weeklyRate = appData.duesWeeklyRate || DUES_RATE_DEFAULT;

    let totalPaid = 0, unpaidWeeksCount = 0, prepaidCredit = 0;
    myRecords.forEach(r => {
      const amt = Number(r.amountPaid) || 0;
      if (r.paymentStatus === 'PAID') {
        totalPaid += amt;
        if (amt > weeklyRate) prepaidCredit += (amt - weeklyRate);
      } else if (r.paymentStatus === 'UNPAID' || r.paymentStatus === 'OVERDUE') {
        unpaidWeeksCount++;
      }
    });

    el.innerHTML = `
      <div class="flex items-center justify-between">
        <div>
          <span class="text-[10px] font-bold uppercase tracking-wider text-emerald-700 bg-emerald-500/15 px-2.5 py-0.5 rounded-full border border-emerald-300/60">
            Sổ Quỹ Cá Nhân (Person_ID) • ${formatVND(weeklyRate)}/Tuần
          </span>
          <h3 class="text-xs font-extrabold text-slate-900 mt-1.5">${escapeHtml(currentUser.fullName)}</h3>
        </div>
        <button onclick="switchTab('CaNhan'); switchProfileAuditSubTab('DUES');" class="text-[11px] font-semibold text-blue-600 hover:underline">
          Chi tiết <i class="fa-solid fa-chevron-right text-[9px]"></i>
        </button>
      </div>
      <div class="grid grid-cols-3 gap-2 pt-1">
        <div class="p-2.5 rounded-2xl bg-emerald-500/10 border border-emerald-200/70 text-center">
          <p class="text-[10px] font-semibold text-emerald-800">Đã đóng tích lũy</p>
          <p class="text-sm font-extrabold text-emerald-700 mt-0.5">${formatVND(totalPaid)}</p>
        </div>
        <div class="p-2.5 rounded-2xl ${unpaidWeeksCount > 0 ? 'bg-rose-500/10 border-rose-200/70' : 'bg-white/60 border-white/60'} border text-center">
          <p class="text-[10px] font-semibold ${unpaidWeeksCount > 0 ? 'text-rose-700' : 'text-slate-600'}">Tuần chưa đóng</p>
          <p class="text-sm font-extrabold ${unpaidWeeksCount > 0 ? 'text-rose-600' : 'text-slate-800'} mt-0.5">${unpaidWeeksCount} tuần (${formatVND(unpaidWeeksCount * weeklyRate)})</p>
        </div>
        <div class="p-2.5 rounded-2xl bg-blue-500/10 border border-blue-200/70 text-center">
          <p class="text-[10px] font-semibold text-blue-800">Đóng trước</p>
          <p class="text-sm font-extrabold text-blue-700 mt-0.5">${formatVND(prepaidCredit)}</p>
        </div>
      </div>
    `;
  }

  function renderTreasuryHealthDashboard() {
    const el = document.getElementById('treasuryHealthDashboard');
    if (!el) return;

    const records = appData.quanLyQuy || [];
    const branches = ['Chiên', 'Ấu', 'Thiếu', 'Nghĩa'];
    let grandTotalCollected = 0;

    // Tính tỷ lệ hoàn thành dựa trên số Person_ID thực tế (khử trùng lặp!)
    const seenPaidKeys = new Set();
    const branchStats = {};
    branches.forEach(b => {
      const realHeadcount = getDeduplicatedMasters().filter(
        m => m.nganh === b && !m.isExemptSystemAccount && m.capBac !== 'Huynh trưởng Đồng hành' && m.activityStatus === 'Đang phục vụ'
      ).length;
      branchStats[b] = { collected: 0, paidCount: 0, totalEntries: 0, headcount: realHeadcount };
    });

    records.forEach(r => {
      const b = r.branch;
      const amt = Number(r.amountPaid) || 0;
      const dedupKey = `${r.personId || getPersonKey(r.memberName)}__${normalizeText(r.billingCycle)}`;
      if (r.paymentStatus === 'PAID') {
        if (!seenPaidKeys.has(dedupKey)) {
          seenPaidKeys.add(dedupKey);
          grandTotalCollected += amt;
          if (branchStats[b]) {
            branchStats[b].collected += amt;
            branchStats[b].paidCount++;
            branchStats[b].totalEntries++;
          }
        }
      } else if (branchStats[b]) {
        branchStats[b].totalEntries++;
      }
    });

    const branchCardsHtml = branches.map(b => {
      const st = branchStats[b];
      const rate = st.totalEntries > 0 ? Math.round((st.paidCount / st.totalEntries) * 100) : 100;
      const theme = getNganhTheme(b);
      return `
        <div class="p-3 rounded-2xl border border-white/60 bg-white/55 space-y-1.5">
          <div class="flex items-center justify-between">
            <span class="text-[11px] font-bold text-slate-800">Ngành ${b} (${st.headcount} Tr.)</span>
            <span class="text-[10px] font-extrabold px-2 py-0.5 rounded-full ${theme.badge}">${rate}%</span>
          </div>
          <p class="text-xs font-extrabold text-emerald-700">${formatVND(st.collected)}</p>
          <div class="w-full h-1.5 bg-slate-200/70 rounded-full overflow-hidden">
            <div class="h-full bg-emerald-500 rounded-full" style="width:${rate}%"></div>
          </div>
        </div>
      `;
    }).join('');

    el.innerHTML = `
      <div class="flex items-center justify-between">
        <div>
          <h4 class="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
            <i class="fa-solid fa-chart-pie text-emerald-600"></i> Tổng Quan Quỹ 5k Toàn Xứ Đoàn
          </h4>
          <p class="text-[11px] text-slate-500">Tổng thu thực tế & tỷ lệ hoàn thành (đã khử trùng lặp)</p>
        </div>
        <span class="text-xs font-extrabold bg-emerald-500/15 text-emerald-800 px-3 py-1 rounded-full border border-emerald-300/60">
          ${formatVND(grandTotalCollected)}
        </span>
      </div>
      <div class="grid grid-cols-2 gap-2 pt-1">${branchCardsHtml}</div>
    `;
  }

  function getDuesEligibleMastersByBranch(branch) {
    return getDeduplicatedMasters().filter(m =>
      m.nganh === branch &&
      !m.isExemptSystemAccount &&
      m.capBac !== 'Huynh trưởng Đồng hành' &&
      m.activityStatus === 'Đang phục vụ'
    );
  }

  function renderTreasuryChecklist() {
    const container = document.getElementById('treasuryChecklistContainer');
    if (!container) return;

    const branch = document.getElementById('duesBranchSelect').value;
    const cycle = getActiveBillingCycle();
    const defaultMethod = document.getElementById('duesDefaultMethod').value || 'Cash';
    const weeklyRate = appData.duesWeeklyRate || DUES_RATE_DEFAULT;

    // CHỈ RENDER 1 DÒNG DUY NHẤT CHO MỖI PERSON_ID (VD: Maria Huỳnh Thị Ngọc Linh không bao giờ bị lặp 2 dòng!)
    const members = getDuesEligibleMastersByBranch(branch);
    if (members.length === 0) {
      container.innerHTML = `<div class="p-4 text-center text-xs text-slate-400">Không có Trưởng nào thuộc diện đóng Quỹ 5k ở Ngành ${escapeHtml(branch)}.</div>`;
      return;
    }

    const existingMap = {};
    (appData.quanLyQuy || []).forEach(r => {
      if (normalizeText(r.billingCycle) === normalizeText(cycle)) {
        const pid = r.personId || getPersonKey(r.memberName);
        if (!existingMap[pid] || r.paymentStatus === 'PAID') {
          existingMap[pid] = r;
        }
      }
    });

    container.innerHTML = members.map((m, idx) => {
      const pid = m.personId;
      const existing = existingMap[pid];
      const stateItem = treasuryChecklistState[pid] || {
        personId: pid,
        memberName: m.canonicalName,
        branch: m.nganh,
        paymentStatus: existing ? existing.paymentStatus : 'PAID',
        amountPaid: existing ? Number(existing.amountPaid) : weeklyRate,
        paymentMethod: existing ? existing.paymentMethod : defaultMethod
      };
      treasuryChecklistState[pid] = stateItem;

      const isPaid = stateItem.paymentStatus === 'PAID';
      const isOverdue = stateItem.paymentStatus === 'OVERDUE';
      const linkedTag = (m.linkedUsernames || []).length > 1 ? `<span class="text-[9px] px-1.5 py-0.5 rounded-full bg-indigo-500/10 text-indigo-700 font-bold">${m.linkedUsernames.join(' • ')}</span>` : '';

      return `
        <div class="p-3 flex items-center justify-between gap-2 ${isPaid ? 'bg-emerald-500/5' : isOverdue ? 'bg-rose-500/5' : 'bg-white/40'}">
          <div class="min-w-0 flex-1">
            <div class="flex items-center gap-1.5 flex-wrap">
              <span class="text-[10px] font-bold text-slate-400">${idx + 1}.</span>
              <span class="text-xs font-bold text-slate-800 truncate">${escapeHtml(m.canonicalName)}</span>
              ${linkedTag}
              ${existing ? `<span class="text-[9px] px-2 py-0.5 rounded-full bg-blue-500/15 text-blue-700 font-semibold">Đã lưu</span>` : ''}
            </div>
            <div class="flex items-center gap-1.5 mt-1">
              <select onchange="updateMemberChecklistStatus('${escapeHtml(pid)}', this.value)" class="text-[11px] font-bold px-2.5 py-1 rounded-xl border ${isPaid ? 'bg-emerald-600 text-white border-emerald-600' : isOverdue ? 'bg-rose-600 text-white border-rose-600' : 'bg-amber-100 text-amber-800 border-amber-300'}">
                <option value="PAID" ${stateItem.paymentStatus === 'PAID' ? 'selected' : ''}>PAID (Đã đóng)</option>
                <option value="UNPAID" ${stateItem.paymentStatus === 'UNPAID' ? 'selected' : ''}>UNPAID (Chưa đóng)</option>
                <option value="OVERDUE" ${stateItem.paymentStatus === 'OVERDUE' ? 'selected' : ''}>OVERDUE (Quá hạn)</option>
              </select>
              <select onchange="updateMemberChecklistAmount('${escapeHtml(pid)}', this.value)" ${!isPaid ? 'disabled' : ''} class="text-[11px] font-bold px-2.5 py-1 rounded-xl border border-white/60 bg-white/80 text-slate-700">
                <option value="5000" ${stateItem.amountPaid === 5000 ? 'selected' : ''}>5.000đ (1 tuần)</option>
                <option value="10000" ${stateItem.amountPaid === 10000 ? 'selected' : ''}>10.000đ (2 tuần)</option>
                <option value="15000" ${stateItem.amountPaid === 15000 ? 'selected' : ''}>15.000đ (3 tuần)</option>
                <option value="20000" ${stateItem.amountPaid === 20000 ? 'selected' : ''}>20.000đ (1 tháng)</option>
                <option value="0" ${stateItem.amountPaid === 0 ? 'selected' : ''}>0đ</option>
              </select>
            </div>
          </div>
          <button type="button" onclick="handleQuickSaveSingleMemberDues('${escapeHtml(pid)}')" class="px-3 py-1.5 rounded-full bg-white/80 hover:bg-emerald-100 border border-white/60 text-slate-700 hover:text-emerald-800 text-[10px] font-bold shrink-0 transition">
            <i class="fa-solid fa-check mr-0.5"></i>Lưu
          </button>
        </div>
      `;
    }).join('');
  }

  function updateMemberChecklistStatus(personId, status) {
    if (!treasuryChecklistState[personId]) return;
    treasuryChecklistState[personId].paymentStatus = status;
    if (status !== 'PAID') treasuryChecklistState[personId].amountPaid = 0;
    else if (treasuryChecklistState[personId].amountPaid === 0) treasuryChecklistState[personId].amountPaid = appData.duesWeeklyRate || DUES_RATE_DEFAULT;
    renderTreasuryChecklist();
  }

  function updateMemberChecklistAmount(personId, amount) {
    if (!treasuryChecklistState[personId]) return;
    treasuryChecklistState[personId].amountPaid = Number(amount);
  }

  function markAllChecklistStatus(status) {
    const branch = document.getElementById('duesBranchSelect').value;
    const defaultMethod = document.getElementById('duesDefaultMethod').value || 'Cash';
    const weeklyRate = appData.duesWeeklyRate || DUES_RATE_DEFAULT;
    getDuesEligibleMastersByBranch(branch).forEach(m => {
      treasuryChecklistState[m.personId] = {
        personId: m.personId,
        memberName: m.canonicalName,
        branch: m.nganh,
        paymentStatus: status,
        amountPaid: status === 'PAID' ? weeklyRate : 0,
        paymentMethod: defaultMethod
      };
    });
    renderTreasuryChecklist();
    showToast(`Đã đánh dấu tất cả Trưởng Ngành ${branch} là [${status}]. Nhấn "Chốt Sổ Thu Quỹ" để lưu!`, 'info');
  }

  function handleQuickSaveSingleMemberDues(personId) {
    const cycle = getActiveBillingCycle();
    if (!cycle) {
      showToast('Vui lòng chọn hoặc nhập Kỳ thu quỹ!', 'warning');
      return;
    }
    const item = treasuryChecklistState[personId];
    if (!item) return;
    const method = document.getElementById('duesDefaultMethod').value || 'Cash';
    showLoading(`Đang lưu Quỹ 5k cho ${item.memberName}...`);
    google.script.run
      .withSuccessHandler(res => {
        hideLoading();
        showToast(res.message, res.success ? 'success' : 'error');
        if (res.success) loadAppData();
      })
      .apiGhiNhanThuQuy(currentUser.role, currentUser.nganh, currentUser.fullName, currentUser.roleTitle, {
        billingCycle: cycle,
        personId: item.personId,
        memberName: item.memberName,
        branch: item.branch,
        amountPaid: item.amountPaid,
        paymentStatus: item.paymentStatus,
        paymentMethod: method
      });
  }

  function handleSaveBatchDues() {
    const branch = document.getElementById('duesBranchSelect').value;
    const cycle = getActiveBillingCycle();
    const method = document.getElementById('duesDefaultMethod').value || 'Cash';
    if (!cycle) {
      showToast('Vui lòng chọn hoặc nhập Kỳ thu quỹ!', 'warning');
      return;
    }
    const members = getDuesEligibleMastersByBranch(branch);
    const items = members.map(m => {
      const st = treasuryChecklistState[m.personId] || {
        personId: m.personId,
        memberName: m.canonicalName,
        branch,
        paymentStatus: 'PAID',
        amountPaid: appData.duesWeeklyRate || DUES_RATE_DEFAULT
      };
      return {
        personId: m.personId,
        memberName: m.canonicalName,
        branch,
        paymentStatus: st.paymentStatus,
        amountPaid: st.paymentStatus === 'PAID' ? Number(st.amountPaid) : 0,
        paymentMethod: method
      };
    });

    askConfirm('Chốt sổ thu Quỹ 5k Chi đoàn', `Hệ thống sẽ chốt Quỹ 5k kỳ [${cycle}] cho ${items.length} Trưởng (đã gộp theo Person_ID) thuộc Ngành ${branch}. Tiếp tục?`, () => {
      showLoading('Đang chốt sổ Quỹ 5k hàng loạt...');
      google.script.run
        .withSuccessHandler(res => {
          hideLoading();
          showToast(res.message, res.success ? 'success' : 'error');
          if (res.success) loadAppData();
        })
        .apiChotThuQuyHangLoat(currentUser.role, currentUser.nganh, currentUser.fullName, currentUser.roleTitle, {
          branch,
          billingCycle: cycle,
          items
        });
    });
  }

  function handleSendDuesReminder() {
    const branch = document.getElementById('duesBranchSelect').value;
    const cycle = getActiveBillingCycle();
    if (!cycle) {
      showToast('Vui lòng chọn Kỳ thu quỹ cần nhắc!', 'warning');
      return;
    }
    askConfirm('Nhắc nhẹ đóng Quỹ 5k', `Gửi thông báo bác ái qua Chuông & Email tới các Trưởng Ngành ${branch} chưa hoàn tất Quỹ 5k kỳ [${cycle}]?`, () => {
      showLoading('Đang gửi lời nhắc Quỹ 5k...');
      google.script.run
        .withSuccessHandler(res => {
          hideLoading();
          showToast(res.message, res.success ? 'success' : 'error');
        })
        .apiGuiNhacQuy5k({ callerName: currentUser.fullName, branch, billingCycle: cycle });
    });
  }

  function copyTreasuryArrearsReport() {
    const branch = document.getElementById('duesBranchSelect').value;
    const cycle = getActiveBillingCycle() || 'Tuần hiện tại';
    const members = getDuesEligibleMastersByBranch(branch);
    const paidList = [], unpaidList = [];
    let totalCollectedCycle = 0;

    members.forEach(m => {
      const st = treasuryChecklistState[m.personId];
      if (st && st.paymentStatus === 'PAID') {
        paidList.push(`  ✅ ${m.canonicalName} (${formatVND(st.amountPaid)})`);
        totalCollectedCycle += Number(st.amountPaid || 0);
      } else {
        unpaidList.push(`  ⏳ ${m.canonicalName}`);
      }
    });

    const lines = [
      `BÁO CÁO QUỸ 5K BAN HUYNH TRƯỞNG NGÀNH ${branch.toUpperCase()}`,
      `Kỳ thu: ${cycle} (Định mức: 5.000đ/tuần)`,
      `────────────────────`,
      `ĐÃ ĐÓNG (${paidList.length}/${members.length} - Tổng: ${formatVND(totalCollectedCycle)}):`,
      ...(paidList.length ? paidList : ['  (Chưa có)']),
      `────────────────────`,
      `THÂN MỜI HOÀN TẤT (${unpaidList.length}):`,
      ...(unpaidList.length ? unpaidList : ['  🎉 Quý Trưởng đã hoàn tất đầy đủ!'])
    ];
    navigator.clipboard.writeText(lines.join('\n'))
      .then(() => showToast(`Đã copy báo cáo Quỹ 5k Ngành ${branch}!`, 'success'))
      .catch(() => showToast('Không thể sao chép.', 'error'));
  }

  function handlePreviewMergeDues() {
    showLoading('Đang rà soát các dòng Quỹ 5k trùng lặp theo Person_ID...');
    google.script.run
      .withSuccessHandler(res => {
        hideLoading();
        if (!res.success) {
          showToast(res.message, 'error');
          return;
        }
        const p = res.preview;
        const body = document.getElementById('mergeDuesPreviewBody');
        const btnConfirm = document.getElementById('btnConfirmExecuteMergeDues');
        if (p.totalGroupsAffected === 0 && p.rowsToNormalizeCount === 0) {
          body.innerHTML = `<div class="p-4 text-center text-emerald-700 font-bold bg-emerald-50 rounded-2xl">🎉 Tuyệt vời! Dữ liệu Sổ Quỹ 5k hoàn toàn sạch, không có dòng trùng lặp giữa các tài khoản!</div>`;
          if (btnConfirm) btnConfirm.classList.add('hidden');
        } else {
          if (btnConfirm) btnConfirm.classList.remove('hidden');
          body.innerHTML = `
            <div class="p-3 rounded-2xl bg-purple-50 border border-purple-200 space-y-1">
              <p class="font-bold text-purple-900">Kết quả rà soát:</p>
              <p>• Nhóm bị tách đôi cùng người & kỳ: <b>${p.totalGroupsAffected}</b></p>
              <p>• Số dòng trùng sẽ hợp nhất (xóa dòng dư, giữ lịch sử): <b>${p.rowsToDeleteCount}</b></p>
              <p>• Tổng số dòng cần gắn/chuẩn hóa Person_ID: <b>${p.rowsToNormalizeCount}</b></p>
            </div>
            <div class="space-y-1.5">
              ${(p.duplicateGroups || []).map(g => `
                <div class="p-2.5 rounded-2xl bg-slate-50 border border-slate-200">
                  <p class="font-bold text-slate-900">${escapeHtml(g.canonicalName)} • ${escapeHtml(g.billingCycle)}</p>
                  <p class="text-[11px] text-slate-600">Tên gốc cũ: ${escapeHtml(g.rawNames.join(' + '))}</p>
                  <p class="text-[11px] text-emerald-700 font-semibold">Sau gộp: ${g.mergedStatus} (${formatVND(g.mergedAmount)}) • Giữ dòng #${g.keptRowIndex}</p>
                </div>
              `).join('')}
            </div>
          `;
        }
        document.getElementById('mergeDuesPreviewModal').classList.remove('hidden');
      })
      .withFailureHandler(err => {
        hideLoading();
        showToast('Lỗi: ' + err.message, 'error');
      })
      .apiPreviewMergeDuplicateDues();
  }

  function closeMergeDuesModal() {
    document.getElementById('mergeDuesPreviewModal').classList.add('hidden');
  }

  function handleExecuteMergeDues() {
    showLoading('Đang thực thi hợp nhất Quỹ 5k theo Master Person ID...');
    google.script.run
      .withSuccessHandler(res => {
        hideLoading();
        showToast(res.message, res.success ? 'success' : 'error');
        if (res.success) {
          closeMergeDuesModal();
          loadAppData();
        }
      })
      .apiExecuteMergeDuplicateDues();
  }

  function renderTreasuryLedgerHistory() {
    const container = document.getElementById('treasuryHistoryContainer');
    if (!container) return;
    const statusFilter = document.getElementById('filterQuyStatus').value;
    const branchFilter = document.getElementById('filterQuyBranch').value;
    const kw = normalizeText(document.getElementById('searchQuyMember').value);

    const filtered = (appData.quanLyQuy || []).filter(r => {
      if (statusFilter !== 'ALL' && r.paymentStatus !== statusFilter) return false;
      if (branchFilter !== 'ALL' && r.branch !== branchFilter) return false;
      if (kw) {
        const matchName = normalizeText(r.memberName).includes(kw);
        const matchCycle = normalizeText(r.billingCycle).includes(kw);
        const matchTx = normalizeText(r.transactionId).includes(kw);
        if (!matchName && !matchCycle && !matchTx) return false;
      }
      return true;
    });

    if (filtered.length === 0) {
      container.innerHTML = `<div class="bg-white/60 backdrop-blur-2xl p-5 rounded-3xl border border-white/50 text-center text-xs text-slate-400">Chưa có giao dịch Quỹ 5k nào khớp bộ lọc.</div>`;
      return;
    }

    const canManage = currentUser && currentUser.canManageTreasury;
    container.innerHTML = filtered.slice(0, 60).map(item => {
      const statusBadge = item.paymentStatus === 'PAID' ? 'bg-emerald-500/15 text-emerald-800 border-emerald-300/60' :
                          item.paymentStatus === 'OVERDUE' ? 'bg-rose-500/15 text-rose-800 border-rose-300/60' :
                          'bg-amber-500/15 text-amber-800 border-amber-300/60';
      const canDeleteRow = canManage && (currentUser.isAdmin || currentUser.isBdh || currentUser.canManageAllTreasuryBranches || item.branch === currentUser.nganh);
      return `
        <div class="bg-white/65 backdrop-blur-2xl p-3.5 rounded-3xl border border-white/50 flex items-center justify-between gap-2 shadow-2xs">
          <div class="min-w-0 flex-1 space-y-0.5">
            <div class="flex items-center gap-1.5 flex-wrap">
              <span class="text-[10px] font-bold px-2.5 py-0.5 rounded-full border ${statusBadge}">${escapeHtml(item.paymentStatus)}</span>
              <span class="text-xs font-bold text-slate-900">${escapeHtml(item.memberName)}</span>
              <span class="text-[10px] text-slate-500 font-semibold">• Ngành ${escapeHtml(item.branch)}</span>
            </div>
            <p class="text-[11px] text-slate-600">Kỳ: <b>${escapeHtml(item.billingCycle)}</b> • Số tiền: <b class="text-emerald-700">${formatVND(item.amountPaid)}</b> (${escapeHtml(item.paymentMethod)})</p>
            <p class="text-[10px] text-slate-400">Mã GD: <span class="font-mono">${escapeHtml(item.transactionId)}</span> • ${escapeHtml(item.timestamp)} • Thu bởi: ${escapeHtml(item.recordedBy)}</p>
          </div>
          ${canDeleteRow ? `<button onclick="handleDeleteQuyRow(${item.rowIndex})" class="text-slate-300 hover:text-rose-600 p-1.5 text-xs shrink-0"><i class="fa-solid fa-trash-can"></i></button>` : ''}
        </div>
      `;
    }).join('');
  }

  function handleDeleteQuyRow(rowIndex) {
    askConfirm('Xóa giao dịch Quỹ 5k', 'Bạn có chắc muốn xóa giao dịch quỹ này?', () => {
      showLoading('Đang xóa...');
      google.script.run
        .withSuccessHandler(res => {
          hideLoading();
          showToast(res.message, res.success ? 'success' : 'error');
          if (res.success) loadAppData();
        })
        .apiXoaGiaoDichQuy(currentUser.role, currentUser.nganh, currentUser.fullName, currentUser.roleTitle, rowIndex);
    });
  }

  // =========================================================================
  // 8. TRANG CÁ NHÂN TRƯỞNG (PROFILE & CUSTOMIZER STUDIO)
  // =========================================================================
  function getStatusStatePresentation(stateCodeOrLabel) {
    const raw = String(stateCodeOrLabel || 'GOOD').toUpperCase();
    if (raw.includes('SUSPENDED') || raw.includes('TẠM NGƯNG')) return { code: 'SUSPENDED', label: 'TẠM NGƯNG', badgeClass: 'bg-rose-50 text-rose-700 border-rose-300', barColor: 'bg-rose-500' };
    if (raw.includes('NEEDS_IMPROVEMENT') || raw.includes('CẦN CỐ GẮNG')) return { code: 'NEEDS_IMPROVEMENT', label: 'CẦN CỐ GẮNG', badgeClass: 'bg-amber-50 text-amber-700 border-amber-300', barColor: 'bg-amber-500' };
    if (raw.includes('SATISFACTORY') || raw.includes('ĐẠT')) return { code: 'SATISFACTORY', label: 'ĐẠT CHUẨN', badgeClass: 'bg-blue-50 text-blue-700 border-blue-300', barColor: 'bg-blue-500' };
    return { code: 'GOOD', label: 'GƯƠNG MẪU • TỐT', badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-300', barColor: 'bg-emerald-500' };
  }

  function renderCaNhan() {
    if (!currentUser) return;
    const masters = getDeduplicatedMasters();
    const member = masters.find(m => m.personId === currentUser.personId || normalizeSaintAndFullNameClient(m.canonicalName) === normalizeSaintAndFullNameClient(currentUser.fullName)) || {
      personId: currentUser.personId || getPersonKey(currentUser.fullName),
      canonicalName: currentUser.fullName,
      baptismalName: currentUser.baptismalName || '',
      nganh: currentUser.nganh || 'Chung',
      capBac: currentUser.capBac || 'Dự trưởng',
      roleTitle: currentUser.roleTitle || 'Trưởng',
      status: currentUser.status || 'Tốt',
      email: currentUser.email || '',
      phone: currentUser.phone || '',
      avatarUrl: currentUser.avatarUrl || '',
      feastDay: currentUser.feastDay || '',
      birthDate: currentUser.birthDate || '',
      promiseDate: currentUser.promiseDate || '',
      catechismClass: currentUser.catechismClass || '',
      linkedUsernames: currentUser.linkedUsernames || [currentUser.username],
      busyFixed: '',
      busyDates: '',
      canWeekday: true,
      diligenceScore: 90,
      totalDuesPaid: 0,
      promotionNotes: ''
    };

    const tk = (appData.thongKe || []).find(t => t.personId === member.personId || normalizeSaintAndFullNameClient(t.name) === normalizeSaintAndFullNameClient(member.canonicalName)) || {
      logCount: 0, currentCount: 0, total: 0, diligenceScore: member.diligenceScore ?? 90, promotionEligible: 'Đủ điều kiện', totalDuesPaid: member.totalDuesPaid ?? 0
    };

    const activeAvatarUrl = member.avatarUrl || currentUser.avatarUrl || LOGO_URL;
    document.getElementById('myProfileAvatar').src = activeAvatarUrl;
    if (document.getElementById('customizerAvatarPreview')) document.getElementById('customizerAvatarPreview').src = activeAvatarUrl;

    const coverEl = document.getElementById('myProfileCoverBanner');
    if (coverEl) {
      let coverGrad = 'from-blue-600 via-indigo-600 to-blue-700';
      if (currentUser.role === 'THU_QUY' || currentUser.isTreasurer) coverGrad = 'from-emerald-600 via-teal-600 to-cyan-700';
      else if (member.nganh === 'Chiên') coverGrad = 'from-pink-600 via-rose-500 to-pink-700';
      else if (member.nganh === 'Ấu') coverGrad = 'from-emerald-600 via-teal-500 to-emerald-700';
      else if (member.nganh === 'Thiếu') coverGrad = 'from-blue-600 via-indigo-600 to-blue-700';
      else if (member.nganh === 'Nghĩa') coverGrad = 'from-amber-500 via-orange-500 to-amber-600';
      else if (member.nganh === 'Hiệp') coverGrad = 'from-violet-600 via-purple-600 to-indigo-700';
      coverEl.className = `h-24 bg-gradient-to-r ${coverGrad} px-4 pt-3 flex items-start justify-between relative`;
    }

    const stPres = getStatusStatePresentation(member.status);
    const stateBadge = document.getElementById('myProfileStateBadge');
    if (stateBadge) {
      stateBadge.className = `text-[10px] font-extrabold px-2.5 py-0.5 rounded-full bg-white/95 shadow-2xs border ${stPres.badgeClass}`;
      stateBadge.textContent = stPres.label;
    }

    document.getElementById('myProfileBranchBadge').textContent = member.nganh === 'Tất cả' ? 'Toàn Xứ Đoàn' : `Ngành ${member.nganh || 'Chung'}`;
    document.getElementById('myProfileFullName').textContent = member.canonicalName;
    document.getElementById('myProfileRoleText').textContent = `${member.capBac || 'Dự trưởng'} • ${member.roleTitle || 'Trưởng'}`;

    const linkedBadge = document.getElementById('myProfileLinkedBadge');
    if (linkedBadge) {
      const accounts = member.linkedUsernames || [];
      if (accounts.length > 0) {
        linkedBadge.textContent = `Tài khoản liên kết (${accounts.length}): ${accounts.join(' • ')}`;
        linkedBadge.classList.remove('hidden');
      } else {
        linkedBadge.classList.add('hidden');
      }
    }

    const chipsEl = document.getElementById('myProfileQuickInfoChips');
    if (chipsEl) {
      chipsEl.innerHTML = `
        <div class="p-2.5 rounded-2xl bg-white/60 border border-white/60 flex items-center gap-2 min-w-0">
          <div class="w-7 h-7 rounded-xl bg-blue-500/15 text-blue-600 flex items-center justify-center text-xs shrink-0"><i class="fa-solid fa-cross"></i></div>
          <div class="min-w-0"><p class="text-[9px] font-semibold uppercase text-slate-400">Tên Thánh & Bổn Mạng</p><p class="text-xs font-bold text-slate-800 truncate">${escapeHtml(member.baptismalName || '—')} ${member.feastDay ? `(${escapeHtml(member.feastDay)})` : ''}</p></div>
        </div>
        <div class="p-2.5 rounded-2xl bg-white/60 border border-white/60 flex items-center gap-2 min-w-0">
          <div class="w-7 h-7 rounded-xl bg-emerald-500/15 text-emerald-600 flex items-center justify-center text-xs shrink-0"><i class="fa-solid fa-book-bible"></i></div>
          <div class="min-w-0"><p class="text-[9px] font-semibold uppercase text-slate-400">Lớp Giáo Lý phụ trách</p><p class="text-xs font-bold text-slate-800 truncate">${escapeHtml(member.catechismClass || 'Chưa phân lớp')}</p></div>
        </div>
        <div class="p-2.5 rounded-2xl bg-white/60 border border-white/60 flex items-center gap-2 min-w-0">
          <div class="w-7 h-7 rounded-xl bg-amber-500/15 text-amber-600 flex items-center justify-center text-xs shrink-0"><i class="fa-solid fa-phone"></i></div>
          <div class="min-w-0"><p class="text-[9px] font-semibold uppercase text-slate-400">SĐT & Ngày Tuyên Hứa</p><p class="text-[11px] font-bold text-slate-700 truncate">${escapeHtml(member.phone || '—')} ${member.promiseDate ? `• TH: ${escapeHtml(member.promiseDate)}` : ''}</p></div>
        </div>
        <div class="p-2.5 rounded-2xl bg-white/60 border border-white/60 flex items-center gap-2 min-w-0">
          <div class="w-7 h-7 rounded-xl bg-purple-500/15 text-purple-600 flex items-center justify-center text-xs shrink-0"><i class="fa-solid fa-calendar-week"></i></div>
          <div class="min-w-0"><p class="text-[9px] font-semibold uppercase text-slate-400">Chế độ trực</p><p class="text-[11px] font-bold text-slate-800 truncate">${member.canWeekday !== false ? 'Cả tuần (T2 ➔ CN)' : 'Hệ ĐH (Chỉ CN)'}</p></div>
        </div>
      `;
    }

    document.getElementById('selfBaptismal').value = member.baptismalName || '';
    document.getElementById('selfPhone').value = member.phone || '';
    document.getElementById('selfEmail').value = member.email || '';
    document.getElementById('selfAvatarUrl').value = member.avatarUrl || '';
    if (document.getElementById('selfFeastDay')) document.getElementById('selfFeastDay').value = member.feastDay || '';
    if (document.getElementById('selfBirthDate')) document.getElementById('selfBirthDate').value = member.birthDate || '';
    if (document.getElementById('selfPromiseDate')) document.getElementById('selfPromiseDate').value = member.promiseDate || '';
    if (document.getElementById('selfCatechismClass')) document.getElementById('selfCatechismClass').value = member.catechismClass || '';

    const engineEl = document.getElementById('myPromotionEngineCard');
    if (engineEl) {
      const score = Number(tk.diligenceScore ?? 90);
      const totalShifts = Number(tk.total || 0);
      const overallPct = stPres.code === 'SUSPENDED' ? 0 : Math.min(100, Math.round((score / 75) * 60) + Math.min(40, Math.round((Math.min(totalShifts, 4) / 4) * 40)));
      engineEl.innerHTML = `
        <div class="flex items-center justify-between">
          <div>
            <h4 class="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5"><i class="fa-solid fa-gauge-high text-blue-600"></i> Lượng Giá Tinh Thần Phụng Sự</h4>
            <p class="text-[11px] text-slate-500">Đồng bộ Điểm Chuyên Cần & Quỹ 5k theo Master Person ID</p>
          </div>
          <span class="text-xs font-extrabold px-3 py-1 rounded-full bg-blue-500/15 text-blue-700 border border-blue-200/70">${overallPct}%</span>
        </div>
        <div class="w-full h-2.5 bg-white/70 rounded-full overflow-hidden p-0.5 border border-white/60">
          <div class="h-full ${stPres.barColor} rounded-full transition-all duration-500" style="width: ${overallPct}%"></div>
        </div>
        <div class="grid grid-cols-3 gap-2 pt-1">
          <div class="p-2.5 rounded-2xl bg-white/60 border border-white/60 text-center"><p class="text-[10px] font-semibold text-slate-500">Điểm Chuyên Cần</p><p class="text-sm font-extrabold text-emerald-600 mt-0.5">${score} / 100đ</p></div>
          <div class="p-2.5 rounded-2xl bg-white/60 border border-white/60 text-center"><p class="text-[10px] font-semibold text-slate-500">Ca trực tích lũy</p><p class="text-sm font-extrabold text-blue-600 mt-0.5">${totalShifts} ca</p></div>
          <div class="p-2.5 rounded-2xl bg-white/60 border border-white/60 text-center"><p class="text-[10px] font-semibold text-slate-500">Quỹ 5k đã đóng</p><p class="text-xs font-extrabold text-emerald-700 mt-1">${formatVND(tk.totalDuesPaid || 0)}</p></div>
        </div>
        ${member.promotionNotes ? `<div class="text-[11px] text-slate-600 bg-amber-500/10 border border-amber-200/70 p-3 rounded-2xl"><b>Nhận xét BĐH:</b> ${escapeHtml(member.promotionNotes)}</div>` : ''}
      `;
    }

    profileInlineFixedDaysSet = new Set((member.busyFixed || '').split(/[,;|]/).map(s => s.trim().toUpperCase()).filter(Boolean));
    renderProfileInlineFixedButtons();
    document.getElementById('profileBusyDatesInput').value = member.busyDates || '';
    renderProfileBusyDateChipsFromInput();
    setProfileWeekdayMode(member.canWeekday !== false);
    renderProfileAuditHistory();
    if (window.BMBS_V4 && typeof window.BMBS_V4.onProfileRendered === 'function') {
      window.BMBS_V4.onProfileRendered(member, currentUser);
    }
  }

  function openProfileCustomizer(mode) {
    const box = document.getElementById('profileCustomizerBox');
    if (!box) return;
    box.classList.remove('hidden');
    switchProfileCustomizerTab(mode || 'IDENTITY');
    setTimeout(() => box.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 60);
  }

  function closeProfileCustomizer() {
    const box = document.getElementById('profileCustomizerBox');
    if (box) box.classList.add('hidden');
  }

  function switchProfileCustomizerTab(mode) {
    const pIdentity = document.getElementById('custPanelIdentity');
    const pAvail = document.getElementById('custPanelAvailability');
    const btnIdentity = document.getElementById('tabBtnCustIdentity');
    const btnAvail = document.getElementById('tabBtnCustAvailability');
    if (mode === 'AVAILABILITY' && currentUser && currentUser.role !== 'HT_DONG_HANH' && !currentUser.isClergy) {
      pIdentity.classList.add('hidden');
      pAvail.classList.remove('hidden');
      btnAvail.className = 'py-2 px-3 rounded-xl text-xs font-bold bg-white text-blue-700 shadow-2xs transition flex items-center justify-center gap-1.5';
      btnIdentity.className = 'py-2 px-3 rounded-xl text-xs font-semibold text-slate-600 hover:text-slate-900 transition flex items-center justify-center gap-1.5';
    } else {
      pAvail.classList.add('hidden');
      pIdentity.classList.remove('hidden');
      btnIdentity.className = 'py-2 px-3 rounded-xl text-xs font-bold bg-white text-blue-700 shadow-2xs transition flex items-center justify-center gap-1.5';
      btnAvail.className = 'py-2 px-3 rounded-xl text-xs font-semibold text-slate-600 hover:text-slate-900 transition flex items-center justify-center gap-1.5';
    }
  }

  function previewCustomAvatarUrl(url) {
    const previewEl = document.getElementById('customizerAvatarPreview');
    if (previewEl) previewEl.src = String(url || '').trim() || LOGO_URL;
  }

  function selectPresetAvatarTheme(hexColor) {
    if (!currentUser) return;
    const shortName = String(currentUser.fullName || 'HT').trim().split(/\s+/).slice(-2).join(' ');
    const presetUrl = `https://ui-avatars.com/api/?name=${encodeURIComponent(shortName)}&background=${hexColor}&color=fff&size=256&bold=true`;
    document.getElementById('selfAvatarUrl').value = presetUrl;
    previewCustomAvatarUrl(presetUrl);
    showToast('Đã chọn mẫu Avatar! Nhấn "Lưu Tùy Chỉnh Hồ Sơ" để áp dụng.', 'info');
  }

  function resetMyAvatarToDefault() {
    document.getElementById('selfAvatarUrl').value = '';
    previewCustomAvatarUrl(LOGO_URL);
  }

  function selectQuickSaintName(saintName) {
    const el = document.getElementById('selfBaptismal');
    if (el) { el.value = saintName; el.focus(); }
  }

  function addProfileBusyDateFromPicker() {
    const picker = document.getElementById('profileBusyDatePicker');
    if (!picker || !picker.value) {
      showToast('Vui lòng chọn một ngày trên lịch!', 'warning');
      return;
    }
    const parts = picker.value.split('-');
    if (parts.length !== 3) return;
    const formatted = `${parts[2]}/${parts[1]}`;
    const inputEl = document.getElementById('profileBusyDatesInput');
    const tokens = (inputEl.value || '').split(/[,;|]/).map(s => s.trim()).filter(Boolean);
    if (!tokens.includes(formatted)) {
      tokens.push(formatted);
      inputEl.value = tokens.join(', ');
      renderProfileBusyDateChipsFromInput();
    }
    picker.value = '';
  }

  function renderProfileBusyDateChipsFromInput() {
    const inputEl = document.getElementById('profileBusyDatesInput');
    const chipsContainer = document.getElementById('profileBusyDateChips');
    if (!inputEl || !chipsContainer) return;
    const tokens = (inputEl.value || '').split(/[,;|]/).map(s => s.trim()).filter(Boolean);
    if (tokens.length === 0) {
      chipsContainer.innerHTML = `<span class="text-[10px] text-slate-400 italic">Chưa có ngày bận đột xuất nào trong tháng.</span>`;
      return;
    }
    chipsContainer.innerHTML = tokens.map(t => `
      <span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-rose-500/15 text-rose-800 text-[11px] font-bold border border-rose-300/60">
        <span>${escapeHtml(t)}</span>
        <button type="button" onclick="removeProfileBusyDateChip('${escapeHtml(t)}')" class="ml-0.5 text-rose-500 hover:text-rose-900 font-extrabold">×</button>
      </span>
    `).join('');
  }

  function removeProfileBusyDateChip(tokenToRemove) {
    const inputEl = document.getElementById('profileBusyDatesInput');
    if (!inputEl) return;
    inputEl.value = (inputEl.value || '').split(/[,;|]/).map(s => s.trim()).filter(s => s && s !== tokenToRemove).join(', ');
    renderProfileBusyDateChipsFromInput();
  }

  function setProfileWeekdayMode(canWeekdayBool) {
    const checkEl = document.getElementById('profileCanWeekdayCheck');
    const btnFull = document.getElementById('btnModeFullWeek');
    const btnSun = document.getElementById('btnModeSundayOnly');
    if (checkEl) checkEl.checked = Boolean(canWeekdayBool);
    if (btnFull && btnSun) {
      if (canWeekdayBool) {
        btnFull.className = 'p-3 rounded-3xl border-2 border-emerald-500 bg-emerald-50/70 text-left transition';
        btnSun.className = 'p-3 rounded-3xl border border-white/60 bg-white/70 text-left transition';
      } else {
        btnSun.className = 'p-3 rounded-3xl border-2 border-indigo-500 bg-indigo-50/70 text-left transition';
        btnFull.className = 'p-3 rounded-3xl border border-white/60 bg-white/70 text-left transition';
      }
    }
  }

  function toggleProfileFixedDay(day) {
    if (profileInlineFixedDaysSet.has(day)) profileInlineFixedDaysSet.delete(day);
    else profileInlineFixedDaysSet.add(day);
    renderProfileInlineFixedButtons();
  }

  function renderProfileInlineFixedButtons() {
    document.querySelectorAll('.prof-avail-btn').forEach(btn => {
      const d = btn.dataset.day;
      btn.className = profileInlineFixedDaysSet.has(d)
        ? 'prof-avail-btn py-2 rounded-2xl text-xs font-bold border-2 border-rose-500 bg-rose-50 text-rose-700 shadow-2xs'
        : 'prof-avail-btn py-2 rounded-2xl text-xs font-bold border border-white/60 bg-white/75 text-slate-600';
    });
  }

  function handleSaveSelfProfileIdentity() {
    if (!currentUser) return;
    const extPayload =
      window.BMBS_V4 && typeof window.BMBS_V4.collectExtendedProfilePayload === 'function'
        ? window.BMBS_V4.collectExtendedProfilePayload()
        : {};
    const payload = {
      ...extPayload,
      personId: currentUser.personId,
      name: currentUser.fullName,
      baptismalName: document.getElementById('selfBaptismal').value.trim(),
      phone: document.getElementById('selfPhone').value.trim(),
      email: document.getElementById('selfEmail').value.trim(),
      avatarUrl: document.getElementById('selfAvatarUrl').value.trim(),
      feastDay: document.getElementById('selfFeastDay')?.value.trim() || '',
      birthDate: document.getElementById('selfBirthDate')?.value.trim() || '',
      promiseDate: document.getElementById('selfPromiseDate')?.value.trim() || '',
      catechismClass: document.getElementById('selfCatechismClass')?.value.trim() || ''
    };
    showLoading('Đang lưu & đồng bộ Hồ sơ Trưởng...');
    google.script.run
      .withSuccessHandler(res => {
        hideLoading();
        showToast(res.message, res.success ? 'success' : 'error');
        if (res.success) {
          if (res.updatedProfile) {
            Object.assign(currentUser, {
              fullName: res.updatedProfile.canonicalName || currentUser.fullName,
              baptismalName: res.updatedProfile.baptismalName ?? currentUser.baptismalName,
              phone: res.updatedProfile.phone ?? currentUser.phone,
              email: res.updatedProfile.email ?? currentUser.email,
              avatarUrl: res.updatedProfile.avatarUrl ?? currentUser.avatarUrl,
              feastDay: res.updatedProfile.feastDay ?? currentUser.feastDay,
              birthDate: res.updatedProfile.birthDate ?? currentUser.birthDate,
              promiseDate: res.updatedProfile.promiseDate ?? currentUser.promiseDate,
              catechismClass: res.updatedProfile.catechismClass ?? currentUser.catechismClass,
              gender: res.updatedProfile.gender ?? currentUser.gender,
              address: res.updatedProfile.address ?? currentUser.address,
              emergencyPhone: res.updatedProfile.emergencyPhone ?? currentUser.emergencyPhone,
              emergencyContactName: res.updatedProfile.emergencyContactName ?? currentUser.emergencyContactName,
              trainingLevel: res.updatedProfile.trainingLevel ?? currentUser.trainingLevel,
              talents: res.updatedProfile.talents ?? currentUser.talents,
              personalBio: res.updatedProfile.personalBio ?? currentUser.personalBio
            });
            (appData.danhSach || []).forEach(d => {
              if (d.personId === currentUser.personId) {
                Object.assign(d, res.updatedProfile);
              }
            });
            try {
              if (localStorage.getItem(STORAGE_KEY_USER)) {
                localStorage.setItem(STORAGE_KEY_USER, JSON.stringify(currentUser));
              }
            } catch (e) {}
            renderCaNhan();
          }
          closeProfileCustomizer();
          loadAppData();
        }
      })
      .withFailureHandler(err => {
        hideLoading();
        showToast('Lỗi: ' + err.message, 'error');
      })
      .apiCapNhatHoSoCaNhanSelfService(currentUser.fullName, payload);
  }

  function handleSaveProfileAvailabilityInline() {
    if (!currentUser) return;
    const busyFixed = Array.from(profileInlineFixedDaysSet).join(', ');
    const busyDates = document.getElementById('profileBusyDatesInput').value.trim();
    const canWeekday = document.getElementById('profileCanWeekdayCheck').checked;
    showLoading('Đang lưu cấu hình lịch bận...');
    google.script.run
      .withSuccessHandler(res => {
        hideLoading();
        showToast(res.message, res.success ? 'success' : 'error');
        if (res.success) {
          closeProfileCustomizer();
          loadAppData();
        }
      })
      .apiCapNhatLichBanCaNhan(currentUser.role, currentUser.nganh, currentUser.fullName, {
        personId: currentUser.personId,
        name: currentUser.fullName,
        nganh: currentUser.nganh,
        busyFixed,
        busyDates,
        canWeekday
      });
  }

  function handleAvatarFileSelected(event) {
    const file = event.target.files && event.target.files[0];
    if (!file || !currentUser) return;
    showLoading('Đang tải ảnh đại diện lên Google Drive...');
    const reader = new FileReader();
    reader.onload = function(e) {
      const img = new Image();
      img.onload = function() {
        const canvas = document.createElement('canvas');
        const maxDim = 360;
        let w = img.width, h = img.height;
        if (w > h && w > maxDim) { h = Math.round((h * maxDim) / w); w = maxDim; }
        else if (h >= w && h > maxDim) { w = Math.round((w * maxDim) / h); h = maxDim; }
        canvas.width = w;
        canvas.height = h;
        canvas.getContext('2d').drawImage(img, 0, 0, w, h);
        const compressedBase64 = canvas.toDataURL('image/jpeg', 0.84);
        google.script.run
          .withSuccessHandler(res => {
            hideLoading();
            showToast(res.message, res.success ? 'success' : 'error');
            if (res.success && res.avatarUrl) {
              document.getElementById('selfAvatarUrl').value = res.avatarUrl;
              document.getElementById('myProfileAvatar').src = res.avatarUrl;
              document.getElementById('headerLogo').src = res.avatarUrl;
              loadAppData();
            }
          })
          .apiUploadAvatarToDrive(currentUser.fullName, compressedBase64, 'image/jpeg', file.name);
      };
      img.src = e.target.result;
    };
    reader.readAsDataURL(file);
  }

  function switchProfileAuditSubTab(subTab) {
    selectedProfileAuditSubTab = subTab;
    const mapBtn = {
      UPCOMING: 'subTabAuditUpcoming',
      LOG_HISTORY: 'subTabAuditLog',
      DISCIPLINE: 'subTabAuditDiscipline',
      DUES: 'subTabAuditDues',
      TRAINING: 'subTabAuditTraining'
    };
    Object.keys(mapBtn).forEach(k => {
      const btn = document.getElementById(mapBtn[k]);
      if (!btn) return;
      btn.className = k === subTab
        ? 'px-3 py-1.5 rounded-full text-[11px] font-bold bg-blue-600 text-white shrink-0 shadow-2xs'
        : 'px-3 py-1.5 rounded-full text-[11px] font-semibold bg-white/70 text-slate-600 shrink-0';
    });
    renderProfileAuditHistory();
  }

  function renderProfileAuditHistory() {
    const container = document.getElementById('profileAuditHistoryContainer');
    if (!container || !currentUser) return;

    if (selectedProfileAuditSubTab === 'UPCOMING') {
      const upcoming = (appData.lich || []).filter(s => isCurrentUserPerson(s.nguoi, s.personId));
      if (upcoming.length === 0) {
        container.innerHTML = `<p class="text-xs text-slate-400 text-center py-4">Bạn chưa có ca trực nào trong lịch hiện tại.</p>`;
        return;
      }
      container.innerHTML = upcoming.map(s => `
        <div class="p-3 rounded-2xl bg-white/60 border border-white/60 flex items-center justify-between">
          <div>
            <p class="text-xs font-bold text-slate-800">${escapeHtml(s.thu)} (${escapeHtml(s.ngayStr)}) • ${escapeHtml(s.tuan)}</p>
            <p class="text-[11px] text-blue-600 font-semibold">${escapeHtml(s.congViec)}</p>
          </div>
          <button onclick="quickOpenLeaveForShift(${s.rowIndex}, '${escapeHtml(s.ngayStr)}', '${escapeHtml(s.congViec)}')" class="px-2.5 py-1 rounded-full bg-rose-500/10 text-rose-600 text-[10px] font-bold">Xin đổi / Phép</button>
        </div>
      `).join('');
      return;
    }

    if (selectedProfileAuditSubTab === 'LOG_HISTORY') {
      const logs = (appData.logTruc || []).filter(l => isCurrentUserPerson(l.nguoi, l.personId));
      if (logs.length === 0) {
        container.innerHTML = `<p class="text-xs text-slate-400 text-center py-4">Chưa có lịch sử ca trực đã chốt.</p>`;
        return;
      }
      container.innerHTML = logs.map(l => `
        <div class="p-3 rounded-2xl bg-white/60 border border-white/60 flex items-center justify-between">
          <div>
            <p class="text-xs font-bold text-slate-800">${escapeHtml(l.congViec)} • Ngày ${escapeHtml(l.ngay)}</p>
            <p class="text-[10px] text-slate-500">${escapeHtml(l.tuan)} • Ngành ${escapeHtml(l.nganh)}</p>
          </div>
          <span class="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700">+2đ CC</span>
        </div>
      `).join('');
      return;
    }

    if (selectedProfileAuditSubTab === 'DISCIPLINE') {
      const kl = (appData.kyLuat || []).filter(k => isCurrentUserPerson(k.name, k.personId));
      if (kl.length === 0) {
        container.innerHTML = `<p class="text-xs text-emerald-600 font-semibold text-center py-4">🎉 Tuyệt vời! Không có ghi nhận trừ điểm nào.</p>`;
        return;
      }
      container.innerHTML = kl.map(k => `
        <div class="p-3 rounded-2xl bg-white/60 border border-white/60">
          <div class="flex items-center justify-between">
            <span class="text-xs font-bold text-slate-800">${escapeHtml(k.loai)} (${k.pointsDelta > 0 ? `+${k.pointsDelta}` : k.pointsDelta}đ)</span>
            <span class="text-[10px] text-slate-500">${escapeHtml(k.ngay)}</span>
          </div>
          ${k.lyDo ? `<p class="text-[11px] text-slate-600 mt-0.5">${escapeHtml(k.lyDo)}</p>` : ''}
        </div>
      `).join('');
      return;
    }

    if (selectedProfileAuditSubTab === 'DUES') {
      const dues = (appData.quanLyQuy || []).filter(q => isCurrentUserPerson(q.memberName, q.personId));
      if (dues.length === 0) {
        container.innerHTML = `<p class="text-xs text-slate-400 text-center py-4">Chưa có lịch sử giao dịch Quỹ 5k.</p>`;
        return;
      }
      container.innerHTML = dues.map(q => `
        <div class="p-3 rounded-2xl bg-white/60 border border-white/60 flex items-center justify-between">
          <div>
            <p class="text-xs font-bold text-slate-800">${escapeHtml(q.billingCycle)}</p>
            <p class="text-[10px] text-slate-500">${escapeHtml(q.timestamp)} • ${escapeHtml(q.paymentMethod)}</p>
          </div>
          <div class="text-right">
            <p class="text-xs font-extrabold ${q.paymentStatus === 'PAID' ? 'text-emerald-700' : 'text-rose-600'}">${formatVND(q.amountPaid)}</p>
            <span class="text-[9px] font-bold uppercase">${escapeHtml(q.paymentStatus)}</span>
          </div>
        </div>
      `).join('');
      return;
    }

    if (selectedProfileAuditSubTab === 'TRAINING') {
      const tr = (appData.trainingRecords || []).filter(t => isCurrentUserPerson(t.memberName, t.personId));
      if (tr.length === 0) {
        container.innerHTML = `<p class="text-xs text-slate-400 text-center py-4">Chưa có lịch sử Sa mạc Huấn luyện / Tĩnh tâm.</p>`;
        return;
      }
      container.innerHTML = tr.map(t => `
        <div class="p-3 rounded-2xl bg-white/60 border border-white/60">
          <div class="flex items-center justify-between">
            <span class="text-xs font-bold text-indigo-800">${escapeHtml(t.courseName)}</span>
            <span class="text-[10px] font-bold text-emerald-700">${escapeHtml(t.resultStatus)}</span>
          </div>
          <p class="text-[10px] text-slate-500 mt-0.5">${escapeHtml(t.recordType)} • Ngày: ${escapeHtml(t.courseDate)} ${t.location ? `• ${escapeHtml(t.location)}` : ''}</p>
        </div>
      `).join('');
    }
  }

  // =========================================================================
  // 9. CHIA LỊCH, ĐỔI NGƯỜI, CƠ CẤU XỨ ĐOÀN, BÁO CÁO & SUPER ADMIN CONSOLE
  // =========================================================================
  function handleTaoLich() {
    const month = document.getElementById('genMonth').value;
    const year = document.getElementById('genYear').value;
    const targetNganh = document.getElementById('genTargetNganh').value;
    const startNganh = document.getElementById('genStartNganh').value;
    askConfirm('Chia lịch tự động theo Tuần', `Chia lịch Tháng ${month}/${year} (Tuần 1: ${startNganh}, Phạm vi: ${targetNganh})?`, () => {
      showLoading('Đang chạy thuật toán chia lịch tối ưu...');
      google.script.run
        .withSuccessHandler(res => {
          hideLoading();
          showToast(res.message, res.success ? 'success' : 'error');
          if (res.success) { selectedWeekTab = 'ALL'; loadAppData(); switchTab('Lich'); }
        })
        .apiTaoLichTuApp(currentUser.role, currentUser.nganh, year, month, targetNganh, startNganh, currentUser.fullName);
    });
  }

  function handleChotLich() {
    askConfirm('Chốt lịch vào LOG_TRUC & Gửi thông báo', 'Chốt các ca trực hiện tại vào LOG_TRUC và cộng điểm chuyên cần?', () => {
      showLoading('Đang chốt lịch vào LOG_TRUC...');
      google.script.run
        .withSuccessHandler(res => {
          hideLoading();
          showToast(res.message, res.success ? 'success' : 'error');
          if (res.success) loadAppData();
        })
        .apiChotLichTuApp(currentUser.role, currentUser.fullName);
    });
  }

  function handleGuiEmailLich() {
    askConfirm('Gửi Email & Chuông lịch trực', 'Gửi Email lịch trực cá nhân đến các Trưởng có Email trong danh sách?', () => {
      showLoading('Đang gửi Email thông báo...');
      google.script.run
        .withSuccessHandler(res => {
          hideLoading();
          showToast(res.message, res.success ? 'success' : 'error');
          if (res.success) refreshNotifications(false);
        })
        .apiGuiEmailTuApp(currentUser.role, currentUser.nganh, currentUser.fullName);
    });
  }

  function handleTriggerDriveBackup() {
    askConfirm('Sao lưu Zero-Loss lên Google Drive', 'Tạo bản sao lưu toàn bộ dữ liệu vào thư mục /Backups trên Google Drive?', () => {
      showLoading('Đang tạo bản sao lưu Drive...');
      google.script.run
        .withSuccessHandler(res => {
          hideLoading();
          showToast(res.message, res.success ? 'success' : 'error');
        })
        .apiTaoBanSaoLuuDrive(currentUser.role, currentUser.fullName);
    });
  }

  function openEditModal(rowIndex, nganh, ngayStr, congViec, nguoiHienTai, phanHoiRowIndex) {
    if (currentUser.role === 'TRUONG_NGANH' && !currentUser.isBdh && !currentUser.isAdmin && currentUser.nganh !== nganh) {
      showToast(`Bạn chỉ được đổi lịch của Ngành ${currentUser.nganh}!`, 'warning');
      return;
    }
    document.getElementById('editRowIndex').value = rowIndex;
    document.getElementById('editPhanHoiRowIndex').value = phanHoiRowIndex || '';
    const shiftRow = (appData.lich || []).find(r => r.rowIndex === Number(rowIndex));
    const thuStr = shiftRow ? shiftRow.thu : '';
    const isWeekdayShift = thuStr && thuStr !== 'CN';

    document.getElementById('editModalInfo').innerHTML = `
      <div><b>Ngày trực:</b> ${escapeHtml(thuStr ? thuStr + ' - ' : '')}${escapeHtml(ngayStr)} (Ngành ${escapeHtml(nganh)})</div>
      <div><b>Nhiệm vụ:</b> ${escapeHtml(congViec)}</div>
      <div><b>Hiện tại:</b> <span class="text-blue-700 font-bold">${escapeHtml(nguoiHienTai)}</span></div>
    `;

    const busySameDaySet = new Set((appData.lich || []).filter(r => r.ngayStr === ngayStr && r.rowIndex !== Number(rowIndex)).map(r => getPersonKey(r.nguoi)));
    const totalLoadMap = {};
    (appData.thongKe || []).forEach(tk => { totalLoadMap[tk.personId || getPersonKey(tk.name)] = tk.total || 0; });

    const candidates = getDeduplicatedMasters()
      .filter(m => m.nganh === nganh && !m.isExemptSystemAccount && m.capBac !== 'Huynh trưởng Đồng hành' && m.status !== 'Tạm ngưng' && m.activityStatus === 'Đang phục vụ')
      .map(m => {
        const total = totalLoadMap[m.personId] || 0;
        const alreadyWorkingToday = busySameDaySet.has(m.personId);
        const cannotWeekday = isWeekdayShift && !m.canWeekday;
        const isBusyToday = checkMemberBusyClient(m, ngayStr, thuStr);
        let priority = 1, statusTag = `Rảnh • ${total} ca`;
        if (normalizeSaintAndFullNameClient(m.canonicalName) === normalizeSaintAndFullNameClient(nguoiHienTai)) { priority = 0; statusTag = `Đang phân công (${total} ca)`; }
        else if (alreadyWorkingToday) { priority = 2; statusTag = `Đang trực ca khác ngày này (${total} ca)`; }
        else if (cannotWeekday) { priority = 3; statusTag = `Hệ ĐH (${total} ca)`; }
        else if (isBusyToday) { priority = 3; statusTag = `Báo bận ngày này (${total} ca)`; }
        return { name: m.canonicalName, total, priority, label: `${m.canonicalName} — [${statusTag}]` };
      });
    candidates.sort((a, b) => a.priority !== b.priority ? a.priority - b.priority : a.total - b.total);

    const sel = document.getElementById('editSelectMember');
    sel.innerHTML = '';
    candidates.forEach(c => {
      const opt = document.createElement('option');
      opt.value = c.name;
      opt.textContent = c.label;
      if (normalizeSaintAndFullNameClient(c.name) === normalizeSaintAndFullNameClient(nguoiHienTai)) opt.selected = true;
      sel.appendChild(opt);
    });
    document.getElementById('editModal').classList.remove('hidden');
  }

  function checkMemberBusyClient(member, ngayStr, thuStr) {
    if (member.busyFixed && thuStr) {
      const arr = member.busyFixed.split(/[,;|]/).map(s => s.trim().toUpperCase());
      if (arr.includes(thuStr.toUpperCase())) return true;
    }
    if (member.busyDates && ngayStr) {
      const shortDate = ngayStr.slice(0, 5);
      const dayOnly = String(Number(ngayStr.slice(0, 2)));
      const arr = member.busyDates.split(/[,;|]/).map(s => s.trim());
      if (arr.includes(ngayStr) || arr.includes(shortDate) || arr.includes(dayOnly)) return true;
    }
    return false;
  }

  function closeEditModal() {
    document.getElementById('editModal').classList.add('hidden');
  }

  function confirmCapNhatNguoi() {
    const rowIndex = Number(document.getElementById('editRowIndex').value);
    const phanHoiRowIndex = document.getElementById('editPhanHoiRowIndex').value;
    const tenMoi = document.getElementById('editSelectMember').value;
    closeEditModal();
    showLoading('Đang cập nhật người trực...');
    google.script.run
      .withSuccessHandler(res => {
        hideLoading();
        showToast(res.message, res.success ? 'success' : 'error');
        if (res.success) loadAppData();
      })
      .apiCapNhatNguoiTruc(currentUser.role, currentUser.nganh, rowIndex, tenMoi, phanHoiRowIndex, currentUser.fullName);
  }

  // RENDER HỒ SƠ CƠ CẤU XỨ ĐOÀN (ĐÃ KHỬ TRÙNG LẶP THEO MASTER PERSON ID)
  function renderThongKe() {
    const container = document.getElementById('thongKeContainer');
    const summaryEl = document.getElementById('thongKeSummaryCards');
    const orgCard = document.getElementById('orgChartSummaryCard');
    const filterNganh = document.getElementById('filterTkNganh').value;
    const filterCapBac = document.getElementById('filterTkCapBac') ? document.getElementById('filterTkCapBac').value : 'ALL_ACTIVE';
    const kw = normalizeText(document.getElementById('searchTkName').value);
    const sortBy = document.getElementById('sortTkBy').value;

    const tkStatsMap = {};
    (appData.thongKe || []).forEach(tk => { tkStatsMap[tk.personId || getPersonKey(tk.name)] = tk; });

    const klCountMap = {};
    (appData.kyLuat || []).forEach(k => {
      if (k.status === 'REVERTED' || k.status === 'ARCHIVED') return;
      const pid = k.personId || getPersonKey(k.name);
      if (!klCountMap[pid]) klCountMap[pid] = { tre: 0, dp: 0, phep: 0, kt: 0 };
      if (normalizeText(k.loai).includes('tre')) klCountMap[pid].tre++;
      else if (normalizeText(k.loai).includes('dong phuc') || normalizeText(k.loai).includes('khan')) klCountMap[pid].dp++;
      else if (normalizeText(k.loai).includes('nghi phep')) klCountMap[pid].phep++;
      else if (Number(k.pointsDelta || 0) > 0) klCountMap[pid].kt++;
    });

    const allMasters = getDeduplicatedMasters();
    if (orgCard) {
      const branches = ['Ban Điều Hành', 'Chiên', 'Ấu', 'Thiếu', 'Nghĩa', 'Hiệp'];
      orgCard.innerHTML = `
        <p class="text-[11px] font-extrabold uppercase tracking-wider text-slate-600">Cơ Cấu Xứ Đoàn (${allMasters.length} Trưởng duy nhất)</p>
        <div class="grid grid-cols-3 gap-1.5">
          ${branches.map(b => {
            const cnt = allMasters.filter(m => m.nganh === b || (b === 'Ban Điều Hành' && ((m.roles || []).includes('BAN_DIEU_HANH') || (m.roles || []).includes('ADMIN')))).length;
            return `<div class="p-2 rounded-2xl bg-white/70 border border-white/60 text-center"><p class="text-[10px] font-bold text-slate-600 truncate">${b}</p><p class="text-xs font-extrabold text-blue-700">${cnt}</p></div>`;
          }).join('')}
        </div>
      `;
    }

    let mergedList = allMasters.map(m => {
      const tk = tkStatsMap[m.personId] || { logCount: 0, currentCount: 0, total: 0, diligenceScore: m.diligenceScore ?? 90, promotionEligible: 'Đủ điều kiện', totalDuesPaid: m.totalDuesPaid ?? 0 };
      return {
        ...m,
        name: m.canonicalName,
        rowIndex: m.primaryDsRowIndex || (m.linkedDsRowIndices && m.linkedDsRowIndices[0]) || 0,
        logCount: tk.logCount || 0,
        currentCount: tk.currentCount || 0,
        total: tk.total || 0,
        diligenceScore: tk.diligenceScore ?? m.diligenceScore ?? 90,
        promotionEligible: tk.promotionEligible || 'Đủ điều kiện',
        totalDuesPaid: tk.totalDuesPaid ?? m.totalDuesPaid ?? 0
      };
    });

    mergedList = mergedList.filter(item => {
      if (filterNganh !== 'ALL' && item.nganh !== filterNganh) return false;
      if (filterCapBac === 'ALL_ACTIVE' && (item.activityStatus !== 'Đang phục vụ' || item.isExemptSystemAccount)) return false;
      if (filterCapBac === 'DU_TRUONG' && !normalizeText(item.capBac).includes('du truong')) return false;
      if (filterCapBac === 'HUYNH_TRUONG' && !normalizeText(item.capBac).includes('huynh truong')) return false;
      if (filterCapBac === 'HT_DONG_HANH' && !normalizeText(item.capBac).includes('dong hanh') && !normalizeText(item.capBac).includes('tuyen uy') && !normalizeText(item.capBac).includes('tro uy')) return false;
      if (filterCapBac === 'ELIGIBLE' && !item.promotionEligible.includes('Đủ điều kiện')) return false;
      if (kw) {
        const matchName = normalizeText(item.name).includes(kw);
        const matchUser = (item.linkedUsernames || []).some(u => u.includes(kw));
        const matchRole = normalizeText(item.roleTitle || '').includes(kw);
        const matchClass = normalizeText(item.catechismClass || '').includes(kw);
        if (!matchName && !matchUser && !matchRole && !matchClass) return false;
      }
      return true;
    });

    if (sortBy === 'SCORE_DESC') mergedList.sort((a, b) => b.diligenceScore - a.diligenceScore);
    else if (sortBy === 'SCORE_ASC') mergedList.sort((a, b) => a.diligenceScore - b.diligenceScore);
    else if (sortBy === 'TOTAL_ASC') mergedList.sort((a, b) => a.total - b.total);
    else if (sortBy === 'TOTAL_DESC') mergedList.sort((a, b) => b.total - a.total);

    if (summaryEl) {
      const nonExempt = mergedList.filter(r => !r.isExemptSystemAccount);
      const totalShifts = nonExempt.reduce((acc, r) => acc + (r.total || 0), 0);
      const avgScore = nonExempt.length > 0 ? Math.round(nonExempt.reduce((acc, r) => acc + (r.diligenceScore || 90), 0) / nonExempt.length) : 90;
      const eligibleCount = nonExempt.filter(r => (r.promotionEligible || '').includes('Đủ điều kiện') || (r.promotionEligible || '').includes('Tuyên hứa')).length;
      summaryEl.innerHTML = `
        <div class="bg-white/60 backdrop-blur-2xl p-2.5 rounded-3xl border border-white/50 text-center"><p class="text-[10px] text-slate-500 font-semibold uppercase">Trưởng</p><p class="text-sm font-extrabold text-slate-800 mt-0.5">${mergedList.length}</p></div>
        <div class="bg-white/60 backdrop-blur-2xl p-2.5 rounded-3xl border border-white/50 text-center"><p class="text-[10px] text-slate-500 font-semibold uppercase">Tổng Ca</p><p class="text-sm font-extrabold text-blue-600 mt-0.5">${totalShifts}</p></div>
        <div class="bg-white/60 backdrop-blur-2xl p-2.5 rounded-3xl border border-white/50 text-center"><p class="text-[10px] text-slate-500 font-semibold uppercase">Điểm CC TB</p><p class="text-sm font-extrabold text-emerald-600 mt-0.5">${avgScore}đ</p></div>
        <div class="bg-white/60 backdrop-blur-2xl p-2.5 rounded-3xl border border-white/50 text-center"><p class="text-[10px] text-slate-500 font-semibold uppercase">Đạt Chuẩn</p><p class="text-sm font-extrabold text-purple-600 mt-0.5">${eligibleCount}/${nonExempt.length || 0}</p></div>
      `;
    }

    if (mergedList.length === 0) {
      container.innerHTML = `<div class="bg-white/60 backdrop-blur-2xl p-5 rounded-3xl border border-white/50 text-center text-xs text-slate-400">Chưa có hồ sơ Trưởng nào phù hợp bộ lọc.</div>`;
      return;
    }

    const maxTotal = Math.max(...mergedList.map(i => i.total || 0), 1);
    container.innerHTML = mergedList.map(item => {
      const kl = klCountMap[item.personId] || { tre: 0, dp: 0, phep: 0, kt: 0 };
      const barWidth = Math.min(100, Math.round(((item.total || 0) / maxTotal) * 100));
      const stPres = getStatusStatePresentation(item.status);
      const canEditAvail = !item.isExemptSystemAccount && currentUser && (currentUser.isAdmin || currentUser.isBdh || (currentUser.role === 'TRUONG_NGANH' && currentUser.nganh === item.nganh) || isCurrentUserPerson(item.name, item.personId));
      const canEditProfile = item.rowIndex >= 2 && currentUser && (currentUser.isAdmin || currentUser.isBdh || (currentUser.role === 'TRUONG_NGANH' && currentUser.nganh === item.nganh));
      const accountsLabel = (item.linkedUsernames || []).join(' • ');

      return `
        <div class="bg-white/65 backdrop-blur-2xl p-3.5 rounded-3xl border border-white/50 space-y-2 shadow-2xs">
          <div class="flex items-start justify-between gap-2">
            <div class="min-w-0 flex-1">
              <div class="flex items-center gap-1.5 flex-wrap">
                <p class="text-xs font-extrabold text-slate-900 truncate">${escapeHtml(item.name)}</p>
                <span class="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-white/80 border border-white/60 text-slate-700">Ngành ${escapeHtml(item.nganh)}</span>
                <span class="text-[9px] font-bold px-2 py-0.5 rounded-full border ${stPres.badgeClass}">${escapeHtml(item.status || 'Tốt')}</span>
                ${!item.canWeekday ? `<span class="text-[9px] font-bold px-2 py-0.5 rounded-full bg-indigo-500/15 text-indigo-700">Hệ ĐH</span>` : ''}
                ${item.isExemptSystemAccount ? `<span class="text-[9px] font-bold px-2 py-0.5 rounded-full bg-purple-500/15 text-purple-700">Miễn CC & Quỹ</span>` : ''}
              </div>
              <div class="flex items-center gap-1.5 flex-wrap mt-1 text-[10px] text-slate-500">
                <span class="font-semibold text-blue-700">${escapeHtml(item.capBac)} • ${escapeHtml(item.roleTitle)}</span>
                ${accountsLabel ? `<span class="px-2 py-0.5 rounded-full bg-white/75 text-slate-700 font-mono">[${escapeHtml(accountsLabel)}]</span>` : ''}
                ${!item.isExemptSystemAccount ? `<span class="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 font-bold">Quỹ 5k: ${formatVND(item.totalDuesPaid)}</span>` : ''}
              </div>
              <p class="text-[10px] text-slate-500 mt-1">
                ${item.feastDay ? `Bổn Mạng: <b>${escapeHtml(item.feastDay)}</b> • ` : ''}
                ${item.catechismClass ? `Lớp GL: <b>${escapeHtml(item.catechismClass)}</b> • ` : ''}
                Điểm CC: <b class="text-emerald-700">${item.diligenceScore}đ</b> • ${item.total} ca (${escapeHtml(item.promotionEligible)})
              </p>
              ${(kl.tre || kl.dp || kl.phep || kl.kt) ? `
                <div class="flex gap-1.5 mt-1 text-[10px] font-semibold flex-wrap">
                  ${kl.tre ? `<span class="px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-700">Trễ: ${kl.tre}</span>` : ''}
                  ${kl.dp ? `<span class="px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-700">Khăn quàng/ĐP: ${kl.dp}</span>` : ''}
                  ${kl.phep ? `<span class="px-2 py-0.5 rounded-full bg-blue-500/15 text-blue-700">Phép: ${kl.phep}</span>` : ''}
                  ${kl.kt ? `<span class="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700">Tông đồ: ${kl.kt}</span>` : ''}
                </div>
              ` : ''}
            </div>
            <div class="flex flex-col items-end gap-1 shrink-0">
              <span class="px-3 py-1 rounded-full bg-blue-500/15 text-blue-700 font-extrabold text-xs">${item.diligenceScore}đ</span>
              <div class="flex items-center gap-1 mt-0.5">
                ${canEditAvail ? `<button onclick="openAvailabilityModal('${escapeHtml(item.name)}')" class="text-[10px] px-2 py-0.5 rounded-full bg-white/80 text-slate-600 font-semibold">Lịch bận</button>` : ''}
                ${canEditProfile ? `<button onclick="openProfilePromotionModal(${item.rowIndex})" class="text-[10px] px-2 py-0.5 rounded-full bg-blue-500/15 text-blue-700 font-semibold">Hồ sơ</button>` : ''}
              </div>
            </div>
          </div>
          <div class="w-full h-1.5 bg-slate-200/70 rounded-full overflow-hidden"><div class="h-full bg-blue-500 rounded-full" style="width: ${barWidth}%"></div></div>
        </div>
      `;
    }).join('');
  }

  function openProfilePromotionModal(rowIndex) {
    const member = (appData.danhSach || []).find(m => m.rowIndex === Number(rowIndex));
    if (!member) return;
    document.getElementById('profRowIndex').value = member.rowIndex;
    document.getElementById('profPersonId').value = member.personId || '';
    document.getElementById('profBaptismal').value = member.baptismalName || '';
    document.getElementById('profFullName').value = member.name || '';
    document.getElementById('profNganh').value = member.nganh || 'Chiên';
    document.getElementById('profCapBac').value = member.capBac || 'Dự trưởng';
    document.getElementById('profRoleTitle').value = member.roleTitle || 'Dự trưởng';
    document.getElementById('profStatus').value = member.status || 'Tốt';
    document.getElementById('profFeastDay').value = member.feastDay || '';
    document.getElementById('profBirthDate').value = member.birthDate || '';
    document.getElementById('profPromiseDate').value = member.promiseDate || '';
    document.getElementById('profCatechismClass').value = member.catechismClass || '';
    document.getElementById('profActivityStatus').value = member.activityStatus || 'Đang phục vụ';
    document.getElementById('profPhone').value = member.phone || '';
    document.getElementById('profEmail').value = member.email || '';
    document.getElementById('profNotes').value = member.promotionNotes || '';
    document.getElementById('profExemptSystemAccount').checked = Boolean(member.isExemptSystemAccount);

    const canAll = currentUser && (currentUser.isAdmin || currentUser.isBdh);
    document.getElementById('profNganh').disabled = !canAll;
    document.getElementById('profCapBac').disabled = !canAll;
    const exemptBox = document.getElementById('profExemptBox');
    if (exemptBox) {
      if (currentUser && currentUser.isAdmin) exemptBox.classList.remove('hidden');
      else exemptBox.classList.add('hidden');
    }
    document.getElementById('profilePromotionModal').classList.remove('hidden');
  }

  function closeProfilePromotionModal() {
    document.getElementById('profilePromotionModal').classList.add('hidden');
  }

  function handleSaveProfilePromotion() {
    const payload = {
      rowIndex: Number(document.getElementById('profRowIndex').value),
      personId: document.getElementById('profPersonId').value,
      baptismalName: document.getElementById('profBaptismal').value.trim(),
      name: document.getElementById('profFullName').value.trim(),
      nganh: document.getElementById('profNganh').value,
      capBac: document.getElementById('profCapBac').value,
      roleTitle: document.getElementById('profRoleTitle').value.trim(),
      status: document.getElementById('profStatus').value,
      feastDay: document.getElementById('profFeastDay').value.trim(),
      birthDate: document.getElementById('profBirthDate').value.trim(),
      promiseDate: document.getElementById('profPromiseDate').value.trim(),
      catechismClass: document.getElementById('profCatechismClass').value.trim(),
      activityStatus: document.getElementById('profActivityStatus').value,
      phone: document.getElementById('profPhone').value.trim(),
      email: document.getElementById('profEmail').value.trim(),
      promotionNotes: document.getElementById('profNotes').value.trim(),
      isExemptSystemAccount: document.getElementById('profExemptSystemAccount').checked
    };
    if (!payload.name) {
      showToast('Họ và tên không được để trống!', 'warning');
      return;
    }
    showLoading('Đang lưu Hồ sơ Trưởng...');
    google.script.run
      .withSuccessHandler(res => {
        hideLoading();
        showToast(res.message, res.success ? 'success' : 'error');
        if (res.success) {
          closeProfilePromotionModal();
          loadAppData();
        }
      })
      .apiCapNhatHoSoVaXetTuyenHua(currentUser.role, currentUser.nganh, currentUser.fullName, payload);
  }

  // DASHBOARD BÁO CÁO TỔNG KẾT XỨ ĐOÀN (CHA TUYÊN ÚY & BĐH) + EXPORT CSV / PDF
  function renderUnitReportsDashboard() {
    const el = document.getElementById('unitReportsDashboard');
    if (!el || !currentUser) return;
    const masters = getDeduplicatedMasters().filter(m => !m.isExemptSystemAccount);
    const branches = ['Chiên', 'Ấu', 'Thiếu', 'Nghĩa', 'Hiệp'];
    const totalDues = masters.reduce((sum, m) => sum + Number(m.totalDuesPaid || 0), 0);
    const avgScore = masters.length ? Math.round(masters.reduce((s, m) => s + Number(m.diligenceScore || 90), 0) / masters.length) : 90;

    el.innerHTML = `
      <div class="bg-white/65 backdrop-blur-2xl p-4 rounded-3xl border border-white/50 space-y-3 print-card">
        <div class="flex items-center justify-between gap-2 flex-wrap">
          <div>
            <h3 class="text-xs font-extrabold uppercase tracking-wider text-slate-900">Báo Cáo Tổng Kết Xứ Đoàn</h3>
            <p class="text-[11px] text-slate-500">${escapeHtml(appData.systemConfig?.CURRENT_TERM || '')} • Đã khử trùng lặp Person_ID</p>
          </div>
          <div class="flex gap-1.5 no-print">
            <button onclick="exportUnitReportCsv()" class="px-3 py-1.5 rounded-full bg-emerald-600 text-white text-[11px] font-bold"><i class="fa-solid fa-file-csv mr-1"></i>Xuất CSV</button>
            <button onclick="printUnitReport()" class="px-3 py-1.5 rounded-full bg-slate-900 text-white text-[11px] font-bold"><i class="fa-solid fa-print mr-1"></i>In PDF</button>
          </div>
        </div>
        <div class="grid grid-cols-3 gap-2">
          <div class="p-3 rounded-2xl bg-white/70 border border-white/60 text-center"><p class="text-[10px] text-slate-500 font-semibold">Tổng Ban HT</p><p class="text-base font-extrabold text-blue-700">${masters.length}</p></div>
          <div class="p-3 rounded-2xl bg-white/70 border border-white/60 text-center"><p class="text-[10px] text-slate-500 font-semibold">TB Chuyên Cần</p><p class="text-base font-extrabold text-emerald-700">${avgScore}đ</p></div>
          <div class="p-3 rounded-2xl bg-white/70 border border-white/60 text-center"><p class="text-[10px] text-slate-500 font-semibold">Tổng Quỹ 5k</p><p class="text-sm font-extrabold text-emerald-700 mt-0.5">${formatVND(totalDues)}</p></div>
        </div>
        <div class="space-y-1.5">
          ${branches.map(b => {
            const listB = masters.filter(m => m.nganh === b);
            const duesB = listB.reduce((s, m) => s + Number(m.totalDuesPaid || 0), 0);
            const avgB = listB.length ? Math.round(listB.reduce((s, m) => s + Number(m.diligenceScore || 90), 0) / listB.length) : 0;
            return `
              <div class="p-2.5 rounded-2xl bg-white/65 border border-white/60 flex items-center justify-between text-xs">
                <span class="font-bold text-slate-800">Ngành ${b} (${listB.length} Trưởng)</span>
                <span class="text-[11px] text-slate-600">TB CC: <b class="text-blue-700">${avgB}đ</b> • Quỹ 5k: <b class="text-emerald-700">${formatVND(duesB)}</b></span>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    `;
  }

  function downloadCsvFile(filename, headers, rows) {
    const esc = val => `"${String(val ?? '').replace(/"/g, '""')}"`;
    const csv = '\uFEFF' + [headers.map(esc).join(','), ...rows.map(r => r.map(esc).join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(url);
  }

  function exportUnitReportCsv() {
    const masters = getDeduplicatedMasters();
    const tkMap = {};
    (appData.thongKe || []).forEach(t => { tkMap[t.personId] = t; });
    const rows = masters.map(m => {
      const tk = tkMap[m.personId] || {};
      return [m.personId, m.canonicalName, m.baptismalName, m.feastDay, m.nganh, m.capBac, m.roleTitle, m.catechismClass, m.diligenceScore, tk.total || 0, m.totalDuesPaid, (m.linkedUsernames || []).join('|')];
    });
    downloadCsvFile('BaoCao_BanHuynhTruong_BMBS.csv', ['Person_ID', 'HoTen', 'TenThanh', 'BonMang', 'Nganh', 'CapBac', 'ChucVu', 'LopGiaoLy', 'DiemChuyenCan', 'TongCaTruc', 'TongQuy5k', 'TaiKhoanLienKet'], rows);
    showToast('Đã xuất Báo cáo Tổng kết CSV!', 'success');
  }

  function exportDuesCsv() {
    const rows = (appData.quanLyQuy || []).map(q => [q.transactionId, q.timestamp, q.billingCycle, q.personId, q.memberName, q.branch, q.amountPaid, q.paymentStatus, q.paymentMethod, q.recordedBy]);
    downloadCsvFile('SoQuy5k_BMBS.csv', ['Transaction_ID', 'ThoiGian', 'KyThu', 'Person_ID', 'Truong', 'Nganh', 'SoTien', 'TrangThai', 'PhuongThuc', 'NguoiGhi'], rows);
    showToast('Đã xuất Sổ Quỹ 5k CSV!', 'success');
  }

  function printUnitReport() {
    window.print();
  }

  // SUPER ADMIN CONSOLE (LIÊN KẾT/TÁCH PERSON_ID, SYSTEM_CONFIG, TERM ROLLOVER, AUDIT LOGS)
  function renderSuperAdminConsole() {
    const el = document.getElementById('superAdminConsoleContainer');
    if (!el || !currentUser || !currentUser.isAdmin) return;

    const cfg = appData.systemConfig || {};
    const masters = getDeduplicatedMasters();
    const linkedMulti = masters.filter(m => (m.linkedUsernames || []).length > 1 || (m.linkedDsRowIndices || []).length > 1);
    const logs = appData.auditLogs || [];

    const accountOptionsHtml = [
      ...(appData.danhSach || []).map(d => `<option value="DS:${d.rowIndex}:${escapeHtml(d.name)}">[DS] ${escapeHtml(d.name)} (${escapeHtml(d.username || 'N/A')}) → ${escapeHtml(d.personId)}</option>`),
      ...(appData.taiKhoan || []).map(t => `<option value="TK:${t.rowIndex}:${escapeHtml(t.fullName)}">[TK] ${escapeHtml(t.username)} — ${escapeHtml(t.fullName)} → ${escapeHtml(t.personId)}</option>`)
    ].join('');

    const targetPersonOpts = masters.map(m => `<option value="${escapeHtml(m.personId)}">${escapeHtml(m.canonicalName)} (${escapeHtml(m.personId)})</option>`).join('');

    el.innerHTML = `
      <!-- 1. LIÊN KẾT / TÁCH TÀI KHOẢN ĐỒNG DANH (MASTER PERSON ID) -->
      <div class="bg-white/70 backdrop-blur-2xl p-4 rounded-3xl border border-purple-200/70 space-y-3">
        <h3 class="text-xs font-extrabold uppercase tracking-wider text-purple-900">1. Quản Trị Master Person ID (Liên Kết / Tách Tài Khoản)</h3>
        <div class="space-y-1.5">
          <p class="text-[11px] font-semibold text-slate-600">Các hồ sơ đang liên kết đa tài khoản (${linkedMulti.length}):</p>
          ${linkedMulti.map(m => `
            <div class="p-2.5 rounded-2xl bg-purple-50/70 border border-purple-200/60 text-xs flex items-center justify-between gap-2">
              <div class="min-w-0">
                <p class="font-bold text-slate-900">${escapeHtml(m.canonicalName)}</p>
                <p class="text-[10px] font-mono text-purple-700">${escapeHtml(m.personId)} • [${escapeHtml((m.linkedUsernames || []).join(' • '))}]</p>
              </div>
              <span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white text-purple-800">${m.diligenceScore}đ • ${formatVND(m.totalDuesPaid)}</span>
            </div>
          `).join('') || `<p class="text-[11px] text-slate-400">Chưa có hồ sơ đa tài khoản.</p>`}
        </div>
        <div class="p-3 rounded-2xl bg-white/70 border border-white/60 space-y-2">
          <p class="text-[11px] font-bold text-slate-800">Gộp tài khoản vào Master Person ID hoặc Tách riêng:</p>
          <select id="saSourceAccountSelect" class="w-full px-3 py-2 rounded-2xl border border-slate-200 bg-white text-xs">${accountOptionsHtml}</select>
          <select id="saTargetPersonSelect" class="w-full px-3 py-2 rounded-2xl border border-slate-200 bg-white text-xs">${targetPersonOpts}</select>
          <div class="flex gap-2">
            <button type="button" onclick="handleLinkAccountManual()" class="flex-1 py-2 rounded-2xl bg-purple-600 text-white text-xs font-bold">Gộp vào Person_ID đích</button>
            <button type="button" onclick="handleSplitAccountManual()" class="px-3 py-2 rounded-2xl bg-rose-50 text-rose-700 text-xs font-bold">Tách riêng người mới</button>
          </div>
        </div>
      </div>

      <!-- 2. CẤU HÌNH THAM SỐ HỆ THỐNG ĐỘNG (SYSTEM_CONFIG) -->
      <div class="bg-white/70 backdrop-blur-2xl p-4 rounded-3xl border border-white/60 space-y-2.5">
        <h3 class="text-xs font-extrabold uppercase tracking-wider text-slate-900">2. Cấu Hình Tham Số Hệ Thống Động</h3>
        <div class="grid grid-cols-2 gap-2 text-xs">
          <div class="col-span-2"><label class="text-[10px] font-semibold text-slate-500">Học kỳ Giáo lý hiện hành</label><input id="cfgCurrentTerm" type="text" value="${escapeHtml(cfg.CURRENT_TERM || '')}" class="w-full mt-0.5 px-3 py-1.5 rounded-2xl border border-slate-200 bg-white font-semibold"></div>
          <div><label class="text-[10px] font-semibold text-slate-500">Điểm CC khởi đầu</label><input id="cfgBaseScore" type="number" value="${cfg.BASE_DILIGENCE_SCORE ?? 90}" class="w-full mt-0.5 px-3 py-1.5 rounded-2xl border border-slate-200 bg-white font-bold"></div>
          <div><label class="text-[10px] font-semibold text-slate-500">Định mức Quỹ 5k (VNĐ)</label><input id="cfgDuesRate" type="number" value="${cfg.DUES_WEEKLY_RATE ?? 5000}" class="w-full mt-0.5 px-3 py-1.5 rounded-2xl border border-slate-200 bg-white font-bold"></div>
          <div><label class="text-[10px] font-semibold text-slate-500">Trừ Vắng Lễ / GL</label><input id="cfgPtsVang" type="number" value="${cfg.PTS_VANG_LE ?? -10}" class="w-full mt-0.5 px-3 py-1.5 rounded-2xl border border-slate-200 bg-white font-bold"></div>
          <div><label class="text-[10px] font-semibold text-slate-500">Trừ Trễ / Khăn quàng</label><input id="cfgPtsTre" type="number" value="${cfg.PTS_TRE_CA ?? -5}" class="w-full mt-0.5 px-3 py-1.5 rounded-2xl border border-slate-200 bg-white font-bold"></div>
        </div>
        <div class="flex flex-wrap gap-3 text-[11px] pt-1">
          <label class="flex items-center gap-1.5 cursor-pointer"><input id="cfgAutoEmail" type="checkbox" ${cfg.AUTO_EMAIL_ENABLED !== false ? 'checked' : ''}><span>Bật Auto Email (Gmail)</span></label>
          <label class="flex items-center gap-1.5 cursor-pointer"><input id="cfgEmailDisc" type="checkbox" ${cfg.EMAIL_ON_DISCIPLINE !== false ? 'checked' : ''}><span>Email Chuyên cần</span></label>
          <label class="flex items-center gap-1.5 cursor-pointer"><input id="cfgEmailDues" type="checkbox" ${cfg.EMAIL_ON_DUES !== false ? 'checked' : ''}><span>Email Quỹ 5k</span></label>
        </div>
        <button type="button" onclick="handleSaveSystemConfig()" class="w-full py-2.5 rounded-2xl bg-slate-900 text-white text-xs font-bold">Lưu Cấu Hình Hệ Thống</button>
      </div>

      <!-- 3. KHÓA SỔ & KẾT CHUYỂN HỌC KỲ MỚI -->
      <div class="bg-white/70 backdrop-blur-2xl p-4 rounded-3xl border border-amber-200/70 space-y-2.5">
        <h3 class="text-xs font-extrabold uppercase tracking-wider text-amber-900">3. Khóa Sổ & Kết Chuyển Học Kỳ Giáo Lý</h3>
        <p class="text-[11px] text-slate-600">Lưu trữ điểm, ca trực, Quỹ 5k vào TERM_ARCHIVES và mở Học kỳ mới không mất dữ liệu cũ.</p>
        <input id="saNewTermName" type="text" placeholder="VD: Năm học Giáo lý 2026-2027 • Học kỳ II" class="w-full px-3 py-2 rounded-2xl border border-slate-200 bg-white text-xs font-semibold">
        <button type="button" onclick="handleRolloverTerm()" class="w-full py-2.5 rounded-2xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold">Khóa Sổ & Khởi Tạo Học Kỳ Mới</button>
      </div>

      <!-- 4. NHẬT KÝ KIỂM SOÁT (AUDIT LOGS) -->
      <div class="bg-white/70 backdrop-blur-2xl p-4 rounded-3xl border border-white/60 space-y-2">
        <h3 class="text-xs font-extrabold uppercase tracking-wider text-slate-900">4. Nhật Ký Kiểm Soát (Audit Logs • ${logs.length} gần nhất)</h3>
        <div class="max-h-64 overflow-y-auto divide-y divide-slate-100 text-[11px]">
          ${logs.map(l => `
            <div class="py-1.5">
              <p class="font-bold text-slate-800">[${escapeHtml(l.actionType)}] ${escapeHtml(l.summary)}</p>
              <p class="text-[10px] text-slate-400">${escapeHtml(l.timestamp)} • Bởi: ${escapeHtml(l.actorName)} (${escapeHtml(l.actorRole)})</p>
            </div>
          `).join('') || `<p class="text-slate-400 text-center py-3">Chưa có nhật ký kiểm soát.</p>`}
        </div>
      </div>
    `;
  }

  function handleLinkAccountManual() {
    const src = document.getElementById('saSourceAccountSelect').value;
    const targetPersonId = document.getElementById('saTargetPersonSelect').value;
    const [kind, rIdxStr, dispName] = src.split(':');
    const rIdx = Number(rIdxStr);
    askConfirm('Liên kết tài khoản về chung Person_ID', `Gộp [${dispName}] vào [${targetPersonId}]? Quỹ 5k & Chuyên cần sẽ đồng bộ ngay!`, () => {
      showLoading('Đang liên kết tài khoản...');
      google.script.run
        .withSuccessHandler(res => {
          hideLoading();
          showToast(res.message, res.success ? 'success' : 'error');
          if (res.success) loadAppData();
        })
        .apiLinkOrSplitAccounts({
          mode: 'LINK',
          targetPersonId,
          dsRowIndices: kind === 'DS' ? [rIdx] : [],
          tkRowIndices: kind === 'TK' ? [rIdx] : []
        });
    });
  }

  function handleSplitAccountManual() {
    const src = document.getElementById('saSourceAccountSelect').value;
    const [kind, rIdxStr, dispName] = src.split(':');
    const rIdx = Number(rIdxStr);
    const splitKey = prompt(`Nhập mã tách phân biệt cho [${dispName}] (VD: 2 hoặc ChiDoanAu):`, '2');
    if (!splitKey) return;
    showLoading('Đang tách tài khoản thành hồ sơ độc lập...');
    google.script.run
      .withSuccessHandler(res => {
        hideLoading();
        showToast(res.message, res.success ? 'success' : 'error');
        if (res.success) loadAppData();
      })
      .apiLinkOrSplitAccounts({
        mode: 'SPLIT',
        splitKey,
        displayName: dispName,
        dsRowIndex: kind === 'DS' ? rIdx : 0,
        tkRowIndex: kind === 'TK' ? rIdx : 0
      });
  }

  function handleSaveSystemConfig() {
    const entries = {
      CURRENT_TERM: document.getElementById('cfgCurrentTerm').value.trim(),
      BASE_DILIGENCE_SCORE: document.getElementById('cfgBaseScore').value,
      DUES_WEEKLY_RATE: document.getElementById('cfgDuesRate').value,
      PTS_VANG_LE: document.getElementById('cfgPtsVang').value,
      PTS_VANG_GL: document.getElementById('cfgPtsVang').value,
      PTS_TRE_CA: document.getElementById('cfgPtsTre').value,
      PTS_DONG_PHUC: document.getElementById('cfgPtsTre').value,
      AUTO_EMAIL_ENABLED: document.getElementById('cfgAutoEmail').checked ? 'TRUE' : 'FALSE',
      EMAIL_ON_DISCIPLINE: document.getElementById('cfgEmailDisc').checked ? 'TRUE' : 'FALSE',
      EMAIL_ON_DUES: document.getElementById('cfgEmailDues').checked ? 'TRUE' : 'FALSE'
    };
    showLoading('Đang lưu cấu hình & đồng bộ Điểm Chuyên Cần...');
    google.script.run
      .withSuccessHandler(res => {
        hideLoading();
        showToast(res.message, res.success ? 'success' : 'error');
        if (res.success) loadAppData();
      })
      .apiCapNhatCauHinhHeThong({ callerName: currentUser.fullName, entries });
  }

  function handleRolloverTerm() {
    const newTermName = document.getElementById('saNewTermName').value.trim();
    if (!newTermName) {
      showToast('Vui lòng nhập tên Học kỳ mới!', 'warning');
      return;
    }
    askConfirm('Khóa sổ Học kỳ Giáo lý', `Lưu trữ toàn bộ điểm & Quỹ 5k hiện tại vào TERM_ARCHIVES và bắt đầu [${newTermName}]?`, () => {
      showLoading('Đang kết chuyển Học kỳ...');
      google.script.run
        .withSuccessHandler(res => {
          hideLoading();
          showToast(res.message, res.success ? 'success' : 'error');
          if (res.success) loadAppData();
        })
        .apiKhoaSoHocKyMoi({ callerName: currentUser.fullName, newTermName });
    });
  }

  // CẤP PHÁT TÀI KHOẢN
  function openProvisionModal() {
    document.getElementById('provBaptismal').value = '';
    document.getElementById('provFullName').value = '';
    document.getElementById('provCapBac').value = 'Dự trưởng';
    document.getElementById('provUsername').value = '';
    document.getElementById('provPin').value = '0000';
    document.getElementById('provRoleTitle').value = 'Dự trưởng';
    document.getElementById('provEmail').value = '';
    document.getElementById('provisionModal').classList.remove('hidden');
  }

  function onChangeProvisionCapBac() {
    const val = document.getElementById('provCapBac').value;
    if (val === 'Thư ký - Thủ quỹ') { document.getElementById('provRoleTitle').value = 'Thư ký - Thủ quỹ'; document.getElementById('provPin').value = '6666'; }
    else if (val === 'Ban Điều Hành') { document.getElementById('provRoleTitle').value = 'Ban Điều Hành Xứ Đoàn'; document.getElementById('provPin').value = '0000'; }
    else if (val === 'Tuyên Úy / Trợ Úy') { document.getElementById('provRoleTitle').value = 'Trợ Úy Xứ Đoàn'; document.getElementById('provPin').value = '1111'; }
    else if (val === 'Huynh trưởng Đồng hành') { document.getElementById('provRoleTitle').value = 'Huynh trưởng Đồng hành'; document.getElementById('provPin').value = '1111'; }
    else { document.getElementById('provRoleTitle').value = val; document.getElementById('provPin').value = '0000'; }
  }

  function closeProvisionModal() {
    document.getElementById('provisionModal').classList.add('hidden');
  }

  function handleCreateProvisionAccount() {
    const capBacVal = document.getElementById('provCapBac').value;
    const payload = {
      mode: 'CREATE_ONE',
      baptismalName: document.getElementById('provBaptismal').value.trim(),
      name: document.getElementById('provFullName').value.trim(),
      capBac: capBacVal,
      nganh: document.getElementById('provNganh').value,
      username: document.getElementById('provUsername').value.trim(),
      pin: document.getElementById('provPin').value.trim(),
      roleTitle: document.getElementById('provRoleTitle').value.trim(),
      email: document.getElementById('provEmail').value.trim(),
      isExemptSystemAccount: capBacVal === 'Tuyên Úy / Trợ Úy'
    };
    if (!payload.name || !payload.username) {
      showToast('Vui lòng nhập đầy đủ Họ tên và Mã tài khoản!', 'warning');
      return;
    }
    showLoading('Đang cấp phát tài khoản Trưởng mới...');
    google.script.run
      .withSuccessHandler(res => {
        hideLoading();
        showToast(res.message, res.success ? 'success' : 'error');
        if (res.success) { closeProvisionModal(); loadAppData(); }
      })
      .apiCapPhatTaiKhoanTuApp(currentUser.role, currentUser.fullName, payload);
  }

  function handleSyncAllAccounts() {
    askConfirm('Đồng bộ Zero-Loss & Master Person ID', 'Đối soát trực tiếp DANH_SACH <-> TAI_KHOAN và đồng bộ Person_ID cho toàn bộ hồ sơ?', () => {
      showLoading('Đang đồng bộ Master Person ID...');
      google.script.run
        .withSuccessHandler(res => {
          hideLoading();
          showToast(res.message, res.success ? 'success' : 'error');
          if (res.success) loadAppData();
        })
        .apiCapPhatTaiKhoanTuApp(currentUser.role, currentUser.fullName, { mode: 'SYNC_ALL' });
    });
  }

  // =========================================================================
  // 10. BÁO BẬN CŨ (TƯƠNG THÍCH NGƯỢC) & ĐỔI PIN
  // =========================================================================
  function populateMyQuickShiftsForPhanHoi() {
    const box = document.getElementById('quickSelectMyShiftBox');
    const sel = document.getElementById('phQuickSelectShift');
    if (!currentUser || !box || !sel) return;
    const myShifts = (appData.lich || []).filter(item => isCurrentUserPerson(item.nguoi, item.personId));
    if (myShifts.length === 0) { box.classList.add('hidden'); return; }
    box.classList.remove('hidden');
    sel.innerHTML = `<option value="">-- Chọn nhanh ca trực (${myShifts.length} ca) --</option>`;
    myShifts.forEach(s => {
      const opt = document.createElement('option');
      opt.value = `${s.ngayStr}|${s.congViec}`;
      opt.textContent = `${s.thu} (${s.ngayStr}) - ${s.congViec}`;
      sel.appendChild(opt);
    });
  }

  function onSelectQuickMyShift() {
    const val = document.getElementById('phQuickSelectShift').value;
    if (!val) return;
    const [d, job] = val.split('|');
    document.getElementById('phNgay').value = d || '';
    document.getElementById('phCongViec').value = job || '';
  }

  function handleGuiPhanHoi() {
    const payload = {
      name: document.getElementById('phName').value.trim(),
      nganh: document.getElementById('phNganh').value,
      ngayTruc: document.getElementById('phNgay').value.trim(),
      congViec: document.getElementById('phCongViec').value.trim(),
      noiDung: document.getElementById('phNoiDung').value.trim(),
      autoAddBusyDate: document.getElementById('phAutoBusy').checked
    };
    if (!payload.name || !payload.noiDung) {
      showToast('Vui lòng nhập Họ tên và Lý do!', 'warning');
      return;
    }
    showLoading('Đang gửi báo bận...');
    google.script.run
      .withSuccessHandler(res => {
        hideLoading();
        showToast(res.message, res.success ? 'success' : 'error');
        if (res.success) { document.getElementById('phNoiDung').value = ''; loadAppData(); }
      })
      .apiGuiPhanHoi(payload);
  }

  function renderPhanHoi() {
    const container = document.getElementById('phanHoiContainer');
    const statusFilter = document.getElementById('filterPhStatus')?.value || 'ALL';
    const list = (appData.phanHoi || []).filter(item => statusFilter === 'ALL' || item.trangThai === statusFilter);
    if (list.length === 0) {
      container.innerHTML = `<div class="bg-white/60 backdrop-blur-2xl p-5 rounded-3xl border border-white/50 text-center text-xs text-slate-400">Chưa có phản hồi nào.</div>`;
      return;
    }
    container.innerHTML = list.map(item => {
      const canResolve = currentUser && (currentUser.isAdmin || currentUser.isBdh || (currentUser.role === 'TRUONG_NGANH' && currentUser.nganh === item.nganh));
      const matchingShift = (appData.lich || []).find(s => normalizeSaintAndFullNameClient(s.nguoi) === normalizeSaintAndFullNameClient(item.name) && (s.ngayStr === item.ngayTruc || s.ngayStr.startsWith(item.ngayTruc)));
      const isDone = item.trangThai === 'Đã xử lý';
      return `
        <div class="bg-white/65 backdrop-blur-2xl p-4 rounded-3xl border border-white/50 space-y-2">
          <div class="flex items-center justify-between gap-2">
            <div><span class="text-xs font-bold text-slate-800">${escapeHtml(item.name)}</span> <span class="text-[10px] px-2 py-0.5 rounded-full bg-white/75 text-slate-600">Ngành ${escapeHtml(item.nganh)}</span></div>
            <span class="text-[10px] font-bold px-2.5 py-0.5 rounded-full ${isDone ? 'bg-emerald-500/15 text-emerald-700' : 'bg-amber-500/15 text-amber-700'}">${escapeHtml(item.trangThai)}</span>
          </div>
          <p class="text-[11px] text-slate-500">Ngày: <b>${escapeHtml(item.ngayTruc || 'Không rõ')}</b> ${item.congViec ? '• ' + escapeHtml(item.congViec) : ''}</p>
          <p class="text-xs text-slate-700 bg-white/60 p-3 rounded-2xl border border-white/60">${escapeHtml(item.noiDung)}</p>
          ${canResolve && !isDone ? `
            <div class="flex justify-end gap-2 pt-1">
              ${matchingShift ? `<button onclick="openEditModal(${matchingShift.rowIndex}, '${escapeHtml(matchingShift.nganh)}', '${escapeHtml(matchingShift.ngayStr)}', '${escapeHtml(matchingShift.congViec)}', '${escapeHtml(matchingShift.nguoi)}', ${item.rowIndex})" class="px-3 py-1.5 rounded-full bg-blue-600 text-white text-[11px] font-semibold">Đổi người thay</button>` : ''}
              <button onclick="markPhanHoiDone(${item.rowIndex})" class="px-3 py-1.5 rounded-full bg-emerald-500/15 text-emerald-700 text-[11px] font-semibold">✓ Đã xử lý</button>
            </div>
          ` : ''}
        </div>
      `;
    }).join('');
  }

  function markPhanHoiDone(rowIndex) {
    showLoading('Đang cập nhật...');
    google.script.run
      .withSuccessHandler(res => {
        hideLoading();
        showToast(res.message, res.success ? 'success' : 'error');
        if (res.success) loadAppData();
      })
      .apiCapNhatTrangThaiPhanHoi(currentUser.role, currentUser.nganh, rowIndex, 'Đã xử lý', currentUser.fullName);
  }

  function openPinModal() {
    document.getElementById('pinModalUser').textContent = currentUser.fullName;
    document.getElementById('oldPinInput').value = '';
    document.getElementById('newPinInput').value = '';
    document.getElementById('confirmPinInput').value = '';
    document.getElementById('pinModal').classList.remove('hidden');
  }

  function closePinModal() {
    document.getElementById('pinModal').classList.add('hidden');
  }

  function handleChangePin() {
    const oldPin = document.getElementById('oldPinInput').value.trim();
    const newPin = document.getElementById('newPinInput').value.trim();
    const confirmPin = document.getElementById('confirmPinInput').value.trim();
    if (!oldPin || !newPin) { showToast('Vui lòng nhập đầy đủ mật khẩu!', 'warning'); return; }
    if (newPin.length < 4) { showToast('PIN mới phải có ít nhất 4 ký tự!', 'warning'); return; }
    if (newPin !== confirmPin) { showToast('Mật khẩu nhập lại không khớp!', 'warning'); return; }
    showLoading('Đang cập nhật PIN...');
    google.script.run
      .withSuccessHandler(res => {
        hideLoading();
        showToast(res.message, res.success ? 'success' : 'error');
        if (res.success) closePinModal();
      })
      .apiDoiMatKhau(currentUser.username, currentUser.fullName, oldPin, newPin);
  }

  window.__bmbsCore = {
    getAppData: () => appData,
    setAppDataFields: (patch) => {
      if (patch && typeof patch === 'object') Object.assign(appData, patch);
    },
    getCurrentUser: () => currentUser,
    getDeduplicatedMasters,
    loadAppData,
    showToast,
    showLoading,
    hideLoading,
    askConfirm,
    switchTab,
    switchMgmtSubTab,
    escapeHtml,
    formatVND,
  };
