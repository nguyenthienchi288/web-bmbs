/**
 * ============================================================================
 * DESKTOP BENTO GRID ENGINE (>= 1024px) - SYSTEM BMBS
 * ============================================================================
 * - 100% khong tac dong mobile (< 1024px) & ban in A4 (@media print).
 * - Tuyet doi KHONG di chuyen / xoa / boc lai DOM goc trong bmbs-body.html.
 * - Chi gan thuoc tinh ngu nghia data-bento-* len cac node hien huu.
 * - Ho tro Live Split A4 Preview ben trong Modal soan van ban (#v4ActiveModal)
 *   khi chay tren man hinh Desktop (>= 1024px).
 * ============================================================================
 */
(function () {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (window.__tnttDesktopBentoInitialized) {
    if (window.TNTT_DESKTOP_BENTO && typeof window.TNTT_DESKTOP_BENTO.reapply === 'function') {
      window.TNTT_DESKTOP_BENTO.reapply();
    }
    return;
  }
  window.__tnttDesktopBentoInitialized = true;

  var ROOT_CLASS = 'tntt-desktop-bento-enabled';
  var DESKTOP_QUERY = '(min-width: 1024px)';
  var desktopMql = window.matchMedia ? window.matchMedia(DESKTOP_QUERY) : null;

  var isApplying = false;
  var rafScheduled = false;
  var observerStarted = false;
  var docPreviewTimer = 0;
  var docResizeRaf = 0;
  var docModalWiredMap = new WeakSet();

  function getRootConfig() {
    var cfg = window.TNTT_UI_CONFIG && window.TNTT_UI_CONFIG['0_CAU_HINH_GIANG_SINH'];
    return cfg && typeof cfg === 'object' ? cfg : {};
  }

  function isEnabledByConfig() {
    return getRootConfig().desktopBentoEnabled !== false;
  }

  function getMaxWidth() {
    var raw = String(getRootConfig().desktopBentoMaxWidth || '').trim();
    return raw || '1380px';
  }

  function isDesktopActive() {
    var matches = desktopMql ? desktopMql.matches : window.innerWidth >= 1024;
    return Boolean(matches && isEnabledByConfig());
  }

  function prefersReducedMotion() {
    try {
      return Boolean(
        window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches
      );
    } catch (e) {
      return false;
    }
  }

  function setAttr(el, name, val) {
    if (!el || el.nodeType !== 1) return;
    if (el.getAttribute(name) !== val) {
      el.setAttribute(name, val);
    }
  }

  function removeAttr(el, name) {
    if (!el || el.nodeType !== 1) return;
    if (el.hasAttribute(name)) {
      el.removeAttribute(name);
    }
  }

  function isVisibleElement(el) {
    return Boolean(el && el.nodeType === 1 && !el.classList.contains('hidden'));
  }

  function findDirectChildContaining(parent, selector) {
    if (!parent || !parent.children) return null;
    var children = parent.children;
    for (var i = 0; i < children.length; i++) {
      var ch = children[i];
      if (ch.matches && ch.matches(selector)) return ch;
      if (ch.querySelector && ch.querySelector(selector)) return ch;
    }
    return null;
  }

  // ==========================================================================
  // 1. GAN THUOC TINH NGU NGHIA DATA-BENTO-* (KHONG XAO TRON DOM)
  // ==========================================================================
  function annotateLogin() {
    var loginScreen = document.getElementById('loginScreen');
    if (!loginScreen) return;
    var card = loginScreen.querySelector(':scope > div');
    if (!card) return;

    var hasHero = Boolean(card.querySelector('[data-tntt-xmas-hero="1"]'));
    setAttr(card, 'data-bento-login', hasHero ? 'split' : 'center');

    var brandBlock = findDirectChildContaining(card, '#loginLogo');
    if (brandBlock) setAttr(brandBlock, 'data-bento-login-brand', '1');

    var formBlock = findDirectChildContaining(card, '#loginUser');
    if (formBlock) setAttr(formBlock, 'data-bento-login-form', '1');
  }

  function annotateTabLich() {
    var tab = document.getElementById('tabLich');
    if (!tab) return;
    setAttr(tab, 'data-bento-grid', 'lich');

    var communionHost = document.getElementById('communionHubWidget');
    var upcomingHost = document.getElementById('myUpcomingBanner');

    var cardCommunion = communionHost
      ? communionHost.querySelector(':scope > div:not(#v4QuickDocsShortcut)')
      : null;
    var cardDocs = document.getElementById('v4QuickDocsShortcut');
    var cardUpcoming = upcomingHost ? upcomingHost.querySelector(':scope > div') : null;

    var topCards = [];
    var candidates = [cardCommunion, cardDocs, cardUpcoming];
    for (var i = 0; i < candidates.length; i++) {
      var c = candidates[i];
      if (c && isVisibleElement(c) && (c.children.length > 0 || (c.textContent || '').trim())) {
        topCards.push(c);
      } else if (c) {
        removeAttr(c, 'data-bento-span');
        removeAttr(c, 'data-bento-card');
        removeAttr(c, 'data-bento-hover');
      }
    }

    var spanVal = topCards.length === 3 ? '4' : topCards.length === 2 ? '6' : '12';
    for (var j = 0; j < topCards.length; j++) {
      setAttr(topCards[j], 'data-bento-card', 'lich-overview');
      setAttr(topCards[j], 'data-bento-span', spanVal);
      setAttr(topCards[j], 'data-bento-hover', '1');
    }

    var toolbar = findDirectChildContaining(tab, '#weekTabsContainer');
    if (toolbar) {
      setAttr(toolbar, 'data-bento-card', 'lich-toolbar');
      setAttr(toolbar, 'data-bento-span', '12');
    }

    var captureArea = document.getElementById('scheduleCaptureArea');
    if (captureArea) {
      setAttr(captureArea, 'data-bento-span', '12');
    }

    var lichContainer = document.getElementById('lichContainer');
    if (lichContainer) {
      setAttr(lichContainer, 'data-bento-grid', 'lich-days');
      var dayCards = lichContainer.children;
      for (var d = 0; d < dayCards.length; d++) {
        var dayEl = dayCards[d];
        if (dayEl.querySelector('.divide-y')) {
          removeAttr(dayEl, 'data-bento-full');
          setAttr(dayEl, 'data-bento-hover', '1');
        } else {
          setAttr(dayEl, 'data-bento-full', '1');
          removeAttr(dayEl, 'data-bento-hover');
        }
      }
    }
  }

  function annotateTabKhsh() {
    var tab = document.getElementById('tabKHSH');
    if (!tab) return;
    setAttr(tab, 'data-bento-grid', 'khsh');

    var subTabs = tab.querySelector(':scope > .grid.grid-cols-2');
    if (subTabs) setAttr(subTabs, 'data-bento-role', 'khsh-subtabs');

    var panelMain = document.getElementById('panelKhshMain');
    if (panelMain) {
      var headerCard = findDirectChildContaining(panelMain, '#btnOpenKHSHForm');
      if (headerCard) setAttr(headerCard, 'data-bento-role', 'khsh-header');

      var formBox = document.getElementById('formKHSHBox');
      if (formBox) setAttr(formBox, 'data-bento-role', 'khsh-form');

      var filterBar = panelMain.querySelector(':scope > .v4-khsh-filter-bar');
      if (filterBar) setAttr(filterBar, 'data-bento-role', 'khsh-filter');

      var khshContainer = document.getElementById('khshContainer');
      if (khshContainer) {
        setAttr(khshContainer, 'data-bento-grid', 'khsh-cards');
        var cards = khshContainer.children;
        for (var i = 0; i < cards.length; i++) {
          var card = cards[i];
          if (card.classList.contains('text-center') && !card.querySelector('.p-4')) {
            setAttr(card, 'data-bento-full', '1');
            removeAttr(card, 'data-bento-hover');
          } else {
            removeAttr(card, 'data-bento-full');
            setAttr(card, 'data-bento-hover', '1');
          }
        }
      }
    }

    var panelTrain = document.getElementById('panelTrainingEvaluation');
    if (panelTrain) {
      var trainHeader = findDirectChildContaining(panelTrain, '#btnOpenTrainingModal');
      if (trainHeader) setAttr(trainHeader, 'data-bento-role', 'training-header');

      var trainList = document.getElementById('trainingRecordsContainer');
      if (trainList) {
        setAttr(trainList, 'data-bento-role', 'training-list');
        var trCards = trainList.children;
        for (var t = 0; t < trCards.length; t++) {
          if (!trCards[t].classList.contains('text-center')) {
            setAttr(trCards[t], 'data-bento-hover', '1');
          }
        }
      }

      var evalHost = document.getElementById('periodicEvaluationContainer');
      if (evalHost) setAttr(evalHost, 'data-bento-role', 'training-eval');
    }
  }

  function annotateTabKyLuat() {
    var tab = document.getElementById('tabKyLuat');
    if (!tab) return;

    var panelDisc = document.getElementById('panelDisciplineMain');
    if (panelDisc) {
      setAttr(panelDisc, 'data-bento-grid', 'discipline');
      var formBox = document.getElementById('formKyLuatBox');
      setAttr(panelDisc, 'data-bento-has-form', isVisibleElement(formBox) ? '1' : '0');

      var kpiGrid = panelDisc.querySelector(':scope > .grid.grid-cols-4');
      if (kpiGrid) {
        setAttr(kpiGrid, 'data-bento-role', 'discipline-kpis');
        for (var i = 0; i < kpiGrid.children.length; i++) {
          setAttr(kpiGrid.children[i], 'data-bento-hover', '1');
        }
      }

      var filterBar = panelDisc.querySelector(':scope > .v4-kl-filter-bar');
      if (filterBar) setAttr(filterBar, 'data-bento-role', 'discipline-filter');

      var klList = document.getElementById('kyLuatContainer');
      if (klList) {
        setAttr(klList, 'data-bento-role', 'discipline-list');
        for (var j = 0; j < klList.children.length; j++) {
          var item = klList.children[j];
          if (item.classList.contains('text-center')) {
            setAttr(item, 'data-bento-full', '1');
            removeAttr(item, 'data-bento-hover');
          } else {
            removeAttr(item, 'data-bento-full');
            setAttr(item, 'data-bento-hover', '1');
          }
        }
      }
    }

    var panelLeave = document.getElementById('panelLeaveRequests');
    if (panelLeave) {
      setAttr(panelLeave, 'data-bento-grid', 'leave');
      var leaveForm = document.getElementById('boxSubmitLeaveRequest');
      setAttr(panelLeave, 'data-bento-has-form', isVisibleElement(leaveForm) ? '1' : '0');

      var leaveFilter = findDirectChildContaining(panelLeave, '#filterLeaveStatus');
      if (leaveFilter) setAttr(leaveFilter, 'data-bento-role', 'leave-filter');

      var leaveList = document.getElementById('leaveRequestsContainer');
      if (leaveList) {
        setAttr(leaveList, 'data-bento-role', 'leave-list');
        for (var k = 0; k < leaveList.children.length; k++) {
          var lItem = leaveList.children[k];
          if (lItem.classList.contains('text-center')) {
            setAttr(lItem, 'data-bento-full', '1');
            removeAttr(lItem, 'data-bento-hover');
          } else {
            removeAttr(lItem, 'data-bento-full');
            setAttr(lItem, 'data-bento-hover', '1');
          }
        }
      }
    }
  }

  function annotateTabQuy() {
    var panelDues = document.getElementById('panelQuyDues5k');
    if (panelDues) {
      setAttr(panelDues, 'data-bento-grid', 'quy-dues');

      var myDues = document.getElementById('myDuesSummaryCard');
      if (myDues) {
        setAttr(myDues, 'data-bento-span', '4');
        setAttr(myDues, 'data-bento-hover', '1');
      }

      var healthDash = document.getElementById('treasuryHealthDashboard');
      if (healthDash) {
        setAttr(healthDash, 'data-bento-span', '8');
        setAttr(healthDash, 'data-bento-hover', '1');
      }

      var batchBox = document.getElementById('boxTreasurerBatchChecklist');
      if (batchBox) setAttr(batchBox, 'data-bento-span', '12');

      var histFilter = findDirectChildContaining(panelDues, '#filterQuyStatus');
      if (histFilter) {
        setAttr(histFilter, 'data-bento-role', 'quy-history-filter');
        setAttr(histFilter, 'data-bento-span', '12');
      }

      var histList = document.getElementById('treasuryHistoryContainer');
      if (histList) {
        setAttr(histList, 'data-bento-span', '12');
        setAttr(histList, 'data-bento-grid', 'quy-history');
        for (var i = 0; i < histList.children.length; i++) {
          var hItem = histList.children[i];
          if (hItem.classList.contains('text-center')) {
            setAttr(hItem, 'data-bento-full', '1');
            removeAttr(hItem, 'data-bento-hover');
          } else {
            removeAttr(hItem, 'data-bento-full');
            setAttr(hItem, 'data-bento-hover', '1');
          }
        }
      }
    }

    var panelLedger = document.getElementById('panelQuyLedgerV4');
    if (panelLedger) {
      setAttr(panelLedger, 'data-bento-grid', 'quy-ledger');
      var children = panelLedger.children;
      if (children.length >= 1) {
        setAttr(children[0], 'data-bento-role', 'ledger-kpis');
        setAttr(children[0], 'data-bento-span', '12');
        for (var c = 0; c < children[0].children.length; c++) {
          setAttr(children[0].children[c], 'data-bento-hover', '1');
        }
      }
      var toolbarEl = findDirectChildContaining(panelLedger, '#v4LedgerScopeSelect');
      if (toolbarEl) {
        setAttr(toolbarEl, 'data-bento-role', 'ledger-toolbar');
        setAttr(toolbarEl, 'data-bento-span', '12');
      }
      if (children.length >= 3) {
        var listWrap = children[2];
        setAttr(listWrap, 'data-bento-role', 'ledger-list');
        setAttr(listWrap, 'data-bento-span', '12');
        for (var r = 0; r < listWrap.children.length; r++) {
          var rowCard = listWrap.children[r];
          if (rowCard.querySelector('.v4-tx-print')) {
            setAttr(rowCard, 'data-bento-role', 'ledger-tx-row');
            setAttr(rowCard, 'data-bento-hover', '1');
          } else {
            removeAttr(rowCard, 'data-bento-role');
            removeAttr(rowCard, 'data-bento-hover');
          }
        }
      }
    }
  }

  function annotateTabThongKe() {
    var tab = document.getElementById('tabThongKe');
    if (!tab) return;
    var subNav = tab.querySelector(':scope > div:first-child');
    if (subNav) setAttr(subNav, 'data-bento-role', 'mgmt-subtabs');

    var rosterPanel = document.getElementById('mgmtPanelRoster');
    if (rosterPanel) {
      setAttr(rosterPanel, 'data-bento-grid', 'mgmt-roster');
      var orgCard = document.getElementById('orgChartSummaryCard');
      if (orgCard) {
        setAttr(orgCard, 'data-bento-span', '7');
        setAttr(orgCard, 'data-bento-hover', '1');
      }
      var sumCards = document.getElementById('thongKeSummaryCards');
      if (sumCards) {
        setAttr(sumCards, 'data-bento-span', '5');
        for (var s = 0; s < sumCards.children.length; s++) {
          setAttr(sumCards.children[s], 'data-bento-hover', '1');
        }
      }
      var rosterFilter = findDirectChildContaining(rosterPanel, '#filterTkNganh');
      if (rosterFilter) {
        setAttr(rosterFilter, 'data-bento-role', 'roster-filter');
        setAttr(rosterFilter, 'data-bento-span', '12');
      }
      var tkList = document.getElementById('thongKeContainer');
      if (tkList) {
        setAttr(tkList, 'data-bento-span', '12');
        setAttr(tkList, 'data-bento-grid', 'roster-cards');
        for (var t = 0; t < tkList.children.length; t++) {
          var card = tkList.children[t];
          if (card.classList.contains('text-center')) {
            setAttr(card, 'data-bento-full', '1');
            removeAttr(card, 'data-bento-hover');
          } else {
            removeAttr(card, 'data-bento-full');
            setAttr(card, 'data-bento-hover', '1');
          }
        }
      }
    }

    var schedPanel = document.getElementById('mgmtPanelSchedule');
    if (schedPanel) {
      setAttr(schedPanel, 'data-bento-grid', 'mgmt-schedule');
      var boxLich = document.getElementById('boxChiaLich');
      var boxTk = document.getElementById('boxCapPhatTaiKhoan');
      var visLich = isVisibleElement(boxLich);
      var visTk = isVisibleElement(boxTk);
      if (boxLich) {
        setAttr(boxLich, 'data-bento-span', visLich && visTk ? '7' : '12');
      }
      if (boxTk) {
        setAttr(boxTk, 'data-bento-span', visLich && visTk ? '5' : '12');
      }
    }

    var repPanel = document.getElementById('mgmtPanelReports');
    if (repPanel) setAttr(repPanel, 'data-bento-grid', 'mgmt-reports');

    var saContainer = document.getElementById('superAdminConsoleContainer');
    if (saContainer) setAttr(saContainer, 'data-bento-grid', 'super-admin');

    var docsPanel = document.getElementById('mgmtPanelDocuments');
    if (docsPanel && docsPanel.children.length >= 2) {
      setAttr(docsPanel.children[0], 'data-bento-role', 'docs-toolbar');
      var docsGrid = docsPanel.children[1];
      setAttr(docsGrid, 'data-bento-grid', 'docs-cards');
      for (var d = 0; d < docsGrid.children.length; d++) {
        var docCard = docsGrid.children[d];
        if (docCard.querySelector('.v4-doc-preview')) {
          removeAttr(docCard, 'data-bento-full');
          setAttr(docCard, 'data-bento-hover', '1');
        } else {
          setAttr(docCard, 'data-bento-full', '1');
          removeAttr(docCard, 'data-bento-hover');
        }
      }
    }

    var permsPanel = document.getElementById('mgmtPanelPermissions');
    if (permsPanel && permsPanel.children.length >= 2) {
      setAttr(permsPanel.children[0], 'data-bento-role', 'perms-toolbar');
      var permsGrid = permsPanel.children[1];
      setAttr(permsGrid, 'data-bento-grid', 'perms-cards');
      for (var p = 0; p < permsGrid.children.length; p++) {
        var permCard = permsGrid.children[p];
        if (permCard.querySelector('.v4-btn-edit-perm')) {
          removeAttr(permCard, 'data-bento-full');
          setAttr(permCard, 'data-bento-hover', '1');
        } else {
          setAttr(permCard, 'data-bento-full', '1');
          removeAttr(permCard, 'data-bento-hover');
        }
      }
    }
  }

  function annotateTabCaNhan() {
    var tab = document.getElementById('tabCaNhan');
    if (!tab) return;
    setAttr(tab, 'data-bento-grid', 'profile');

    var identityCard = findDirectChildContaining(tab, '#myProfileCoverBanner');
    if (identityCard) {
      setAttr(identityCard, 'data-bento-role', 'profile-identity');
      setAttr(identityCard, 'data-bento-span', '4');
    }

    var customizerBox = document.getElementById('profileCustomizerBox');
    if (customizerBox) {
      setAttr(customizerBox, 'data-bento-role', 'profile-customizer');
      setAttr(customizerBox, 'data-bento-span', '8');
    }

    var promoCard = document.getElementById('myPromotionEngineCard');
    if (promoCard) {
      setAttr(promoCard, 'data-bento-role', 'profile-engine');
      setAttr(promoCard, 'data-bento-span', '8');
      setAttr(promoCard, 'data-bento-hover', '1');
    }

    var auditCard = findDirectChildContaining(tab, '#profileAuditHistoryContainer');
    if (auditCard) {
      setAttr(auditCard, 'data-bento-role', 'profile-audit');
      setAttr(auditCard, 'data-bento-span', '8');
    }
  }

  function annotateTabPhanHoi() {
    var tab = document.getElementById('tabPhanHoi');
    if (!tab) return;
    setAttr(tab, 'data-bento-grid', 'phanhoi');

    var formBox = document.getElementById('boxGuiPhanHoi');
    if (formBox) setAttr(formBox, 'data-bento-span', '5');

    var filterBar = findDirectChildContaining(tab, '#filterPhStatus');
    if (filterBar) setAttr(filterBar, 'data-bento-role', 'phanhoi-filter');

    var listBox = document.getElementById('phanHoiContainer');
    if (listBox) setAttr(listBox, 'data-bento-role', 'phanhoi-list');
  }

  // ==========================================================================
  // 2. SPLIT STUDIO: XEM TRUOC A4 TRUC TIEP TRONG TRINH SOAN VAN BAN DESKTOP
  // ==========================================================================
  function valOf(id) {
    var el = document.getElementById(id);
    return el ? el.value || '' : '';
  }

  function checkedOf(id) {
    var el = document.getElementById(id);
    return Boolean(el && el.checked);
  }

  function collectDocComposerFormData() {
    var docsApi = window.BMBS_V4_DOCS;
    var identity = docsApi && typeof docsApi.getIdentityConfig === 'function' ? docsApi.getIdentityConfig() : {};
    var user = window.__bmbsCore && typeof window.__bmbsCore.getCurrentUser === 'function'
      ? window.__bmbsCore.getCurrentUser()
      : null;

    var type = valOf('v4DocLoai') || 'BIEN_BAN_HOP';
    var blankBtn = document.getElementById('v4ModeBlankBtn');
    var paperMode = blankBtn && blankBtn.classList.contains('bg-blue-600') ? 'BLANK_PAPER' : 'COMPLETE';

    var data = {
      templateType: type,
      headerStyle: valOf('v4DocHeaderStyle') || 'NOI_BO',
      paperMode: paperMode,
      blankLines: Number(valOf('v4BlankLinesSelect') || 2),
      tieuDe: valOf('v4DocTieuDe').trim(),
      ngayLap: valOf('v4DocNgayLap').trim(),
      phamViNganh: valOf('v4DocScope') || 'TOAN_DOAN',
      nguoiLapPhieu: (user && user.fullName) || '',
    };

    if (type === 'BIEN_BAN_HOP') {
      data.gioBatDau = valOf('v4BbGioBD');
      data.gioKetThuc = valOf('v4BbGioKT');
      data.diaDiem = valOf('v4BbDiaDiem');
      data.attChaTuyenUyName = identity.chaTuyenUyName || '';
      data.attChaTuyenUyPresent = checkedOf('v4ChkChaTU');
      data.attChaPhoName = identity.chaPhoName || '';
      data.attChaPhoPresent = checkedOf('v4ChkChaPho');
      data.attChuToaName = identity.doanTruongName || '';
      data.attChuToaPresent = checkedOf('v4ChkChuToa');
      data.attThuKyName = identity.thuKyThuQuyName || '';
      data.attThuKyPresent = checkedOf('v4ChkThuKy');
      data.thanhPhanThamDu = valOf('v4BbThanhPhan');
      data.nguoiVang = valOf('v4BbVang');
      data.includeHuanTu = checkedOf('v4BbIncludeHuanTu');
      data.huanTuMuc1 = valOf('v4BbHuanTu1');
      data.huanTuMuc2 = valOf('v4BbHuanTu2');
      data.evalLichNgayThuong = valOf('v4BbLichThuong');
      data.evalLichChuaNhat = valOf('v4BbLichCN');
      data.evalLichViPham = valOf('v4BbLichViPham');
      data.khshDungHanChien = checkedOf('v4KhChien');
      data.khshDungHanAu = checkedOf('v4KhAu');
      data.khshDungHanThieu = checkedOf('v4KhThieu');
      data.khshDungHanNghia = checkedOf('v4KhNghia');
      data.khshTreHan = valOf('v4BbKhshTre');
      data.khshNhanXet = valOf('v4BbKhshNx');
      data.quyKyThu = valOf('v4BbQuyKy');
      data.quyThucThu = Number(valOf('v4BbQuyThu') || 0);
      data.quyTienMat = Number(valOf('v4BbQuyTM') || 0);
      data.quyChuyenKhoan = Number(valOf('v4BbQuyCK') || 0);
      data.quyLuyKe = Number(valOf('v4BbQuyLuyKe') || 0);
      data.quyChuaDong = valOf('v4BbQuyNo');
      data.keHoachHoaThieng = valOf('v4BbHoaThieng');
      data.keHoachSuKien = valOf('v4BbSuKien');
      data.tenKeHoachPhanCong = valOf('v4BbTenKHPC');
      data.giaiDapQuyetNghi = valOf('v4BbQuyetNghi');

      var taskRows = [];
      var taskMap = {};
      document.querySelectorAll('#v4TaskRowsHost .v4-task-inp').forEach(function (inp) {
        var idx = Number(inp.getAttribute('data-idx') || 0);
        var key = inp.getAttribute('data-k');
        if (!taskMap[idx]) taskMap[idx] = { congViec: '', phuTrach: '', phoiHop: '', hanHoanThanh: '' };
        if (key) taskMap[idx][key] = inp.value;
      });
      Object.keys(taskMap).sort(function (a, b) { return Number(a) - Number(b); }).forEach(function (k) {
        taskRows.push(taskMap[k]);
      });
      data.taskRows = taskRows;

      var opinionsEnabled = {};
      var opinions = {};
      document.querySelectorAll('#v4DocDynamicFields .v4-op-toggle').forEach(function (cb) {
        var k = cb.getAttribute('data-op');
        if (k) opinionsEnabled[k] = Boolean(cb.checked);
      });
      document.querySelectorAll('#v4DocDynamicFields .v4-op-input').forEach(function (inp) {
        var k = inp.getAttribute('data-op');
        if (k) opinions[k] = inp.value;
      });
      data.opinionsEnabled = opinionsEnabled;
      data.opinions = opinions;
    } else if (type === 'KE_HOACH') {
      data.doiTuongApDung = valOf('v4KhDoiTuong');
      data.chuDeChuongTrinh = valOf('v4KhChuDe');
      data.showScheduleTable = checkedOf('v4ChkKhSched');
      data.showBudgetTable = checkedOf('v4ChkKhBudget');
      data.showTaskTable = checkedOf('v4ChkKhTasks');
      data.includeSignatureNames = checkedOf('v4ChkKhSigNames');

      var secMap = {};
      document.querySelectorAll('#v4KhSectionsHost .v4-kh-sec-inp').forEach(function (inp) {
        var idx = Number(inp.getAttribute('data-idx') || 0);
        var key = inp.getAttribute('data-k');
        if (!secMap[idx]) secMap[idx] = { roman: '', title: '', body: '', visible: true };
        if (key) secMap[idx][key] = inp.value;
      });
      document.querySelectorAll('#v4KhSectionsHost .v4-kh-sec-vis').forEach(function (cb) {
        var idx = Number(cb.getAttribute('data-idx') || 0);
        if (!secMap[idx]) secMap[idx] = { roman: '', title: '', body: '', visible: true };
        secMap[idx].visible = Boolean(cb.checked);
      });
      data.khSections = Object.keys(secMap).sort(function (a, b) { return Number(a) - Number(b); }).map(function (k) {
        return secMap[k];
      });

      var scMap = {};
      document.querySelectorAll('#v4KhSchedRowsHost .v4-kh-sc-inp').forEach(function (inp) {
        var idx = Number(inp.getAttribute('data-idx') || 0);
        var key = inp.getAttribute('data-k');
        if (!scMap[idx]) scMap[idx] = { thoiGian: '', noiDung: '', phuTrach: '' };
        if (key) scMap[idx][key] = inp.value;
      });
      data.khScheduleRows = Object.keys(scMap).sort(function (a, b) { return Number(a) - Number(b); }).map(function (k) {
        return scMap[k];
      });

      var bMap = {};
      document.querySelectorAll('#v4BudgetRowsHost .v4-b-inp').forEach(function (inp) {
        var idx = Number(inp.getAttribute('data-idx') || 0);
        var key = inp.getAttribute('data-k');
        if (!bMap[idx]) bMap[idx] = { item: '', qty: 1, unitPrice: 0 };
        if (key) bMap[idx][key] = key === 'item' ? inp.value : Number(inp.value || 0);
      });
      data.duTruKinhPhi = Object.keys(bMap).sort(function (a, b) { return Number(a) - Number(b); }).map(function (k) {
        return bMap[k];
      });

      var khTaskMap = {};
      document.querySelectorAll('#v4KhTaskRowsHost .v4-task-inp').forEach(function (inp) {
        var idx = Number(inp.getAttribute('data-idx') || 0);
        var key = inp.getAttribute('data-k');
        if (!khTaskMap[idx]) khTaskMap[idx] = { congViec: '', phuTrach: '', phoiHop: '', hanHoanThanh: '' };
        if (key) khTaskMap[idx][key] = inp.value;
      });
      data.taskRows = Object.keys(khTaskMap).sort(function (a, b) { return Number(a) - Number(b); }).map(function (k) {
        return khTaskMap[k];
      });
    } else if (type === 'PHIEU_THU' || type === 'PHIEU_CHI') {
      var pmRadio = document.querySelector('input[name="v4PayMethod"]:checked');
      data.paymentMethod = pmRadio ? pmRadio.value : 'TIEN_MAT';
      data.nguoiNopNhan = valOf('v4FldNguoi');
      data.soTien = Number(valOf('v4FldSoTien') || 0);
      data.soTienChu = window.BMBS_V4 && typeof window.BMBS_V4.docSoTienTiengViet === 'function'
        ? window.BMBS_V4.docSoTienTiengViet(data.soTien)
        : '';
      data.noiDung = valOf('v4FldNoiDung');
      data.chungTuKemTheo = valOf('v4FldChungTu');
      data.includeChaConfirm = checkedOf('v4ChkChaConfirm');
    } else if (type === 'BIEN_BAN_KY_LUAT') {
      data.duongSu = valOf('v4FldDuongSu');
      data.lichSuViPham = valOf('v4FldLichSuKL');
      data.noiDungChinh = valOf('v4FldNoiDung');
      data.yKienDuongSu = valOf('v4FldYKien');
      data.hinhThucXuLy = valOf('v4FldXuLy');
      data.daiDienBanKl = valOf('v4FldDaiDienKL');
      data.includeChaConfirm = checkedOf('v4ChkChaConfirm');
    } else if (type === 'QUYET_DINH_NHAN_SU') {
      data.nhanSuLoai = valOf('v4FldNsLoai');
      data.hieuLucTu = valOf('v4FldHieuLuc');
      data.doiTuongApDung = valOf('v4KhDoiTuong');
      data.noiDungChinh = valOf('v4FldNoiDung');

      var stMap = {};
      document.querySelectorAll('#v4StaffRowsHost .v4-st-inp').forEach(function (inp) {
        var idx = Number(inp.getAttribute('data-idx') || 0);
        var key = inp.getAttribute('data-k');
        if (!stMap[idx]) stMap[idx] = { hoTen: '', capBac: '', nhiemVu: '', ghiChu: '' };
        if (key) stMap[idx][key] = inp.value;
      });
      data.staffRows = Object.keys(stMap).sort(function (a, b) { return Number(a) - Number(b); }).map(function (k) {
        return stMap[k];
      });
    } else {
      data.kinhTrinh = valOf('v4FldKinhTrinh');
      data.doiTuongApDung = valOf('v4KhDoiTuong');
      data.noiDungChinh = valOf('v4FldNoiDung');
      data.ketLuanPhanCong = valOf('v4FldKetLuan');
    }

    return data;
  }

  function fitBentoDocPreviewScale() {
    var viewport = document.getElementById('bentoDocLiveViewport');
    var outer = document.getElementById('bentoDocLiveScaleOuter');
    var inner = document.getElementById('bentoDocLiveScaleInner');
    if (!viewport || !outer || !inner) return;
    var availW = Math.max(300, viewport.clientWidth - 28);
    var baseW = 720;
    var scale = Math.min(1, Math.max(0.45, availW / baseW));
    inner.style.width = baseW + 'px';
    inner.style.transform = 'scale(' + scale.toFixed(4) + ')';
    inner.style.transformOrigin = 'top left';
    var naturalH = inner.scrollHeight || inner.offsetHeight || 960;
    outer.style.width = Math.floor(baseW * scale) + 'px';
    outer.style.height = Math.ceil(naturalH * scale) + 'px';
  }

  function renderBentoDocLivePreview() {
    var pane = document.getElementById('bentoDocLivePreviewPane');
    var inner = document.getElementById('bentoDocLiveScaleInner');
    var badge = document.getElementById('bentoDocModeBadge');
    var docsApi = window.BMBS_V4_DOCS;
    if (!pane || !inner || !docsApi || typeof docsApi.generateA4HtmlFromForm !== 'function') return;

    var formData = collectDocComposerFormData();
    if (badge) {
      badge.textContent = formData.paperMode === 'BLANK_PAPER' ? 'Phôi ghi tay' : 'A4 Trực tiếp';
    }
    var prevScroll = document.getElementById('bentoDocLiveViewport')
      ? document.getElementById('bentoDocLiveViewport').scrollTop
      : 0;
    inner.innerHTML = docsApi.generateA4HtmlFromForm(formData.templateType, formData, '');
    fitBentoDocPreviewScale();
    var vp = document.getElementById('bentoDocLiveViewport');
    if (vp) vp.scrollTop = prevScroll;
  }

  function scheduleDocPreviewRefresh() {
    if (docPreviewTimer) clearTimeout(docPreviewTimer);
    docPreviewTimer = window.setTimeout(function () {
      docPreviewTimer = 0;
      renderBentoDocLivePreview();
    }, 110);
  }

  function teardownDocLivePreview() {
    var pane = document.getElementById('bentoDocLivePreviewPane');
    if (pane && pane.parentNode) {
      pane.parentNode.removeChild(pane);
    }
  }

  function syncV4Modals() {
    var activeModal = document.getElementById('v4ActiveModal');
    var activePanel = activeModal ? activeModal.querySelector(':scope > .v4-modal-panel') : null;

    if (activePanel) {
      if (activePanel.querySelector('#v4DocDynamicFields')) {
        setAttr(activePanel, 'data-bento-modal', 'doc-composer');
        if (isDesktopActive()) {
          var pane = document.getElementById('bentoDocLivePreviewPane');
          if (!pane) {
            pane = document.createElement('aside');
            pane.id = 'bentoDocLivePreviewPane';
            pane.className = 'bento-doc-live-pane tntt-xmas-no-translate';
            pane.innerHTML =
              '<div class="bento-doc-live-head">' +
              '  <div class="bento-doc-live-title">' +
              '    <i class="fa-solid fa-file-lines text-[#B4121B]"></i>' +
              '    <span>Xem trước trang giấy A4</span>' +
              '    <span id="bentoDocModeBadge" class="bento-doc-live-badge">A4 Trực tiếp</span>' +
              '  </div>' +
              '  <button type="button" id="bentoDocOpenFullPreview" class="bento-doc-live-fullbtn">' +
              '    <i class="fa-solid fa-expand mr-1"></i>Phóng to &amp; In' +
              '  </button>' +
              '</div>' +
              '<div id="bentoDocLiveViewport" class="bento-doc-live-viewport">' +
              '  <div id="bentoDocLiveScaleOuter" class="v4-a4-scale-outer">' +
              '    <div id="bentoDocLiveScaleInner" class="v4-a4-scale-inner"></div>' +
              '  </div>' +
              '</div>';
            activePanel.appendChild(pane);
            var fullBtn = document.getElementById('bentoDocOpenFullPreview');
            if (fullBtn) {
              fullBtn.addEventListener('click', function () {
                var origBtn = document.getElementById('v4PreviewDraftDoc');
                if (origBtn) origBtn.click();
              });
            }
            if (window.gsap && typeof window.gsap.fromTo === 'function' && !prefersReducedMotion()) {
              window.gsap.fromTo(
                pane,
                { opacity: 0, x: 14 },
                { opacity: 1, x: 0, duration: 0.28, ease: 'power2.out', clearProps: 'transform,opacity' }
              );
            }
          }
          if (!docModalWiredMap.has(activePanel)) {
            docModalWiredMap.add(activePanel);
            activePanel.addEventListener('input', function (ev) {
              if (ev.target && ev.target.closest('#bentoDocLivePreviewPane')) return;
              scheduleDocPreviewRefresh();
            });
            activePanel.addEventListener('change', function (ev) {
              if (ev.target && ev.target.closest('#bentoDocLivePreviewPane')) return;
              scheduleDocPreviewRefresh();
            });
            activePanel.addEventListener('click', function (ev) {
              if (!ev.target || ev.target.closest('#bentoDocLivePreviewPane')) return;
              if (ev.target.closest('button')) {
                scheduleDocPreviewRefresh();
              }
            });
          }
          renderBentoDocLivePreview();
        } else {
          teardownDocLivePreview();
        }
      } else {
        teardownDocLivePreview();
        if (activePanel.querySelector('#v4A4Viewport')) {
          setAttr(activePanel, 'data-bento-modal', 'a4-preview');
        } else if (activePanel.querySelector('#v4EditPermRole')) {
          setAttr(activePanel, 'data-bento-modal', 'perm-editor');
        } else if (activePanel.querySelector('#v4TxLoai')) {
          setAttr(activePanel, 'data-bento-modal', 'treasury-tx');
        } else {
          removeAttr(activePanel, 'data-bento-modal');
        }
      }
    } else {
      teardownDocLivePreview();
    }

    var previewOverlay = document.getElementById('v4PreviewOverlayModal');
    var overlayPanel = previewOverlay ? previewOverlay.querySelector(':scope > .v4-modal-panel') : null;
    if (overlayPanel) {
      setAttr(overlayPanel, 'data-bento-modal', 'a4-preview');
    }
  }

  function annotateAll() {
    if (!isDesktopActive() || isApplying) return;
    isApplying = true;
    try {
      annotateLogin();
      annotateTabLich();
      annotateTabKhsh();
      annotateTabKyLuat();
      annotateTabQuy();
      annotateTabThongKe();
      annotateTabCaNhan();
      annotateTabPhanHoi();
      syncV4Modals();
    } finally {
      isApplying = false;
    }
  }

  function syncEnabledState() {
    var rootEl = document.documentElement;
    var active = isDesktopActive();
    rootEl.classList.toggle(ROOT_CLASS, active);
    if (active) {
      rootEl.style.setProperty('--tntt-bento-max-w', getMaxWidth());
      annotateAll();
    } else {
      rootEl.style.removeProperty('--tntt-bento-max-w');
      teardownDocLivePreview();
    }
  }

  function scheduleAnnotate() {
    if (rafScheduled || isApplying) return;
    rafScheduled = true;
    requestAnimationFrame(function () {
      rafScheduled = false;
      syncEnabledState();
    });
  }

  function startObserver() {
    if (observerStarted || !document.body) return;
    observerStarted = true;

    var observer = new MutationObserver(function (mutations) {
      if (isApplying) return;
      var relevant = false;
      for (var i = 0; i < mutations.length; i++) {
        var t = mutations[i].target;
        if (!t || t.nodeType !== 1) continue;
        if (t.id === 'tnttChristmasCanvas' || t.id === 'tnttSparkleLayer') continue;
        if (t.id === 'bentoDocLivePreviewPane' || (t.closest && t.closest('#bentoDocLivePreviewPane'))) {
          continue;
        }
        relevant = true;
        break;
      }
      if (relevant) {
        scheduleAnnotate();
      }
    });

    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['class'],
    });

    if (desktopMql) {
      if (typeof desktopMql.addEventListener === 'function') {
        desktopMql.addEventListener('change', syncEnabledState);
      } else if (typeof desktopMql.addListener === 'function') {
        desktopMql.addListener(syncEnabledState);
      }
    }

    window.addEventListener(
      'resize',
      function () {
        if (docResizeRaf) cancelAnimationFrame(docResizeRaf);
        docResizeRaf = requestAnimationFrame(function () {
          docResizeRaf = 0;
          syncEnabledState();
          if (document.getElementById('bentoDocLivePreviewPane')) {
            fitBentoDocPreviewScale();
          }
        });
      },
      { passive: true }
    );
  }

  function bootstrap() {
    syncEnabledState();
    startObserver();
  }

  window.TNTT_DESKTOP_BENTO = {
    reapply: syncEnabledState,
    isActive: isDesktopActive,
    refreshDocPreview: renderBentoDocLivePreview,
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootstrap, { once: true });
  } else {
    bootstrap();
  }
})();
