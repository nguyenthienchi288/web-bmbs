/**
 * ============================================================================
 * TNTT UI ENGINE & MÙA VỌNG / GIÁNG SINH OVERLAY (public/tntt-ui-engine.js)
 * ============================================================================
 * Hoạt động độc lập ở lớp phủ phía trên bmbs-body.html & bmbs-app.js.
 * - Không sửa/xóa DOM gốc gây null reference trong bmbs-app.js.
 * - Bảo toàn giá trị logic gốc cho <option> chưa có thuộc tính value.
 * - Tối ưu MutationObserver theo nhịp requestAnimationFrame (60fps).
 */
(function () {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (window.__tnttUiEngineInitialized) {
    if (window.TNTT_UI_ENGINE && typeof window.TNTT_UI_ENGINE.reapply === 'function') {
      window.TNTT_UI_ENGINE.reapply();
    }
    return;
  }
  window.__tnttUiEngineInitialized = true;

  var SKIP_TAGS = {
    SCRIPT: 1,
    STYLE: 1,
    NOSCRIPT: 1,
    CODE: 1,
    PRE: 1,
    SVG: 1,
    CANVAS: 1,
    TEXTAREA: 1,
  };

  // Vùng chứa tên riêng cá nhân / nội dung Giáng Sinh không được tự dịch đè
  var PROTECTED_SELECTOR =
    '#userFullName, #myProfileFullName, .tntt-xmas-no-translate, [data-tntt-xmas-node="1"]';

  var textNodeOrigMap = new WeakMap();
  var exactTextMap = new Map();
  var prefixReplacements = []; // [origPrefix, targetPrefix]
  var exactPlaceholderMap = new Map();
  var exactTitleMap = new Map();

  var isApplying = false;
  var rafScheduled = false;
  var observerStarted = false;

  // State cho Giáng Sinh
  var snowCanvas = null;
  var snowCtx = null;
  var snowParticles = [];
  var snowRafId = 0;
  var snowUserDisabled = false;
  var snowModeRunning = false;
  var sparkleLayer = null;
  var activeSparkleCount = 0;
  var greetingTimerId = 0;
  var greetingAutoTriggered = false;
  var lastMainAppHidden = true;

  try {
    snowUserDisabled = localStorage.getItem('TNTT_XMAS_SNOW_OFF') === '1';
  } catch (e) {
    snowUserDisabled = false;
  }

  function getConfig() {
    return window.TNTT_UI_CONFIG || {};
  }

  function getChristmasConfig() {
    var cfg = getConfig()['0_CAU_HINH_GIANG_SINH'];
    return cfg && typeof cfg === 'object' ? cfg : { enabled: false };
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

  // ==========================================================================
  // 1. BIÊN DỊCH TỪ ĐIỂN & QUY TẮC ẨN/HIỆN CSS
  // ==========================================================================
  function compileDictionaries() {
    exactTextMap.clear();
    prefixReplacements = [];
    exactPlaceholderMap.clear();
    exactTitleMap.clear();

    var cfg = getConfig();
    var sectionKeys = Object.keys(cfg);
    for (var i = 0; i < sectionKeys.length; i++) {
      var secKey = sectionKeys[i];
      if (secKey === '0_CAU_HINH_GIANG_SINH') continue;
      var sec = cfg[secKey];
      if (!sec || typeof sec !== 'object') continue;

      if (sec.TEXTS && typeof sec.TEXTS === 'object') {
        collectTextPairs(sec.TEXTS);
      }
      if (sec.TOAST_VA_THONG_BAO && typeof sec.TOAST_VA_THONG_BAO === 'object') {
        collectTextPairs(sec.TOAST_VA_THONG_BAO);
      }
      if (sec.PLACEHOLDERS && typeof sec.PLACEHOLDERS === 'object') {
        collectAttrPairs(sec.PLACEHOLDERS, exactPlaceholderMap);
      }
      if (sec.TITLES && typeof sec.TITLES === 'object') {
        collectAttrPairs(sec.TITLES, exactTitleMap);
      }
    }

    // Sắp xếp prefix dài nhất trước để tránh khớp nhầm chuỗi ngắn
    prefixReplacements.sort(function (a, b) {
      return b[0].length - a[0].length;
    });

    applyVisibilityRules(cfg);
  }

  function collectTextPairs(dict) {
    var keys = Object.keys(dict);
    for (var i = 0; i < keys.length; i++) {
      var orig = keys[i];
      var target = dict[orig];
      if (typeof target !== 'string') continue;
      var trimmedOrig = orig.trim();
      var trimmedTarget = target.trim();
      if (!trimmedOrig || trimmedOrig === trimmedTarget) continue;

      if (/[:：]\s*$/.test(orig) || /\s$/.test(orig)) {
        prefixReplacements.push([orig, target]);
      }
      exactTextMap.set(trimmedOrig, trimmedTarget);
    }
  }

  function collectAttrPairs(dict, targetMap) {
    var keys = Object.keys(dict);
    for (var i = 0; i < keys.length; i++) {
      var orig = keys[i];
      var target = dict[orig];
      if (typeof target !== 'string') continue;
      if (orig !== target) {
        targetMap.set(orig, target);
      }
    }
  }

  function applyVisibilityRules(cfg) {
    var section10 = cfg['10_TU_DIEN_CUM_TU_DONG_VA_TOAST'];
    var list =
      section10 && Array.isArray(section10.AN_PHAN_TU_TUY_CHON)
        ? section10.AN_PHAN_TU_TUY_CHON
        : [];

    var cssLines = [];
    for (var i = 0; i < list.length; i++) {
      var item = list[i];
      if (item && item.show === false && typeof item.selector === 'string' && item.selector.trim()) {
        cssLines.push(item.selector.trim() + ' { display: none !important; }');
      }
    }

    var styleEl = document.getElementById('tntt-visibility-rules');
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = 'tntt-visibility-rules';
      (document.head || document.documentElement).appendChild(styleEl);
    }
    var cssText = cssLines.join('\n');
    if (styleEl.textContent !== cssText) {
      styleEl.textContent = cssText;
    }
  }

  // ==========================================================================
  // 2. BỘ ĐỒNG BỘ CHỮ & THUỘC TÍNH AN TOÀN TRÊN DOM
  // ==========================================================================
  function translateTrimmedText(trimmedOrig) {
    if (!trimmedOrig) return null;
    if (/^[0-9.,+\-:/%\s•|()]+$/.test(trimmedOrig)) return null;

    if (exactTextMap.has(trimmedOrig)) {
      return exactTextMap.get(trimmedOrig);
    }
    for (var i = 0; i < prefixReplacements.length; i++) {
      var pair = prefixReplacements[i];
      var pOrig = pair[0];
      var pOrigTrim = pOrig.trim();
      if (trimmedOrig.indexOf(pOrig) === 0) {
        return pair[1] + trimmedOrig.slice(pOrig.length);
      }
      if (pOrigTrim && trimmedOrig.indexOf(pOrigTrim) === 0 && trimmedOrig.length > pOrigTrim.length) {
        return pair[1].trim() + trimmedOrig.slice(pOrigTrim.length);
      }
    }
    return null;
  }

  function isProtectedElement(el) {
    if (!el || el.nodeType !== 1) return false;
    if (SKIP_TAGS[el.tagName]) return true;
    if (el.isContentEditable) return true;
    if (typeof el.closest === 'function' && el.closest(PROTECTED_SELECTOR)) return true;
    return false;
  }

  function syncOptionNode(opt) {
    if (exactTextMap.size === 0 && prefixReplacements.length === 0) return;
    var origText = opt.dataset.tnttOrigText;
    if (origText === undefined) {
      origText = (opt.textContent || '').trim();
      opt.dataset.tnttOrigText = origText;
      // BẢO TOÀN GIÁ TRỊ LOGIC: gán value gốc nếu HTML chưa có value tường minh
      if (!opt.hasAttribute('value') && origText) {
        opt.setAttribute('value', origText);
      }
    }
    var mapped = translateTrimmedText(origText);
    if (mapped !== null && opt.textContent !== mapped) {
      opt.textContent = mapped;
    }
  }

  function syncElementAttributes(el) {
    if (el.nodeType !== 1 || isProtectedElement(el)) return;

    if (el.tagName === 'OPTION') {
      syncOptionNode(el);
      return;
    }

    if (
      (exactPlaceholderMap.size > 0) &&
      (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') &&
      el.hasAttribute('placeholder')
    ) {
      var origPh = el.dataset.tnttOrigPh;
      if (origPh === undefined) {
        origPh = el.getAttribute('placeholder') || '';
        el.dataset.tnttOrigPh = origPh;
      }
      var nextPh =
        (el.id && exactPlaceholderMap.get('#' + el.id)) || exactPlaceholderMap.get(origPh);
      if (typeof nextPh === 'string' && el.getAttribute('placeholder') !== nextPh) {
        el.setAttribute('placeholder', nextPh);
      }
    }

    if (exactTitleMap.size > 0 && el.hasAttribute('title')) {
      var origTitle = el.dataset.tnttOrigTitle;
      if (origTitle === undefined) {
        origTitle = el.getAttribute('title') || '';
        el.dataset.tnttOrigTitle = origTitle;
      }
      var nextTitle =
        (el.id && exactTitleMap.get('#' + el.id)) || exactTitleMap.get(origTitle);
      if (typeof nextTitle === 'string' && el.getAttribute('title') !== nextTitle) {
        el.setAttribute('title', nextTitle);
      }
    }
  }

  function syncTextNode(node) {
    if (exactTextMap.size === 0 && prefixReplacements.length === 0) return;
    var parent = node.parentElement;
    if (!parent || isProtectedElement(parent)) return;
    if (parent.tagName === 'OPTION') return; // đã xử lý riêng ở syncOptionNode
    if (parent.tagName === 'INPUT' || parent.tagName === 'TEXTAREA') return;

    var raw = node.nodeValue || '';
    if (!raw || !raw.trim()) return;

    var origTrimmed = textNodeOrigMap.get(node);
    if (origTrimmed === undefined) {
      origTrimmed = raw.trim();
      textNodeOrigMap.set(node, origTrimmed);
    }

    var translated = translateTrimmedText(origTrimmed);
    if (translated === null) return;

    // Giữ khoảng trắng đầu/đuôi để không dính sát icon <i>
    var leadMatch = raw.match(/^\s*/);
    var trailMatch = raw.match(/\s*$/);
    var leading = leadMatch ? leadMatch[0] : '';
    var trailing = trailMatch ? trailMatch[0] : '';
    var nextVal = leading + translated + trailing;

    if (node.nodeValue !== nextVal) {
      node.nodeValue = nextVal;
    }
  }

  function applyTextsToTree(root) {
    if (!root) return;
    if (
      exactTextMap.size === 0 &&
      prefixReplacements.length === 0 &&
      exactPlaceholderMap.size === 0 &&
      exactTitleMap.size === 0
    ) {
      return;
    }

    if (root.nodeType === 1) {
      if (isProtectedElement(root)) return;
      syncElementAttributes(root);
      var allEls = root.querySelectorAll('*');
      for (var i = 0; i < allEls.length; i++) {
        syncElementAttributes(allEls[i]);
      }
    }

    var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
    var current;
    while ((current = walker.nextNode())) {
      syncTextNode(current);
    }
  }

  // ==========================================================================
  // 3. CHỦ ĐỀ GIÁNG SINH TNTT (TUYẾT RƠI + ĐĂNG NHẬP + THIỆP + SPARKLE)
  // ==========================================================================
  function injectLoginChristmasDecor(xmasCfg) {
    var loginScreen = document.getElementById('loginScreen');
    if (!loginScreen) return;
    var card = loginScreen.querySelector(':scope > div') || loginScreen.firstElementChild;
    if (!card) return;

    var logo = document.getElementById('loginLogo');
    if (logo && logo.parentElement && !logo.parentElement.querySelector('[data-tntt-xmas-star="1"]')) {
      logo.classList.add('tntt-xmas-login-halo');
      var starBadge = document.createElement('span');
      starBadge.setAttribute('data-tntt-xmas-node', '1');
      starBadge.setAttribute('data-tntt-xmas-star', '1');
      starBadge.className = 'tntt-xmas-bethlehem-crown';
      starBadge.innerHTML =
        '<svg viewBox="0 0 32 32" width="22" height="22" aria-hidden="true">' +
        '<path fill="#f59e0b" stroke="#fff7ed" stroke-width="1.3" d="M16 1.5l3.3 9.7 9.9.2-7.9 6.1 2.9 9.7-8.2-5.8-8.2 5.8 2.9-9.7-7.9-6.1 9.9-.2z"/>' +
        '</svg>';
      logo.parentElement.appendChild(starBadge);
    }

    var ribbonEl = card.querySelector('[data-tntt-xmas-ribbon="1"]');
    if (!ribbonEl) {
      ribbonEl = document.createElement('div');
      ribbonEl.setAttribute('data-tntt-xmas-node', '1');
      ribbonEl.setAttribute('data-tntt-xmas-ribbon', '1');
      ribbonEl.className = 'tntt-xmas-login-ribbon';
      card.insertBefore(ribbonEl, card.firstChild);
    }
    var ribbonText = String(xmasCfg.loginRibbonText || '').trim();
    ribbonEl.style.display = ribbonText ? '' : 'none';
    ribbonEl.textContent = ribbonText;

    var wishEl = card.querySelector('[data-tntt-xmas-wish="1"]');
    if (!wishEl) {
      wishEl = document.createElement('p');
      wishEl.setAttribute('data-tntt-xmas-node', '1');
      wishEl.setAttribute('data-tntt-xmas-wish', '1');
      wishEl.className = 'tntt-xmas-login-wish';
      card.appendChild(wishEl);
    }
    var wishText = String(xmasCfg.loginSubWish || '').trim();
    wishEl.style.display = wishText ? '' : 'none';
    wishEl.textContent = wishText;
  }

  function injectHeaderChristmasBadge(xmasCfg) {
    var roleBadge = document.getElementById('userRoleBadge');
    if (!roleBadge || !roleBadge.parentElement) return;
    var badgeEl = roleBadge.parentElement.querySelector('[data-tntt-xmas-header-badge="1"]');
    var rawHeaderText =
      xmasCfg.headerBadgeText !== undefined
        ? xmasCfg.headerBadgeText
        : xmasCfg.headerSeasonBadge;
    var text = String(rawHeaderText || '').trim();
    if (!text) {
      if (badgeEl) badgeEl.style.display = 'none';
      return;
    }
    if (!badgeEl) {
      badgeEl = document.createElement('div');
      badgeEl.setAttribute('data-tntt-xmas-node', '1');
      badgeEl.setAttribute('data-tntt-xmas-header-badge', '1');
      badgeEl.className = 'tntt-xmas-header-pill';
      roleBadge.parentElement.appendChild(badgeEl);
    }
    badgeEl.style.display = '';
    badgeEl.textContent = text;
  }

  function escapeText(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function isMainAppVisible() {
    var mainApp = document.getElementById('mainApp');
    return Boolean(mainApp && !mainApp.classList.contains('hidden'));
  }

  function getCurrentHeaderFullName() {
    var el = document.getElementById('userFullName');
    if (!el) return '';
    var txt = (el.textContent || '').trim();
    if (!txt || txt === 'Họ và Tên' || txt === '...') return '';
    return txt;
  }

  function showGreetingCard(forceShow) {
    var xmasCfg = getChristmasConfig();
    if (xmasCfg.enabled === false) return;

    var displayName = getCurrentHeaderFullName();
    var showOnce = xmasCfg.greetingShowOncePerSession !== false;
    if (!forceShow && showOnce) {
      try {
        if (sessionStorage.getItem('TNTT_XMAS_GREETING_SHOWN') === '1') {
          return;
        }
        sessionStorage.setItem('TNTT_XMAS_GREETING_SHOWN', '1');
      } catch (e) {}
    }

    closeGreetingCard();

    var overlay = document.createElement('div');
    overlay.id = 'tnttChristmasGreetingModal';
    overlay.setAttribute('data-tntt-xmas-node', '1');
    overlay.className = 'tntt-xmas-greeting-backdrop';

    var rawTitle = String(xmasCfg.greetingTitleTemplate || 'Merry Christmas, {name}!');
    var titleFallback = String(xmasCfg.greetingTitleFallback || 'Merry Christmas!');
    var titleText = displayName ? rawTitle.replace(/\{name\}/gi, displayName) : titleFallback;
    var eyebrowText = String(xmasCfg.greetingSubtitle || 'PEACE & JOY IN CHRIST').trim();
    var bodyText = String(xmasCfg.greetingBody || '').trim();
    var btnText = String(xmasCfg.greetingButtonText || 'Continue');
    var autoMs = Number(xmasCfg.greetingAutoCloseMs);
    if (!Number.isFinite(autoMs) || autoMs < 0) autoMs = 4500;

    overlay.innerHTML =
      '<div class="tntt-xmas-greeting-card" role="dialog" aria-modal="true">' +
      '  <div class="tntt-xmas-greeting-stars" aria-hidden="true">✦ ✧ ✦</div>' +
      '  <div class="tntt-xmas-greeting-emblem" aria-hidden="true">' +
      '    <svg viewBox="0 0 48 48" width="44" height="44">' +
      '      <circle cx="24" cy="24" r="21" fill="rgba(245,158,11,0.16)" stroke="#fbbf24" stroke-width="1.5"/>' +
      '      <path fill="#f59e0b" d="M24 5l4.4 13.1 13.6.3-10.9 8.3 4 13.3L24 32.1 12.9 40l4-13.3L6 18.4l13.6-.3z"/>' +
      '    </svg>' +
      '  </div>' +
      (eyebrowText
        ? '  <div class="tntt-xmas-greeting-badge">' + escapeText(eyebrowText) + '</div>'
        : '') +
      '  <h2 class="tntt-xmas-greeting-title">' +
      escapeText(titleText) +
      '</h2>' +
      (bodyText ? '<p class="tntt-xmas-greeting-body">' + escapeText(bodyText) + '</p>' : '') +
      '  <button type="button" class="tntt-xmas-greeting-btn">' +
      escapeText(btnText) +
      '</button>' +
      (autoMs > 0
        ? '<div class="tntt-xmas-greeting-progress"><div class="tntt-xmas-greeting-progress-bar" style="animation-duration:' +
          autoMs +
          'ms"></div></div>'
        : '') +
      '</div>';

    overlay.addEventListener('click', function () {
      closeGreetingCard();
    });

    document.body.appendChild(overlay);

    if (autoMs > 0) {
      greetingTimerId = window.setTimeout(function () {
        closeGreetingCard();
      }, autoMs);
    }
  }

  function closeGreetingCard() {
    if (greetingTimerId) {
      clearTimeout(greetingTimerId);
      greetingTimerId = 0;
    }
    var existing = document.getElementById('tnttChristmasGreetingModal');
    if (existing && existing.parentNode) {
      existing.classList.add('is-closing');
      window.setTimeout(function () {
        if (existing.parentNode) existing.parentNode.removeChild(existing);
      }, 220);
    }
  }

  function checkAndTriggerPostLoginGreeting() {
    var visible = isMainAppVisible();
    var hasUser = Boolean(getCurrentHeaderFullName());
    if (visible && hasUser) {
      if (!greetingAutoTriggered && lastMainAppHidden) {
        greetingAutoTriggered = true;
        showGreetingCard(false);
      } else if (!greetingAutoTriggered) {
        greetingAutoTriggered = true;
        showGreetingCard(false);
      }
    } else if (!visible) {
      greetingAutoTriggered = false;
    }
    lastMainAppHidden = !visible;
    syncFloatingControlVisibility();
  }

  function ensureFloatingControl() {
    var xmasCfg = getChristmasConfig();
    var fab = document.getElementById('tnttChristmasFab');
    if (xmasCfg.enabled === false || xmasCfg.showFloatingControl === false) {
      if (fab && fab.parentNode) fab.parentNode.removeChild(fab);
      return;
    }
    if (!fab) {
      fab = document.createElement('div');
      fab.id = 'tnttChristmasFab';
      fab.setAttribute('data-tntt-xmas-node', '1');
      fab.className = 'tntt-xmas-fab no-print';

      var cardLabel = String(xmasCfg.floatingCardLabel || 'Christmas Card');
      var btnReplay = document.createElement('button');
      btnReplay.type = 'button';
      btnReplay.id = 'tnttChristmasCardBtn';
      btnReplay.className = 'tntt-xmas-fab-btn';
      btnReplay.title = cardLabel;
      btnReplay.setAttribute('aria-label', cardLabel);
      btnReplay.textContent = '🎄';
      btnReplay.addEventListener('click', function () {
        showGreetingCard(true);
      });

      var btnSnow = document.createElement('button');
      btnSnow.type = 'button';
      btnSnow.id = 'tnttChristmasSnowToggleBtn';
      btnSnow.className = 'tntt-xmas-fab-btn';
      btnSnow.addEventListener('click', function () {
        toggleSnow();
      });

      fab.appendChild(btnReplay);
      fab.appendChild(btnSnow);
      document.body.appendChild(fab);
    } else {
      var existingCardBtn = document.getElementById('tnttChristmasCardBtn');
      if (existingCardBtn) {
        var nextCardLabel = String(xmasCfg.floatingCardLabel || 'Christmas Card');
        existingCardBtn.title = nextCardLabel;
        existingCardBtn.setAttribute('aria-label', nextCardLabel);
      }
    }
    updateSnowToggleIcon();
    syncFloatingControlVisibility();
  }

  function updateSnowToggleIcon() {
    var btn = document.getElementById('tnttChristmasSnowToggleBtn');
    if (!btn) return;
    var xmasCfg = getChristmasConfig();
    var label = snowUserDisabled
      ? String(xmasCfg.snowStatusOffLabel || 'Snowfall: Off')
      : String(xmasCfg.snowStatusOnLabel || 'Snowfall: On');
    btn.textContent = snowUserDisabled ? '🚫' : '❄️';
    btn.title = label;
    btn.setAttribute('aria-label', label);
    btn.style.opacity = snowUserDisabled ? '0.65' : '1';
  }

  function syncFloatingControlVisibility() {
    var fab = document.getElementById('tnttChristmasFab');
    if (!fab) return;
    fab.style.display = isMainAppVisible() ? 'flex' : 'none';
  }

  // ==========================================================================
  // 4. TUYẾT RƠI & BỤI SAO VÀNG (CANVAS NHẸ 60FPS)
  // ==========================================================================
  function shouldSnowRunNow() {
    var xmasCfg = getChristmasConfig();
    if (xmasCfg.enabled === false || snowUserDisabled || prefersReducedMotion()) return false;
    if (document.hidden) return false;
    if (isMainAppVisible()) {
      return xmasCfg.showSnowInApp !== false;
    }
    return xmasCfg.showSnowOnLogin !== false;
  }

  function getTargetParticleCount() {
    var xmasCfg = getChristmasConfig();
    var density = String(xmasCfg.snowDensity || 'medium').toLowerCase();
    var isMobile = window.innerWidth < 640;
    if (density === 'light') return isMobile ? 16 : 24;
    if (density === 'heavy') return isMobile ? 36 : 58;
    return isMobile ? 24 : 38;
  }

  function initSnowParticles(width, height) {
    var count = getTargetParticleCount();
    snowParticles = [];
    for (var i = 0; i < count; i++) {
      var isGoldStar = i % 5 === 0;
      snowParticles.push({
        x: Math.random() * width,
        y: Math.random() * height,
        r: isGoldStar ? 1.4 + Math.random() * 1.6 : 1.5 + Math.random() * 2.4,
        vy: 0.45 + Math.random() * 0.85,
        vx: (Math.random() - 0.5) * 0.35,
        phase: Math.random() * Math.PI * 2,
        alpha: isGoldStar ? 0.55 + Math.random() * 0.35 : 0.45 + Math.random() * 0.4,
        gold: isGoldStar,
      });
    }
  }

  function resizeSnowCanvas() {
    if (!snowCanvas || !snowCtx) return;
    var dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    var w = window.innerWidth;
    var h = window.innerHeight;
    snowCanvas.width = Math.floor(w * dpr);
    snowCanvas.height = Math.floor(h * dpr);
    snowCanvas.style.width = w + 'px';
    snowCanvas.style.height = h + 'px';
    snowCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (snowParticles.length === 0) {
      initSnowParticles(w, h);
    }
  }

  function stopSnow() {
    snowModeRunning = false;
    if (snowRafId) {
      cancelAnimationFrame(snowRafId);
      snowRafId = 0;
    }
    if (snowCanvas && snowCtx) {
      snowCtx.clearRect(0, 0, snowCanvas.width, snowCanvas.height);
    }
  }

  function startOrSyncSnow() {
    if (!shouldSnowRunNow()) {
      stopSnow();
      return;
    }
    if (!snowCanvas) {
      snowCanvas = document.createElement('canvas');
      snowCanvas.id = 'tnttChristmasCanvas';
      snowCanvas.setAttribute('data-tntt-xmas-node', '1');
      snowCanvas.className = 'tntt-xmas-canvas no-print';
      document.body.appendChild(snowCanvas);
      snowCtx = snowCanvas.getContext('2d');
      resizeSnowCanvas();
      window.addEventListener('resize', resizeSnowCanvas, { passive: true });
    }
    if (snowModeRunning) return;
    snowModeRunning = true;

    var tick = function () {
      if (!snowModeRunning || !snowCtx) return;
      var w = window.innerWidth;
      var h = window.innerHeight;
      snowCtx.clearRect(0, 0, w, h);

      for (var i = 0; i < snowParticles.length; i++) {
        var p = snowParticles[i];
        p.phase += p.gold ? 0.045 : 0.015;
        p.y += p.vy;
        p.x += p.vx + Math.sin(p.phase) * 0.25;

        if (p.y > h + 8) {
          p.y = -6;
          p.x = Math.random() * w;
        }
        if (p.x > w + 8) p.x = -6;
        else if (p.x < -8) p.x = w + 6;

        var drawAlpha = p.gold
          ? Math.max(0.2, p.alpha * (0.65 + 0.35 * Math.sin(p.phase * 2)))
          : p.alpha;
        snowCtx.beginPath();
        snowCtx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        snowCtx.fillStyle = p.gold
          ? 'rgba(251, 191, 36, ' + drawAlpha + ')'
          : 'rgba(255, 255, 255, ' + drawAlpha + ')';
        snowCtx.fill();
      }
      snowRafId = requestAnimationFrame(tick);
    };
    snowRafId = requestAnimationFrame(tick);
  }

  function toggleSnow() {
    snowUserDisabled = !snowUserDisabled;
    try {
      localStorage.setItem('TNTT_XMAS_SNOW_OFF', snowUserDisabled ? '1' : '0');
    } catch (e) {}
    updateSnowToggleIcon();
    startOrSyncSnow();
    var xmasCfg = getChristmasConfig();
    var statusMsg = snowUserDisabled
      ? String(xmasCfg.snowStatusOffLabel || 'Snowfall: Off')
      : String(xmasCfg.snowStatusOnLabel || 'Snowfall: On');
    if (typeof window.showToast === 'function') {
      window.showToast(statusMsg, 'info');
    }
  }

  // ==========================================================================
  // 5. HIỆU ỨNG CHẠM NHẸ BUNG SAO VÀNG / BÔNG TUYẾT (MICRO-INTERACTIONS)
  // ==========================================================================
  var sparklesWired = false;
  function wireClickSparkles() {
    if (sparklesWired) return;
    sparklesWired = true;
    document.addEventListener(
      'click',
      function (ev) {
        var xmasCfg = getChristmasConfig();
        if (
          xmasCfg.enabled === false ||
          xmasCfg.enableClickSparkles === false ||
          snowUserDisabled ||
          prefersReducedMotion()
        ) {
          return;
        }
        var target = ev.target;
        if (!target || typeof target.closest !== 'function') return;
        var btn = target.closest('button, .nav-item, [role="button"]');
        if (!btn) return;
        if (btn.classList && btn.classList.contains('nav-item')) {
          var mainPane = document.querySelector('#mainApp > main');
          if (mainPane && typeof mainPane.scrollTo === 'function') {
            mainPane.scrollTo({ top: 0, behavior: 'smooth' });
          }
        }
        if (btn.closest('#tnttChristmasFab')) return;

        var x = ev.clientX;
        var y = ev.clientY;
        if (!x && !y) {
          var rect = btn.getBoundingClientRect();
          x = rect.left + rect.width / 2;
          y = rect.top + rect.height / 2;
        }

        if (!sparkleLayer) {
          sparkleLayer = document.createElement('div');
          sparkleLayer.id = 'tnttSparkleLayer';
          sparkleLayer.setAttribute('data-tntt-xmas-node', '1');
          sparkleLayer.className = 'tntt-sparkle-layer no-print';
          document.body.appendChild(sparkleLayer);
        }

        if (activeSparkleCount >= 24) return;
        var glyphs = ['❄', '✦', '✧', '✶', '❄'];
        for (var i = 0; i < 5; i++) {
          var sp = document.createElement('span');
          sp.className = 'tntt-sparkle-particle ' + (i % 2 === 0 ? 'is-gold' : 'is-snow');
          sp.textContent = glyphs[i % glyphs.length];
          var angle = (Math.PI * 2 * i) / 5 + (Math.random() - 0.5) * 0.5;
          var dist = 16 + Math.random() * 18;
          sp.style.left = x + 'px';
          sp.style.top = y + 'px';
          sp.style.setProperty('--dx', Math.round(Math.cos(angle) * dist) + 'px');
          sp.style.setProperty('--dy', Math.round(Math.sin(angle) * dist - 6) + 'px');
          sparkleLayer.appendChild(sp);
          activeSparkleCount++;
          (function (node) {
            window.setTimeout(function () {
              if (node.parentNode) node.parentNode.removeChild(node);
              activeSparkleCount = Math.max(0, activeSparkleCount - 1);
            }, 600);
          })(sp);
        }
      },
      { passive: true }
    );
  }

  function ensurePineCornerFrame() {
    var frame = document.getElementById('tnttChristmasPineFrame');
    if (frame) return;
    frame = document.createElement('div');
    frame.id = 'tnttChristmasPineFrame';
    frame.setAttribute('data-tntt-xmas-node', '1');
    frame.className = 'tntt-xmas-pine-frame no-print';
    var sprigSvg =
      '<svg viewBox="0 0 150 110" width="150" height="110" aria-hidden="true">' +
      '<path d="M0 0 C32 8 62 24 88 46" fill="none" stroke="#14532d" stroke-width="5" stroke-linecap="round"/>' +
      '<path d="M8 18 C34 14 54 18 74 28" fill="none" stroke="#166534" stroke-width="3.5" stroke-linecap="round"/>' +
      '<path d="M18 4 C20 24 28 40 42 54" fill="none" stroke="#15803d" stroke-width="3.2" stroke-linecap="round"/>' +
      '<path d="M52 20 C68 14 82 14 96 20" fill="none" stroke="#065f46" stroke-width="2.8" stroke-linecap="round"/>' +
      '<circle cx="28" cy="18" r="4" fill="#dc2626"/><circle cx="35" cy="24" r="3.4" fill="#b91c1c"/>' +
      '<circle cx="23" cy="26" r="3.2" fill="#ef4444"/>' +
      '<circle cx="64" cy="28" r="3.4" fill="#dc2626"/><circle cx="70" cy="23" r="2.8" fill="#fbbf24"/>' +
      '<circle cx="46" cy="12" r="2.5" fill="#fbbf24"/>' +
      '</svg>';
    frame.innerHTML =
      '<div class="tntt-xmas-pine-corner is-tl">' +
      sprigSvg +
      '</div><div class="tntt-xmas-pine-corner is-tr">' +
      sprigSvg +
      '</div>';
    document.body.appendChild(frame);
  }

  function applyChristmasTheme() {
    var xmasCfg = getChristmasConfig();
    var enabled = xmasCfg.enabled !== false;
    var rootEl = document.documentElement;
    if (enabled) {
      rootEl.classList.add('tntt-christmas-enabled');
      ensurePineCornerFrame();
      injectLoginChristmasDecor(xmasCfg);
      injectHeaderChristmasBadge(xmasCfg);
      ensureFloatingControl();
      wireClickSparkles();
      startOrSyncSnow();
      checkAndTriggerPostLoginGreeting();
    } else {
      rootEl.classList.remove('tntt-christmas-enabled');
      stopSnow();
      closeGreetingCard();
      var xmasNodes = document.querySelectorAll('[data-tntt-xmas-node="1"]');
      for (var i = 0; i < xmasNodes.length; i++) {
        if (xmasNodes[i].parentNode) xmasNodes[i].parentNode.removeChild(xmasNodes[i]);
      }
      var logo = document.getElementById('loginLogo');
      if (logo) logo.classList.remove('tntt-xmas-login-halo');
      snowCanvas = null;
      snowCtx = null;
      sparkleLayer = null;
    }
  }

  // ==========================================================================
  // 6. VÒNG ĐỒNG BỘ & OBSERVER 60FPS
  // ==========================================================================
  function runFullPass() {
    if (isApplying) return;
    isApplying = true;
    try {
      compileDictionaries();
      applyTextsToTree(document.body);
      applyChristmasTheme();
    } finally {
      isApplying = false;
    }
  }

  function scheduleSync() {
    if (rafScheduled || isApplying) return;
    rafScheduled = true;
    requestAnimationFrame(function () {
      rafScheduled = false;
      if (isApplying) return;
      isApplying = true;
      try {
        applyTextsToTree(document.body);
        var xmasCfg = getChristmasConfig();
        if (xmasCfg.enabled !== false) {
          injectLoginChristmasDecor(xmasCfg);
          injectHeaderChristmasBadge(xmasCfg);
          checkAndTriggerPostLoginGreeting();
          startOrSyncSnow();
        }
      } finally {
        isApplying = false;
      }
    });
  }

  function startObserver() {
    if (observerStarted || !document.body) return;
    observerStarted = true;
    var observer = new MutationObserver(function (mutations) {
      if (isApplying) return;
      for (var i = 0; i < mutations.length; i++) {
        var m = mutations[i];
        var t = m.target;
        if (t && t.nodeType === 1 && t.getAttribute && t.getAttribute('data-tntt-xmas-node') === '1') {
          continue;
        }
        if (t && t.id && (t.id === 'tnttSparkleLayer' || t.id === 'tnttChristmasCanvas')) {
          continue;
        }
        scheduleSync();
        break;
      }
    });
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: ['class'],
    });

    document.addEventListener('visibilitychange', function () {
      startOrSyncSnow();
    });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        closeGreetingCard();
      }
    });
  }

  function bootstrap() {
    runFullPass();
    startObserver();
  }

  window.TNTT_UI_ENGINE = {
    reapply: runFullPass,
    showGreetingCard: function () {
      showGreetingCard(true);
    },
    toggleSnow: toggleSnow,
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootstrap, { once: true });
  } else {
    bootstrap();
  }
})();
