/**
 * ============================================================================
 * TNTT UI ENGINE & MINIMALIST CHRISTMAS + GSAP 60FPS MOTION (public/tntt-ui-engine.js)
 * ============================================================================
 * Hoạt động độc lập ở lớp phủ phía trên bmbs-body.html & bmbs-app.js.
 * - Không sửa/xóa DOM gốc gây null reference trong bmbs-app.js.
 * - Đọc 100% câu chữ từ window.TNTT_UI_CONFIG (public/tntt-ui-texts.js).
 * - Bảo toàn giá trị logic gốc cho <option> chưa có thuộc tính value.
 * - Tích hợp GSAP hardware-accelerated motion & tối ưu pin/viewport cho iOS Safari.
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

  // State cho Giáng Sinh & GSAP Motion
  var snowCanvas = null;
  var snowCtx = null;
  var snowParticles = [];
  var snowRafId = 0;
  var snowUserDisabled = false;
  var snowModeRunning = false;
  var lastSnowMobile = null;
  var sparkleLayer = null;
  var activeSparkleCount = 0;
  var greetingTimerId = 0;
  var greetingProgressTween = null;
  var greetingClosing = false;
  var greetingAutoTriggered = false;
  var lastMainAppHidden = true;
  var loginHeroAnimated = false;
  var interactionsWired = false;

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

  function getGsap() {
    return window.gsap && typeof window.gsap.to === 'function' ? window.gsap : null;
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
      exactPlaceholderMap.size > 0 &&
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
    if (parent.tagName === 'OPTION') return;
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
  // 3. MINIMALIST FLAT SVG HERO & GSAP ANIMATIONS
  // ==========================================================================
  function buildMinimalistTreeHeroHtml(isGreeting) {
    var sparks = [
      { left: '13%', top: '26%', size: 4, gold: false },
      { left: '24%', top: '58%', size: 3, gold: true },
      { left: '31%', top: '18%', size: 3.5, gold: false },
      { left: '70%', top: '22%', size: 3.5, gold: true },
      { left: '79%', top: '48%', size: 4, gold: false },
      { left: '86%', top: '28%', size: 3, gold: false },
      { left: '19%', top: '76%', size: 3, gold: false },
    ];
    var sparksHtml = '';
    for (var i = 0; i < sparks.length; i++) {
      var sp = sparks[i];
      sparksHtml +=
        '<span class="tntt-hero-spark' +
        (sp.gold ? ' is-gold' : '') +
        '" style="left:' +
        sp.left +
        ';top:' +
        sp.top +
        ';width:' +
        sp.size +
        'px;height:' +
        sp.size +
        'px;"></span>';
    }

    return (
      '<div class="tntt-xmas-hero-stage" data-tntt-xmas-node="1">' +
      '  <div class="tntt-xmas-hero-crimson' +
      (isGreeting ? ' is-greeting' : '') +
      '">' +
      '    <div class="tntt-xmas-hero-sparks" aria-hidden="true">' +
      sparksHtml +
      '</div>' +
      '    <svg class="tntt-xmas-hero-tree-svg" viewBox="0 0 200 156" aria-hidden="true">' +
      '      <ellipse cx="100" cy="147" rx="34" ry="5" fill="rgba(72, 6, 12, 0.28)"/>' +
      '      <rect class="tntt-tree-tier" x="93" y="128" width="14" height="19" rx="3" fill="#6D3F26"/>' +
      '      <g class="tntt-tree-tier">' +
      '        <path d="M100 72 L152 131 Q154 134 149 134 L51 134 Q46 134 48 131 Z" fill="#2F6A33"/>' +
      '        <path d="M100 72 L100 134 L51 134 Q46 134 48 131 Z" fill="rgba(255,255,255,0.06)"/>' +
      '      </g>' +
      '      <g class="tntt-tree-tier">' +
      '        <path d="M100 50 L141 99 Q143 102 138 102 L62 102 Q57 102 59 99 Z" fill="#3B7A3E"/>' +
      '        <path d="M100 50 L100 102 L62 102 Q57 102 59 99 Z" fill="rgba(255,255,255,0.07)"/>' +
      '      </g>' +
      '      <g class="tntt-tree-tier">' +
      '        <path d="M100 31 L130 69 Q132 72 127 72 L73 72 Q68 72 70 69 Z" fill="#468B49"/>' +
      '        <path d="M100 31 L100 72 L73 72 Q68 72 70 69 Z" fill="rgba(255,255,255,0.08)"/>' +
      '      </g>' +
      '      <g class="tntt-tree-tier">' +
      '        <path d="M100 16 L119 43 Q121 46 116 46 L84 46 Q79 46 81 43 Z" fill="#4E944F"/>' +
      '        <path d="M100 16 L100 46 L84 46 Q79 46 81 43 Z" fill="rgba(255,255,255,0.09)"/>' +
      '      </g>' +
      '      <circle class="tntt-hero-ornament" cx="85" cy="58" r="2.8" fill="#FEF3C7"/>' +
      '      <circle class="tntt-hero-ornament" cx="114" cy="63" r="2.5" fill="#FECACA"/>' +
      '      <circle class="tntt-hero-ornament" cx="76" cy="91" r="3.0" fill="#FDE68A"/>' +
      '      <circle class="tntt-hero-ornament" cx="109" cy="87" r="2.7" fill="#FFFBEB"/>' +
      '      <circle class="tntt-hero-ornament" cx="127" cy="118" r="3.1" fill="#FECACA"/>' +
      '      <circle class="tntt-hero-ornament" cx="70" cy="121" r="2.8" fill="#FDE68A"/>' +
      '      <circle class="tntt-hero-star-glow" cx="100" cy="11" r="14" fill="rgba(251, 191, 36, 0.24)"/>' +
      '      <path class="tntt-hero-star" fill="#FBBF24" stroke="#FFFBEB" stroke-width="0.9" stroke-linejoin="round" d="M100 0.5 L103 7.3 L110.4 7.9 L104.8 12.7 L106.5 19.9 L100 16.1 L93.5 19.9 L95.2 12.7 L89.6 7.9 L97 7.3 Z"/>' +
      '    </svg>' +
      '  </div>' +
      '</div>'
    );
  }

  function killAmbientTweens(stageEl) {
    if (!stageEl || !stageEl._tnttAmbientTweens) return;
    var list = stageEl._tnttAmbientTweens;
    for (var i = 0; i < list.length; i++) {
      if (list[i] && typeof list[i].kill === 'function') list[i].kill();
    }
    stageEl._tnttAmbientTweens = [];
  }

  function animateHeroStage(stageEl, cardEl) {
    var g = getGsap();
    if (!g || !stageEl || prefersReducedMotion()) return;

    killAmbientTweens(stageEl);
    var tiers = stageEl.querySelectorAll('.tntt-tree-tier');
    var ornaments = stageEl.querySelectorAll('.tntt-hero-ornament');
    var star = stageEl.querySelector('.tntt-hero-star');
    var starGlow = stageEl.querySelector('.tntt-hero-star-glow');
    var sparks = stageEl.querySelectorAll('.tntt-hero-spark');

    if (cardEl) g.killTweensOf(cardEl);
    g.killTweensOf(tiers);
    g.killTweensOf(ornaments);
    if (star) g.killTweensOf(star);

    var tl = g.timeline();
    if (cardEl) {
      tl.fromTo(
        cardEl,
        { scale: 0.94, y: 18, opacity: 0 },
        {
          scale: 1,
          y: 0,
          opacity: 1,
          duration: 0.48,
          ease: 'expo.out',
          clearProps: 'transform,opacity',
        }
      );
    }
    if (tiers.length > 0) {
      tl.fromTo(
        tiers,
        { y: 10, opacity: 0 },
        {
          y: 0,
          opacity: 1,
          duration: 0.36,
          stagger: 0.045,
          ease: 'power2.out',
          clearProps: 'transform,opacity',
        },
        cardEl ? '-=0.32' : 0
      );
    }
    if (ornaments.length > 0) {
      tl.fromTo(
        ornaments,
        { scale: 0.2, opacity: 0, transformOrigin: '50% 50%' },
        {
          scale: 1,
          opacity: 1,
          duration: 0.28,
          stagger: 0.03,
          ease: 'back.out(2)',
          clearProps: 'transform,opacity',
        },
        '-=0.18'
      );
    }
    if (star) {
      tl.fromTo(
        star,
        { scale: 0.35, rotation: -18, opacity: 0, transformOrigin: '50% 50%' },
        {
          scale: 1,
          rotation: 0,
          opacity: 1,
          duration: 0.42,
          ease: 'back.out(2)',
          clearProps: 'transform,opacity',
        },
        '-=0.22'
      );
    }

    var ambient = [];
    if (starGlow) {
      ambient.push(
        g.fromTo(
          starGlow,
          { scale: 0.92, opacity: 0.2, transformOrigin: '50% 50%' },
          {
            scale: 1.22,
            opacity: 0.46,
            duration: 2.1,
            repeat: -1,
            yoyo: true,
            ease: 'sine.inOut',
          }
        )
      );
    }
    for (var i = 0; i < sparks.length; i++) {
      ambient.push(
        g.fromTo(
          sparks[i],
          { y: -3, opacity: 0.32 },
          {
            y: 4,
            opacity: 0.92,
            duration: 2.0 + (i % 4) * 0.45,
            delay: (i % 3) * 0.3,
            repeat: -1,
            yoyo: true,
            ease: 'sine.inOut',
          }
        )
      );
    }
    stageEl._tnttAmbientTweens = ambient;
  }

  function animateStaggeredCards(container, selector) {
    var g = getGsap();
    if (!g || !container || prefersReducedMotion()) return;

    var rawNodes = container.querySelectorAll(selector);
    var targets = [];
    for (var i = 0; i < rawNodes.length && targets.length < 10; i++) {
      var node = rawNodes[i];
      if (!node || node.classList.contains('hidden')) continue;
      if (node.offsetParent === null) continue;
      targets.push(node);
    }
    if (targets.length === 0) return;

    g.killTweensOf(targets);
    g.fromTo(
      targets,
      { y: 10, opacity: 0 },
      {
        y: 0,
        opacity: 1,
        duration: 0.26,
        stagger: 0.025,
        ease: 'power2.out',
        overwrite: 'auto',
        clearProps: 'transform,opacity',
      }
    );
  }

  // ==========================================================================
  // 4. CHỦ ĐỀ GIÁNG SINH TRÊN ĐĂNG NHẬP, HEADER & THIỆP CHÀO MỪNG
  // ==========================================================================
  function injectLoginChristmasDecor(xmasCfg) {
    var loginScreen = document.getElementById('loginScreen');
    if (!loginScreen) return;
    var card = loginScreen.querySelector(':scope > div') || loginScreen.firstElementChild;
    if (!card) return;

    // Gỡ bỏ vòng hào quang / vương miện cũ nếu từng tồn tại
    var oldLogo = document.getElementById('loginLogo');
    if (oldLogo) oldLogo.classList.remove('tntt-xmas-login-halo');

    var heroHost = card.querySelector('[data-tntt-xmas-hero="1"]');
    if (!heroHost) {
      heroHost = document.createElement('div');
      heroHost.setAttribute('data-tntt-xmas-node', '1');
      heroHost.setAttribute('data-tntt-xmas-hero', '1');
      heroHost.innerHTML = buildMinimalistTreeHeroHtml(false);
      card.insertBefore(heroHost, card.firstChild);
    }

    var ribbonEl = card.querySelector('[data-tntt-xmas-ribbon="1"]');
    if (!ribbonEl) {
      ribbonEl = document.createElement('div');
      ribbonEl.setAttribute('data-tntt-xmas-node', '1');
      ribbonEl.setAttribute('data-tntt-xmas-ribbon', '1');
      ribbonEl.className = 'tntt-xmas-login-ribbon';
      heroHost.insertAdjacentElement('afterend', ribbonEl);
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

    // Ẩn thanh chân trống nếu người dùng xóa lời châm ngôn trong tntt-ui-texts.js
    var footerBox = card.querySelector('.mt-5.pt-4.border-t');
    if (footerBox) {
      var hasFooterText = Boolean((footerBox.textContent || '').trim());
      footerBox.classList.toggle('tntt-empty-footer', !hasFooterText);
    }

    if (!loginHeroAnimated && !loginScreen.classList.contains('hidden')) {
      loginHeroAnimated = true;
      var stageEl = heroHost.querySelector('.tntt-xmas-hero-stage');
      animateHeroStage(stageEl, card);
    } else if (loginScreen.classList.contains('hidden')) {
      loginHeroAnimated = false;
    }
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

  function removeGreetingDom(overlay) {
    if (!overlay) return;
    var stageEl = overlay.querySelector('.tntt-xmas-hero-stage');
    killAmbientTweens(stageEl);
    if (greetingProgressTween) {
      greetingProgressTween.kill();
      greetingProgressTween = null;
    }
    if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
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

    if (greetingTimerId) {
      clearTimeout(greetingTimerId);
      greetingTimerId = 0;
    }
    greetingClosing = false;
    var oldOverlay = document.getElementById('tnttChristmasGreetingModal');
    if (oldOverlay) removeGreetingDom(oldOverlay);

    var overlay = document.createElement('div');
    overlay.id = 'tnttChristmasGreetingModal';
    overlay.setAttribute('data-tntt-xmas-node', '1');
    overlay.className = 'tntt-xmas-greeting-backdrop';

    var rawTitle = String(xmasCfg.greetingTitleTemplate || 'Merry Christmas, {name}!');
    var titleFallback = String(xmasCfg.greetingTitleFallback || 'Merry Christmas!');
    var titleText = displayName ? rawTitle.replace(/\{name\}/gi, displayName) : titleFallback;
    var eyebrowText = String(xmasCfg.greetingSubtitle || '').trim();
    var bodyText = String(xmasCfg.greetingBody || '').trim();
    var btnText = String(xmasCfg.greetingButtonText || 'Continue');
    var autoMs = Number(xmasCfg.greetingAutoCloseMs);
    if (!Number.isFinite(autoMs) || autoMs < 0) autoMs = 4500;

    overlay.innerHTML =
      '<div class="tntt-xmas-greeting-card" role="dialog" aria-modal="true">' +
      buildMinimalistTreeHeroHtml(true) +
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
        ? '<div class="tntt-xmas-greeting-progress"><div class="tntt-xmas-greeting-progress-bar"></div></div>'
        : '') +
      '</div>';

    var cardEl = overlay.querySelector('.tntt-xmas-greeting-card');
    var closeBtn = overlay.querySelector('.tntt-xmas-greeting-btn');
    if (closeBtn) {
      closeBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        closeGreetingCard();
      });
    }
    if (cardEl) {
      cardEl.addEventListener('click', function (e) {
        e.stopPropagation();
      });
    }
    overlay.addEventListener('click', function () {
      closeGreetingCard();
    });

    document.body.appendChild(overlay);

    var g = getGsap();
    var stageEl = overlay.querySelector('.tntt-xmas-hero-stage');
    if (g && !prefersReducedMotion()) {
      g.fromTo(overlay, { opacity: 0 }, { opacity: 1, duration: 0.24, ease: 'power2.out' });
      animateHeroStage(stageEl, cardEl);
      var bar = overlay.querySelector('.tntt-xmas-greeting-progress-bar');
      if (bar && autoMs > 0) {
        greetingProgressTween = g.fromTo(
          bar,
          { scaleX: 1 },
          { scaleX: 0, duration: autoMs / 1000, ease: 'none' }
        );
      }
    }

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
    if (!existing || greetingClosing) return;
    greetingClosing = true;

    var g = getGsap();
    var cardEl = existing.querySelector('.tntt-xmas-greeting-card');
    if (g && !prefersReducedMotion()) {
      if (greetingProgressTween) {
        greetingProgressTween.kill();
        greetingProgressTween = null;
      }
      if (cardEl) {
        g.to(cardEl, { scale: 0.95, y: 10, opacity: 0, duration: 0.18, ease: 'power2.in' });
      }
      g.to(existing, {
        opacity: 0,
        duration: 0.2,
        ease: 'power2.in',
        onComplete: function () {
          greetingClosing = false;
          removeGreetingDom(existing);
        },
      });
    } else {
      greetingClosing = false;
      removeGreetingDom(existing);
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
    btn.style.opacity = snowUserDisabled ? '0.6' : '1';
  }

  function syncFloatingControlVisibility() {
    var fab = document.getElementById('tnttChristmasFab');
    if (!fab) return;
    fab.style.display = isMainAppVisible() ? 'flex' : 'none';
  }

  // ==========================================================================
  // 5. TUYẾT RƠI SIÊU THANH TRÊN NỀN SÁNG (CANVAS 60FPS TIẾT KIỆM PIN iOS)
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
    var isMobile = window.innerWidth < 768;
    if (density === 'light') return isMobile ? 10 : 16;
    if (density === 'heavy') return isMobile ? 24 : 40;
    return isMobile ? 16 : 26;
  }

  function initSnowParticles(width, height) {
    var count = getTargetParticleCount();
    lastSnowMobile = window.innerWidth < 768;
    snowParticles = [];
    for (var i = 0; i < count; i++) {
      var mod = i % 10;
      var kind = mod === 0 ? 'crimson' : mod === 4 || mod === 8 ? 'gold' : 'silver';
      snowParticles.push({
        x: Math.random() * width,
        y: Math.random() * height,
        r:
          kind === 'crimson'
            ? 1.0 + Math.random() * 0.6
            : kind === 'gold'
              ? 1.1 + Math.random() * 0.7
              : 1.2 + Math.random() * 1.2,
        vy: 0.35 + Math.random() * 0.65,
        vx: (Math.random() - 0.5) * 0.28,
        phase: Math.random() * Math.PI * 2,
        alpha:
          kind === 'crimson'
            ? 0.22 + Math.random() * 0.18
            : kind === 'gold'
              ? 0.28 + Math.random() * 0.2
              : 0.32 + Math.random() * 0.24,
        kind: kind,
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
    var isMobileNow = w < 768;
    if (snowParticles.length === 0 || lastSnowMobile !== isMobileNow) {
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
        p.phase += p.kind === 'silver' ? 0.014 : 0.032;
        p.y += p.vy;
        p.x += p.vx + Math.sin(p.phase) * 0.22;

        if (p.y > h + 8) {
          p.y = -6;
          p.x = Math.random() * w;
        }
        if (p.x > w + 8) p.x = -6;
        else if (p.x < -8) p.x = w + 6;

        var drawAlpha =
          p.kind === 'silver'
            ? p.alpha
            : Math.max(0.16, p.alpha * (0.7 + 0.3 * Math.sin(p.phase * 2)));
        snowCtx.beginPath();
        snowCtx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        if (p.kind === 'crimson') {
          snowCtx.fillStyle = 'rgba(180, 18, 27, ' + drawAlpha + ')';
        } else if (p.kind === 'gold') {
          snowCtx.fillStyle = 'rgba(217, 119, 6, ' + drawAlpha + ')';
        } else {
          snowCtx.fillStyle = 'rgba(148, 163, 184, ' + drawAlpha + ')';
        }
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
  // 6. GSAP TACTILE SPRING, STAGGERED REVEAL & SAFARI KEYBOARD FOCUS GUARD
  // ==========================================================================
  function triggerTabCardsReveal() {
    requestAnimationFrame(function () {
      var sections = document.querySelectorAll('#mainApp > main > section:not(.hidden)');
      for (var i = 0; i < sections.length; i++) {
        animateStaggeredCards(
          sections[i],
          ':scope > div:not(.hidden), #lichContainer > div, #khshContainer > div, #kyLuatContainer > div, #leaveRequestsContainer > div, #treasuryHistoryContainer > div, #thongKeContainer > div'
        );
      }
    });
  }

  function triggerListRevealFromButton(btn) {
    if (!btn || typeof btn.closest !== 'function') return;
    if (btn.closest('#weekTabsContainer') || btn.id === 'btnMySchedule') {
      requestAnimationFrame(function () {
        animateStaggeredCards(document.getElementById('lichContainer'), ':scope > div');
      });
      return;
    }
    if (btn.classList && btn.classList.contains('khsh-chip')) {
      requestAnimationFrame(function () {
        animateStaggeredCards(document.getElementById('khshContainer'), ':scope > div');
      });
      return;
    }
    if (
      btn.id === 'btnSubTabKhsh' ||
      btn.id === 'btnSubTabTraining' ||
      btn.id === 'btnSubTabDiscipline' ||
      btn.id === 'btnSubTabLeave' ||
      btn.id === 'btnMgmtTabRoster' ||
      btn.id === 'btnMgmtTabSchedule' ||
      btn.id === 'btnMgmtTabReports' ||
      btn.id === 'btnMgmtTabSuperAdmin'
    ) {
      triggerTabCardsReveal();
    }
  }

  function spawnMicroSparkles(x, y) {
    if (!sparkleLayer) {
      sparkleLayer = document.createElement('div');
      sparkleLayer.id = 'tnttSparkleLayer';
      sparkleLayer.setAttribute('data-tntt-xmas-node', '1');
      sparkleLayer.className = 'tntt-sparkle-layer no-print';
      document.body.appendChild(sparkleLayer);
    }

    if (activeSparkleCount >= 20) return;
    var g = getGsap();
    var specs = [
      { glyph: '✦', cls: 'is-crimson' },
      { glyph: '•', cls: 'is-gold' },
      { glyph: '❄', cls: 'is-frost' },
      { glyph: '•', cls: 'is-crimson' },
      { glyph: '✦', cls: 'is-gold' },
    ];

    for (var i = 0; i < 4; i++) {
      var spec = specs[i % specs.length];
      var sp = document.createElement('span');
      sp.className = 'tntt-sparkle-particle ' + spec.cls;
      sp.textContent = spec.glyph;
      sp.style.left = x + 'px';
      sp.style.top = y + 'px';
      sparkleLayer.appendChild(sp);
      activeSparkleCount++;

      var angle = (Math.PI * 2 * i) / 4 + (Math.random() - 0.5) * 0.5;
      var dist = 14 + Math.random() * 14;
      var dx = Math.round(Math.cos(angle) * dist);
      var dy = Math.round(Math.sin(angle) * dist - 5);

      if (g) {
        (function (node, tx, ty) {
          g.fromTo(
            node,
            { xPercent: -50, yPercent: -50, x: 0, y: 0, scale: 0.5, opacity: 0.95 },
            {
              x: tx,
              y: ty,
              scale: 1.1,
              opacity: 0,
              duration: 0.48,
              ease: 'power2.out',
              onComplete: function () {
                if (node.parentNode) node.parentNode.removeChild(node);
                activeSparkleCount = Math.max(0, activeSparkleCount - 1);
              },
            }
          );
        })(sp, dx, dy);
      } else {
        (function (node) {
          window.setTimeout(function () {
            if (node.parentNode) node.parentNode.removeChild(node);
            activeSparkleCount = Math.max(0, activeSparkleCount - 1);
          }, 420);
        })(sp);
      }
    }
  }

  function wireInteractions() {
    if (interactionsWired) return;
    interactionsWired = true;

    document.addEventListener(
      'click',
      function (ev) {
        var xmasCfg = getChristmasConfig();
        if (xmasCfg.enabled === false) return;

        var target = ev.target;
        if (!target || typeof target.closest !== 'function') return;
        var btn = target.closest('button, .nav-item, [role="button"]');
        if (!btn) return;

        // Cuộn lên đầu mượt mà & stagger reveal khi chuyển Tab
        if (btn.classList && btn.classList.contains('nav-item')) {
          var mainPane = document.querySelector('#mainApp > main');
          if (mainPane && typeof mainPane.scrollTo === 'function') {
            mainPane.scrollTo({ top: 0, behavior: 'smooth' });
          }
          triggerTabCardsReveal();
        } else {
          triggerListRevealFromButton(btn);
        }

        var reduced = prefersReducedMotion();
        var g = getGsap();

        // Phản hồi chạm xúc giác GSAP (bỏ qua nút position:absolute để không ghi đè translateY)
        if (
          g &&
          !reduced &&
          !btn.disabled &&
          !btn.classList.contains('absolute') &&
          !btn.closest('#tnttChristmasFab')
        ) {
          g.killTweensOf(btn, 'scale');
          g.fromTo(
            btn,
            { scale: 0.96 },
            {
              scale: 1,
              duration: 0.34,
              ease: 'back.out(2)',
              overwrite: 'auto',
              clearProps: 'transform',
            }
          );
        }

        if (
          xmasCfg.enableClickSparkles === false ||
          snowUserDisabled ||
          reduced ||
          btn.closest('#tnttChristmasFab')
        ) {
          return;
        }

        var x = ev.clientX;
        var y = ev.clientY;
        if (!x && !y) {
          var rect = btn.getBoundingClientRect();
          x = rect.left + rect.width / 2;
          y = rect.top + rect.height / 2;
        }
        spawnMicroSparkles(x, y);
      },
      { passive: true }
    );

    // Ẩn viên thuốc góc dưới khi bàn phím iPhone bật lên ở ô nhập liệu
    document.addEventListener('focusin', function (ev) {
      if (window.innerWidth >= 768) return;
      var t = ev.target;
      if (!t || !t.tagName) return;
      var tag = t.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
        var fab = document.getElementById('tnttChristmasFab');
        if (fab) fab.classList.add('is-input-focused');
      }
    });

    document.addEventListener('focusout', function () {
      window.setTimeout(function () {
        var active = document.activeElement;
        var tag = active && active.tagName ? active.tagName : '';
        if (tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT') {
          var fab = document.getElementById('tnttChristmasFab');
          if (fab) fab.classList.remove('is-input-focused');
        }
      }, 120);
    });
  }

  function applyChristmasTheme() {
    var xmasCfg = getChristmasConfig();
    var enabled = xmasCfg.enabled !== false;
    var rootEl = document.documentElement;
    if (enabled) {
      rootEl.classList.add('tntt-christmas-enabled');
      // Dọn dẹp tàn dư viền lá thông tối nếu còn trên DOM
      var oldFrame = document.getElementById('tnttChristmasPineFrame');
      if (oldFrame && oldFrame.parentNode) oldFrame.parentNode.removeChild(oldFrame);

      injectLoginChristmasDecor(xmasCfg);
      injectHeaderChristmasBadge(xmasCfg);
      ensureFloatingControl();
      wireInteractions();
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
      loginHeroAnimated = false;
    }
  }

  // ==========================================================================
  // 7. VÒNG ĐỒNG BỘ & OBSERVER 60FPS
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
