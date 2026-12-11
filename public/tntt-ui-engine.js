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
  var snowSprites = null;
  var snowParticles = [];
  var snowRafId = 0;
  var snowUserDisabled = false;
  var snowModeRunning = false;
  var lastSnowMobile = null;
  var windTargetX = 0;
  var windTargetY = 0;
  var windCurrentX = 0;
  var windCurrentY = 0;
  var scrollWindWired = false;
  var lastScrollTopMap = new WeakMap();
  var sparkleLayer = null;
  var activeSparkleCount = 0;
  var greetingTimerId = 0;
  var greetingProgressTween = null;
  var greetingClosing = false;
  var greetingAutoTriggered = false;
  var lastMainAppHidden = true;
  var loginHeroAnimated = false;
  var interactionsWired = false;
  var activePressBtn = null;
  var bellSwingTimerId = 0;
  var containerAnimStamp = new WeakMap();
  var visibilityStateMap = new WeakMap();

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

  // ==========================================================================
  // 0B. TRÌNH PHÁT NHẠC NỀN GIÁNG SINH CHUẨN iOS SAFARI (NON-BLOCKING SINGLETON)
  // ==========================================================================
  var BGM_STORAGE_KEY = 'BMBS_BGM_MUTED_V1';

  function getBgmState() {
    if (!window.__tnttBgmState) {
      var initialMuted = false;
      try {
        initialMuted = localStorage.getItem(BGM_STORAGE_KEY) === '1';
      } catch (e) {
        initialMuted = false;
      }
      window.__tnttBgmState = {
        audio: null,
        userMuted: initialMuted,
        desiredPlaying: false,
        isPlaying: false,
        playPending: false,
        fadeTween: null,
        fadeRafId: 0,
        unlockAttached: false,
        lifecycleAttached: false,
        autoAttempted: false,
        wasPlayingBeforeHide: false,
        pausedForPrint: false,
        wasPlayingBeforePrint: false,
      };
    }
    return window.__tnttBgmState;
  }

  function clampBgmVolume(val) {
    var num = Number(val);
    if (!Number.isFinite(num)) return 0.35;
    if (num < 0) return 0;
    if (num > 1) return 1;
    return num;
  }

  function isBgmEnabled(xmasCfg) {
    var cfg = xmasCfg || getChristmasConfig();
    if (!cfg || cfg.enabled === false || cfg.bgmEnabled === false) return false;
    var src = String(cfg.bgmSrc || '').trim();
    return Boolean(src);
  }

  function getBgmTargetVolume(xmasCfg) {
    var cfg = xmasCfg || getChristmasConfig();
    return clampBgmVolume(cfg && cfg.bgmVolume !== undefined ? cfg.bgmVolume : 0.35);
  }

  function resolveBgmSrc(rawSrc) {
    var src = String(rawSrc || '').trim();
    if (!src) return '';
    if (src.charAt(0) === '/' && src.indexOf('?') === -1) {
      var engineScript = document.getElementById('tntt-ui-engine-script');
      if (engineScript && engineScript.src) {
        var qIdx = engineScript.src.indexOf('?');
        if (qIdx !== -1) {
          return src + engineScript.src.slice(qIdx);
        }
      }
    }
    return src;
  }

  function buildBgmSvgMarkup(playing) {
    if (playing) {
      return (
        '<svg class="tntt-bgm-svg is-playing" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
        '  <path d="M9 17.5V6.2l5.5-1.4v3.2" />' +
        '  <circle cx="6.75" cy="17.5" r="2.25" />' +
        '  <line class="tntt-bgm-bar is-b1" x1="17" y1="10" x2="17" y2="16" />' +
        '  <line class="tntt-bgm-bar is-b2" x1="19.5" y1="7.5" x2="19.5" y2="17" />' +
        '  <line class="tntt-bgm-bar is-b3" x1="22" y1="11" x2="22" y2="15.5" />' +
        '</svg>'
      );
    }
    return (
      '<svg class="tntt-bgm-svg is-off" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '  <path d="M9 17.5V6.2l8-2.2v11.5" />' +
      '  <circle cx="6.75" cy="17.5" r="2.25" />' +
      '  <circle cx="14.75" cy="15.5" r="2.25" />' +
      '  <line x1="3.5" y1="3.5" x2="20.5" y2="20.5" />' +
      '</svg>'
    );
  }

  function stopBgmFade() {
    var state = getBgmState();
    if (state.fadeTween) {
      try {
        state.fadeTween.kill();
      } catch (e) {}
      state.fadeTween = null;
    }
    if (state.fadeRafId) {
      cancelAnimationFrame(state.fadeRafId);
      state.fadeRafId = 0;
    }
  }

  function setAudioVolumeSafe(audio, vol) {
    if (!audio) return;
    try {
      audio.volume = clampBgmVolume(vol);
    } catch (e) {}
  }

  function fadeBgmVolume(audio, fromVol, toVol, durationMs, onComplete) {
    stopBgmFade();
    if (!audio) {
      if (typeof onComplete === 'function') onComplete();
      return;
    }
    var state = getBgmState();
    var startV = clampBgmVolume(fromVol);
    var endV = clampBgmVolume(toVol);
    setAudioVolumeSafe(audio, startV);

    if (!durationMs || durationMs <= 0 || Math.abs(endV - startV) < 0.002) {
      setAudioVolumeSafe(audio, endV);
      if (typeof onComplete === 'function') onComplete();
      return;
    }

    var g = getGsap();
    if (g) {
      var proxy = { v: startV };
      state.fadeTween = g.to(proxy, {
        v: endV,
        duration: durationMs / 1000,
        ease: 'power1.out',
        onUpdate: function () {
          setAudioVolumeSafe(audio, proxy.v);
        },
        onComplete: function () {
          state.fadeTween = null;
          setAudioVolumeSafe(audio, endV);
          if (typeof onComplete === 'function') onComplete();
        },
      });
      return;
    }

    var startTs = typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now();
    var step = function (nowTs) {
      var now = nowTs || (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now());
      var t = Math.min(1, Math.max(0, (now - startTs) / durationMs));
      var eased = 1 - Math.pow(1 - t, 2);
      setAudioVolumeSafe(audio, startV + (endV - startV) * eased);
      if (t < 1) {
        state.fadeRafId = requestAnimationFrame(step);
      } else {
        state.fadeRafId = 0;
        setAudioVolumeSafe(audio, endV);
        if (typeof onComplete === 'function') onComplete();
      }
    };
    state.fadeRafId = requestAnimationFrame(step);
  }

  function syncBgmButtonsUi() {
    var state = getBgmState();
    var xmasCfg = getChristmasConfig();
    var enabled = isBgmEnabled(xmasCfg);
    var playing = Boolean(enabled && state.isPlaying);
    var label = playing
      ? String(xmasCfg.bgmTooltipOn || 'Music: On')
      : String(xmasCfg.bgmTooltipOff || 'Music: Off');
    var visualKey = playing ? 'on' : 'off';

    var ids = ['tnttChristmasBgmToggleBtn', 'tnttChristmasLoginBgmBtn'];
    for (var i = 0; i < ids.length; i++) {
      var btn = document.getElementById(ids[i]);
      if (!btn) continue;
      if (ids[i] === 'tnttChristmasBgmToggleBtn') {
        btn.style.display = enabled ? 'inline-flex' : 'none';
      }
      if (btn.dataset.tnttBgmVisual !== visualKey) {
        btn.dataset.tnttBgmVisual = visualKey;
        btn.innerHTML = buildBgmSvgMarkup(playing);
      }
      btn.classList.toggle('is-playing', playing);
      btn.classList.toggle('is-off', !playing);
      btn.title = label;
      btn.setAttribute('aria-label', label);
      btn.setAttribute('aria-pressed', playing ? 'true' : 'false');
    }
  }

  function ensureBgmAudio(xmasCfg) {
    var state = getBgmState();
    var cfg = xmasCfg || getChristmasConfig();
    var rawSrc = String(cfg.bgmSrc || '').trim();
    var resolvedSrc = resolveBgmSrc(rawSrc);

    var audio = state.audio;
    if (!audio) {
      audio = new Audio();
      audio.preload = 'none';
      audio.playsInline = true;
      audio.setAttribute('playsinline', '');
      audio.setAttribute('webkit-playsinline', '');
      state.audio = audio;
    }

    audio.loop = cfg.bgmLoop !== false;
    if (resolvedSrc && audio.dataset.tnttBgmRawSrc !== rawSrc) {
      audio.dataset.tnttBgmRawSrc = rawSrc;
      audio.src = resolvedSrc;
    }

    if (!audio._tnttEventsWired) {
      audio._tnttEventsWired = true;
      audio.addEventListener('play', function () {
        var st = getBgmState();
        st.isPlaying = true;
        syncBgmButtonsUi();
      });
      audio.addEventListener('pause', function () {
        var st = getBgmState();
        st.isPlaying = false;
        syncBgmButtonsUi();
      });
      audio.addEventListener('ended', function () {
        var st = getBgmState();
        if (!audio.loop) {
          st.isPlaying = false;
          st.desiredPlaying = false;
          syncBgmButtonsUi();
        }
      });
      audio.addEventListener('error', function () {
        var st = getBgmState();
        st.playPending = false;
        st.isPlaying = false;
        syncBgmButtonsUi();
      });
    }

    return audio;
  }

  function onFirstBgmInteraction(ev) {
    var state = getBgmState();
    if (ev && ev.target && typeof ev.target.closest === 'function') {
      if (ev.target.closest('[data-tntt-bgm-toggle="1"]')) return;
    }
    if (
      ev &&
      ev.type === 'keydown' &&
      (ev.key === 'Escape' ||
        ev.key === 'Shift' ||
        ev.key === 'Control' ||
        ev.key === 'Alt' ||
        ev.key === 'Meta')
    ) {
      return;
    }
    var xmasCfg = getChristmasConfig();
    if (
      state.userMuted ||
      !isBgmEnabled(xmasCfg) ||
      xmasCfg.bgmAutoPlayOnInteraction === false ||
      document.hidden ||
      state.pausedForPrint
    ) {
      return;
    }
    if (state.audio && !state.audio.paused) {
      state.isPlaying = true;
      detachBgmUnlockListeners();
      syncBgmButtonsUi();
      return;
    }
    if (state.playPending) return;
    attemptBgmPlay({ fadeIn: true, fadeDurationMs: 1200, fromInteraction: true });
  }

  function attachBgmUnlockListeners() {
    var state = getBgmState();
    if (state.unlockAttached) return;
    state.unlockAttached = true;
    document.addEventListener('pointerdown', onFirstBgmInteraction, { capture: true, passive: true });
    document.addEventListener('touchend', onFirstBgmInteraction, { capture: true, passive: true });
    document.addEventListener('click', onFirstBgmInteraction, { capture: true, passive: true });
    document.addEventListener('keydown', onFirstBgmInteraction, { capture: true, passive: true });
  }

  function detachBgmUnlockListeners() {
    var state = getBgmState();
    if (!state.unlockAttached) return;
    state.unlockAttached = false;
    document.removeEventListener('pointerdown', onFirstBgmInteraction, { capture: true });
    document.removeEventListener('touchend', onFirstBgmInteraction, { capture: true });
    document.removeEventListener('click', onFirstBgmInteraction, { capture: true });
    document.removeEventListener('keydown', onFirstBgmInteraction, { capture: true });
  }

  function handleBgmVisibilityChange() {
    var state = getBgmState();
    if (document.hidden) {
      state.wasPlayingBeforeHide = Boolean(
        state.wasPlayingBeforeHide || state.isPlaying || (state.audio && !state.audio.paused)
      );
      stopBgmFade();
      if (state.audio && !state.audio.paused) {
        try {
          state.audio.pause();
        } catch (e) {}
      }
      state.isPlaying = false;
      syncBgmButtonsUi();
      return;
    }
    var xmasCfg = getChristmasConfig();
    if (
      state.wasPlayingBeforeHide &&
      !state.userMuted &&
      !state.pausedForPrint &&
      isBgmEnabled(xmasCfg)
    ) {
      state.wasPlayingBeforeHide = false;
      attemptBgmPlay({ fadeIn: true, fadeDurationMs: 600 });
    }
  }

  function handleBgmPageHide() {
    var state = getBgmState();
    state.wasPlayingBeforeHide = Boolean(
      state.wasPlayingBeforeHide || state.isPlaying || (state.audio && !state.audio.paused)
    );
    stopBgmFade();
    if (state.audio && !state.audio.paused) {
      try {
        state.audio.pause();
      } catch (e) {}
    }
    state.isPlaying = false;
    syncBgmButtonsUi();
  }

  function handleBgmPageShow() {
    var state = getBgmState();
    var xmasCfg = getChristmasConfig();
    if (
      !document.hidden &&
      state.wasPlayingBeforeHide &&
      !state.userMuted &&
      !state.pausedForPrint &&
      isBgmEnabled(xmasCfg)
    ) {
      state.wasPlayingBeforeHide = false;
      attemptBgmPlay({ fadeIn: true, fadeDurationMs: 600 });
    }
  }

  function handleBgmBeforePrint() {
    var state = getBgmState();
    state.wasPlayingBeforePrint = Boolean(
      state.wasPlayingBeforePrint || state.isPlaying || (state.audio && !state.audio.paused)
    );
    state.pausedForPrint = true;
    stopBgmFade();
    if (state.audio && !state.audio.paused) {
      try {
        state.audio.pause();
      } catch (e) {}
    }
    state.isPlaying = false;
    syncBgmButtonsUi();
  }

  function handleBgmAfterPrint() {
    var state = getBgmState();
    state.pausedForPrint = false;
    var xmasCfg = getChristmasConfig();
    if (
      state.wasPlayingBeforePrint &&
      !state.userMuted &&
      !document.hidden &&
      isBgmEnabled(xmasCfg)
    ) {
      state.wasPlayingBeforePrint = false;
      attemptBgmPlay({ fadeIn: true, fadeDurationMs: 600 });
    }
  }

  function attachBgmLifecycleListeners() {
    var state = getBgmState();
    if (state.lifecycleAttached) return;
    state.lifecycleAttached = true;
    document.addEventListener('visibilitychange', handleBgmVisibilityChange);
    window.addEventListener('pagehide', handleBgmPageHide);
    window.addEventListener('pageshow', handleBgmPageShow);
    window.addEventListener('beforeprint', handleBgmBeforePrint);
    window.addEventListener('afterprint', handleBgmAfterPrint);
  }

  function detachBgmLifecycleListeners() {
    var state = getBgmState();
    if (!state.lifecycleAttached) return;
    state.lifecycleAttached = false;
    document.removeEventListener('visibilitychange', handleBgmVisibilityChange);
    window.removeEventListener('pagehide', handleBgmPageHide);
    window.removeEventListener('pageshow', handleBgmPageShow);
    window.removeEventListener('beforeprint', handleBgmBeforePrint);
    window.removeEventListener('afterprint', handleBgmAfterPrint);
  }

  function attemptBgmPlay(options) {
    var opts = options || {};
    var state = getBgmState();
    var xmasCfg = getChristmasConfig();
    if (!isBgmEnabled(xmasCfg) || state.userMuted || document.hidden || state.pausedForPrint) {
      return;
    }

    var audio = ensureBgmAudio(xmasCfg);
    stopBgmFade();

    var targetVol = getBgmTargetVolume(xmasCfg);
    var startVol = opts.fadeIn ? Math.min(0.02, targetVol) : targetVol;
    var fadeDuration = opts.fadeDurationMs !== undefined ? opts.fadeDurationMs : 1200;

    state.desiredPlaying = true;
    state.playPending = true;
    setAudioVolumeSafe(audio, startVol);

    var handleSuccess = function () {
      state.playPending = false;
      var curCfg = getChristmasConfig();
      if (
        !state.desiredPlaying ||
        state.userMuted ||
        document.hidden ||
        state.pausedForPrint ||
        !isBgmEnabled(curCfg)
      ) {
        try {
          audio.pause();
        } catch (e) {}
        state.isPlaying = false;
        syncBgmButtonsUi();
        return;
      }
      state.isPlaying = true;
      detachBgmUnlockListeners();
      syncBgmButtonsUi();
      if (opts.fadeIn) {
        fadeBgmVolume(audio, startVol, getBgmTargetVolume(curCfg), fadeDuration);
      } else {
        setAudioVolumeSafe(audio, getBgmTargetVolume(curCfg));
      }
    };

    var handleFailure = function () {
      state.playPending = false;
      state.isPlaying = false;
      syncBgmButtonsUi();
      var curCfg = getChristmasConfig();
      if (!state.userMuted && curCfg.bgmAutoPlayOnInteraction !== false && isBgmEnabled(curCfg)) {
        attachBgmUnlockListeners();
      }
    };

    try {
      var playPromise = audio.play();
      if (playPromise && typeof playPromise.then === 'function') {
        playPromise.then(handleSuccess, handleFailure);
      } else {
        handleSuccess();
      }
    } catch (e) {
      handleFailure();
    }
  }

  function toggleBgm() {
    var xmasCfg = getChristmasConfig();
    if (!isBgmEnabled(xmasCfg)) return;
    var state = getBgmState();
    var currentlyPlaying = Boolean(state.isPlaying || (state.audio && !state.audio.paused));

    if (currentlyPlaying) {
      state.userMuted = true;
      state.desiredPlaying = false;
      state.playPending = false;
      state.isPlaying = false;
      state.wasPlayingBeforeHide = false;
      state.wasPlayingBeforePrint = false;
      detachBgmUnlockListeners();
      try {
        localStorage.setItem(BGM_STORAGE_KEY, '1');
      } catch (e) {}
      syncBgmButtonsUi();

      if (state.audio && !state.audio.paused) {
        var curVol = typeof state.audio.volume === 'number' ? state.audio.volume : getBgmTargetVolume(xmasCfg);
        fadeBgmVolume(state.audio, curVol, 0, 220, function () {
          if ((state.userMuted || !state.desiredPlaying) && state.audio) {
            try {
              state.audio.pause();
            } catch (e) {}
          }
        });
      }
      if (typeof window.showToast === 'function') {
        window.showToast(String(xmasCfg.bgmTooltipOff || 'Music: Off'), 'info');
      }
    } else {
      state.userMuted = false;
      state.desiredPlaying = true;
      state.wasPlayingBeforeHide = false;
      state.wasPlayingBeforePrint = false;
      detachBgmUnlockListeners();
      try {
        localStorage.setItem(BGM_STORAGE_KEY, '0');
      } catch (e) {}
      state.isPlaying = true;
      syncBgmButtonsUi();
      attemptBgmPlay({ fadeIn: true, fadeDurationMs: 1200, fromUserToggle: true });
      if (typeof window.showToast === 'function') {
        window.showToast(String(xmasCfg.bgmTooltipOn || 'Music: On'), 'info');
      }
    }
  }

  function teardownBgm() {
    var state = getBgmState();
    stopBgmFade();
    detachBgmUnlockListeners();
    detachBgmLifecycleListeners();
    if (state.audio) {
      try {
        state.audio.pause();
      } catch (e) {}
    }
    state.isPlaying = false;
    state.desiredPlaying = false;
    state.playPending = false;
    state.autoAttempted = false;
    state.wasPlayingBeforeHide = false;
    state.wasPlayingBeforePrint = false;
    var loginBgmBtn = document.getElementById('tnttChristmasLoginBgmBtn');
    if (loginBgmBtn && loginBgmBtn.parentNode) {
      loginBgmBtn.parentNode.removeChild(loginBgmBtn);
    }
    syncBgmButtonsUi();
  }

  function syncBgmEngine(xmasCfg) {
    var cfg = xmasCfg || getChristmasConfig();
    if (!isBgmEnabled(cfg)) {
      teardownBgm();
      return;
    }
    attachBgmLifecycleListeners();
    ensureBgmAudio(cfg);

    var state = getBgmState();
    if (!state.autoAttempted) {
      state.autoAttempted = true;
      if (
        !state.userMuted &&
        cfg.bgmAutoPlayOnInteraction !== false &&
        !document.hidden &&
        !state.pausedForPrint
      ) {
        attemptBgmPlay({ fadeIn: true, fadeDurationMs: 1200 });
      }
    }
    syncBgmButtonsUi();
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

  var WRAPPER_IDS = {
    scheduleCaptureArea: 1,
    communionHubWidget: 1,
    myUpcomingBanner: 1,
    weekSummaryBanner: 1,
    lichContainer: 1,
    panelKhshMain: 1,
    panelTrainingEvaluation: 1,
    khshContainer: 1,
    trainingRecordsContainer: 1,
    periodicEvaluationContainer: 1,
    panelDisciplineMain: 1,
    panelLeaveRequests: 1,
    kyLuatContainer: 1,
    leaveRequestsContainer: 1,
    treasuryHistoryContainer: 1,
    mgmtPanelRoster: 1,
    mgmtPanelSchedule: 1,
    mgmtPanelReports: 1,
    mgmtPanelSuperAdmin: 1,
    thongKeContainer: 1,
    unitReportsDashboard: 1,
    superAdminConsoleContainer: 1,
    mgmtPanelDocuments: 1,
    mgmtPanelPermissions: 1,
    panelQuyLedgerV4: 1,
    phanHoiContainer: 1,
    notificationStackContainer: 1,
  };

  function collectVisualCards(root) {
    var out = [];
    if (!root || root.nodeType !== 1) return out;
    var winH = window.innerHeight || 844;

    function visit(parent) {
      if (out.length >= 10 || !parent || !parent.children) return;
      var children = parent.children;
      for (var i = 0; i < children.length && out.length < 10; i++) {
        var child = children[i];
        if (!child || child.nodeType !== 1) continue;
        if (child.classList.contains('hidden') || child.offsetParent === null) continue;
        if (child.getAttribute && child.getAttribute('data-tntt-xmas-node') === '1') continue;

        if (child.id && WRAPPER_IDS[child.id]) {
          visit(child);
          continue;
        }
        var rect = child.getBoundingClientRect();
        if (rect.height <= 0) continue;
        if (rect.bottom > -40 && rect.top < winH + 120) {
          out.push(child);
        }
      }
    }

    visit(root);
    return out;
  }

  function animateStaggeredCards(container) {
    var g = getGsap();
    if (!g || !container || prefersReducedMotion()) return;

    var now = Date.now();
    var lastRun = containerAnimStamp.get(container) || 0;
    if (now - lastRun < 120) return;

    var targets = collectVisualCards(container);
    if (targets.length === 0) return;
    containerAnimStamp.set(container, now);

    g.killTweensOf(targets);
    g.fromTo(
      targets,
      { y: 16, scale: 0.985, opacity: 0 },
      {
        y: 0,
        scale: 1,
        opacity: 1,
        duration: 0.34,
        stagger: 0.035,
        ease: 'back.out(1.4)',
        overwrite: 'auto',
        clearProps: 'transform,opacity',
      }
    );
  }

  function animateModalPopIn(modalEl) {
    var g = getGsap();
    if (!g || !modalEl || prefersReducedMotion()) return;
    var panel = modalEl.querySelector(':scope > div');
    if (!panel) return;

    g.killTweensOf(modalEl);
    g.killTweensOf(panel);
    g.fromTo(
      modalEl,
      { opacity: 0 },
      { opacity: 1, duration: 0.2, ease: 'power2.out', overwrite: 'auto', clearProps: 'opacity' }
    );
    g.fromTo(
      panel,
      { scale: 0.92, y: 14, opacity: 0 },
      {
        scale: 1,
        y: 0,
        opacity: 1,
        duration: 0.28,
        ease: 'back.out(1.7)',
        overwrite: 'auto',
        clearProps: 'transform,opacity',
      }
    );
  }

  function animateToastIn(toastEl) {
    var g = getGsap();
    if (!g || !toastEl || toastEl.nodeType !== 1 || prefersReducedMotion()) return;
    g.killTweensOf(toastEl);
    g.fromTo(
      toastEl,
      { y: -18, scale: 0.92, opacity: 0 },
      {
        y: 0,
        scale: 1,
        opacity: 1,
        duration: 0.34,
        ease: 'back.out(1.8)',
        overwrite: 'auto',
        clearProps: 'transform,opacity',
      }
    );
  }

  // ==========================================================================
  // 4. DÂY ĐÈN GIÁNG SINH, KHUNG AVATAR MÙA ĐÔNG, ĐĂNG NHẬP & THIỆP CHÀO MỪNG
  // ==========================================================================
  function buildFairyLightsEl(variant) {
    var wrap = document.createElement('div');
    wrap.setAttribute('data-tntt-xmas-node', '1');
    wrap.setAttribute('data-tntt-fairy', variant);
    wrap.setAttribute('aria-hidden', 'true');
    wrap.className = 'tntt-fairy-lights is-' + variant + ' no-print';

    // 4 màu sắc Noel rực rỡ + 4 pha chớp luân phiên đuổi nhau
    var palette = [
      { cls: 'is-p0', core: '#FF1E42', halo: 'rgba(255, 30, 66, 0.72)' },
      { cls: 'is-p1', core: '#FFB300', halo: 'rgba(255, 179, 0, 0.78)' },
      { cls: 'is-p2', core: '#00C853', halo: 'rgba(0, 200, 83, 0.72)' },
      { cls: 'is-p3', core: '#00B0FF', halo: 'rgba(0, 176, 255, 0.75)' },
    ];
    var bulbsHtml = '';
    var count = 12;
    for (var i = 0; i < count; i++) {
      var ratio = i / (count - 1);
      var leftPct = (6 + ratio * 88).toFixed(1);
      var segProgress = (ratio * 3) % 1;
      var sag = Math.sin(segProgress * Math.PI);
      var topPx = (2.5 + sag * 4.8).toFixed(1);
      var spec = palette[i % palette.length];
      bulbsHtml +=
        '<svg class="tntt-bulb-svg ' +
        spec.cls +
        '" viewBox="0 0 28 32" width="24" height="28" style="left:' +
        leftPct +
        '%;top:' +
        topPx +
        'px;" aria-hidden="true">' +
        '  <rect class="tntt-bulb-cap" x="11" y="1.5" width="6" height="4" rx="1.2" fill="#475569"/>' +
        '  <circle class="tntt-bulb-halo" cx="14" cy="14" r="7.5" fill="' +
        spec.halo +
        '"/>' +
        '  <ellipse class="tntt-bulb-core" cx="14" cy="13.5" rx="4.2" ry="5.5" fill="' +
        spec.core +
        '"/>' +
        '  <ellipse class="tntt-bulb-glint" cx="12.5" cy="11.2" rx="1.2" ry="2" fill="rgba(255,255,255,0.88)"/>' +
        '</svg>';
    }

    wrap.innerHTML =
      '<svg class="tntt-fairy-cord" viewBox="0 0 420 14" preserveAspectRatio="none" aria-hidden="true">' +
      '  <path d="M0 2 Q70 11 140 2 Q210 11 280 2 Q350 11 420 2" fill="none" stroke="rgba(51, 65, 85, 0.28)" stroke-width="1.2" stroke-linecap="round"/>' +
      '</svg>' +
      bulbsHtml;
    return wrap;
  }

  function injectFairyLights() {
    var header = document.querySelector('#mainApp > header');
    if (header && !header.querySelector('[data-tntt-fairy="header"]')) {
      header.appendChild(buildFairyLightsEl('header'));
    }
    var loginCard = document.querySelector('#loginScreen > div');
    if (loginCard && !loginCard.querySelector('[data-tntt-fairy="login"]')) {
      loginCard.appendChild(buildFairyLightsEl('login'));
    }
  }

  function injectAvatarWinterAccent() {
    var logo = document.getElementById('headerLogo');
    if (!logo || !logo.parentElement) return;
    var parent = logo.parentElement;
    if (parent.querySelector('[data-tntt-avatar-frost="1"]')) return;
    var cap = document.createElement('span');
    cap.setAttribute('data-tntt-xmas-node', '1');
    cap.setAttribute('data-tntt-avatar-frost', '1');
    cap.setAttribute('aria-hidden', 'true');
    cap.className = 'tntt-avatar-frost-cap no-print';
    cap.innerHTML =
      '<svg viewBox="0 0 40 16" width="40" height="16" aria-hidden="true">' +
      '  <path d="M5 10 Q14 3 20 7 Q26 3 35 10" fill="none" stroke="#3B7A3E" stroke-width="2.2" stroke-linecap="round"/>' +
      '  <circle cx="17.5" cy="5.8" r="1.8" fill="#E11D48"/>' +
      '  <circle cx="22.5" cy="5.8" r="1.8" fill="#E11D48"/>' +
      '  <circle cx="20" cy="3.8" r="1.4" fill="#F59E0B"/>' +
      '</svg>';
    parent.appendChild(cap);
  }

  function triggerBellSwingOnce() {
    var g = getGsap();
    if (!g || !isMainAppVisible() || document.hidden || prefersReducedMotion() || snowUserDisabled) {
      return;
    }
    var badge = document.getElementById('badgeUnreadThongBao');
    if (!badge || badge.classList.contains('hidden')) return;
    var unreadCount = parseInt((badge.textContent || '0').trim(), 10);
    if (!unreadCount || unreadCount <= 0) return;

    var bellIcon = document.querySelector('#btnNotificationBell i');
    if (!bellIcon) return;

    g.killTweensOf(bellIcon);
    g.timeline()
      .to(bellIcon, {
        rotation: -12,
        duration: 0.1,
        ease: 'power2.out',
        transformOrigin: '50% 15%',
      })
      .to(bellIcon, { rotation: 12, duration: 0.14, ease: 'power2.inOut' })
      .to(bellIcon, { rotation: -8, duration: 0.12, ease: 'power2.inOut' })
      .to(bellIcon, { rotation: 8, duration: 0.12, ease: 'power2.inOut' })
      .to(bellIcon, {
        rotation: 0,
        duration: 0.16,
        ease: 'power2.out',
        clearProps: 'transform',
      });
  }

  function wireNotificationBellSwing() {
    if (bellSwingTimerId) return;
    bellSwingTimerId = window.setInterval(triggerBellSwingOnce, 6000);
    window.setTimeout(triggerBellSwingOnce, 1800);
  }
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

    var loginBgmBtn = document.getElementById('tnttChristmasLoginBgmBtn');
    if (isBgmEnabled(xmasCfg)) {
      if (!loginBgmBtn) {
        loginBgmBtn = document.createElement('button');
        loginBgmBtn.type = 'button';
        loginBgmBtn.id = 'tnttChristmasLoginBgmBtn';
        loginBgmBtn.setAttribute('data-tntt-xmas-node', '1');
        loginBgmBtn.setAttribute('data-tntt-bgm-toggle', '1');
        loginBgmBtn.className = 'tntt-bgm-login-btn no-print';
        loginBgmBtn.addEventListener('click', function (ev) {
          ev.stopPropagation();
          ev.preventDefault();
          toggleBgm();
        });
        card.appendChild(loginBgmBtn);
      }
      syncBgmButtonsUi();
    } else if (loginBgmBtn && loginBgmBtn.parentNode) {
      loginBgmBtn.parentNode.removeChild(loginBgmBtn);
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
    var header = document.querySelector('#mainApp > header');
    var roleBadge = document.getElementById('userRoleBadge');
    var targetParent = header || (roleBadge && roleBadge.parentElement);
    if (!targetParent) return;

    // Dọn dẹp pill/row cũ từng gắn bên trong cột tên hẹp
    if (roleBadge && roleBadge.parentElement && roleBadge.parentElement !== targetParent) {
      var oldInner = roleBadge.parentElement.querySelectorAll(
        '[data-tntt-xmas-header-row="1"], [data-tntt-xmas-header-badge="1"]'
      );
      for (var k = 0; k < oldInner.length; k++) {
        if (oldInner[k].parentNode) oldInner[k].parentNode.removeChild(oldInner[k]);
      }
    }

    var rowEl = targetParent.querySelector(':scope > [data-tntt-xmas-header-row="1"]');
    var rawHeaderText =
      xmasCfg.headerBadgeText !== undefined
        ? xmasCfg.headerBadgeText
        : xmasCfg.headerSeasonBadge;
    var text = String(rawHeaderText || '').trim();
    var showSnowControl = xmasCfg.showFloatingControl !== false;
    var showBgmControl = isBgmEnabled(xmasCfg);

    if (!text && !showSnowControl && !showBgmControl) {
      if (rowEl) rowEl.style.display = 'none';
      return;
    }

    if (!rowEl) {
      rowEl = document.createElement('div');
      rowEl.setAttribute('data-tntt-xmas-node', '1');
      rowEl.setAttribute('data-tntt-xmas-header-row', '1');
      rowEl.className = 'tntt-xmas-header-row no-print';

      var badgeBtn = document.createElement('button');
      badgeBtn.type = 'button';
      badgeBtn.id = 'tnttChristmasCardBtn';
      badgeBtn.setAttribute('data-tntt-xmas-node', '1');
      badgeBtn.setAttribute('data-tntt-xmas-header-badge', '1');
      badgeBtn.className = 'tntt-xmas-header-pill';
      badgeBtn.addEventListener('click', function (ev) {
        ev.stopPropagation();
        ev.preventDefault();
        showGreetingCard(true);
      });

      var snowBtn = document.createElement('button');
      snowBtn.type = 'button';
      snowBtn.id = 'tnttChristmasSnowToggleBtn';
      snowBtn.setAttribute('data-tntt-xmas-node', '1');
      snowBtn.className = 'tntt-xmas-header-snow-btn';
      snowBtn.addEventListener('click', function (ev) {
        ev.stopPropagation();
        ev.preventDefault();
        toggleSnow();
      });

      var bgmBtn = document.createElement('button');
      bgmBtn.type = 'button';
      bgmBtn.id = 'tnttChristmasBgmToggleBtn';
      bgmBtn.setAttribute('data-tntt-xmas-node', '1');
      bgmBtn.setAttribute('data-tntt-bgm-toggle', '1');
      bgmBtn.className = 'tntt-xmas-header-bgm-btn no-print';
      bgmBtn.addEventListener('click', function (ev) {
        ev.stopPropagation();
        ev.preventDefault();
        toggleBgm();
      });

      rowEl.appendChild(badgeBtn);
      rowEl.appendChild(snowBtn);
      rowEl.appendChild(bgmBtn);

      var fairyEl = targetParent.querySelector(':scope > [data-tntt-fairy="header"]');
      if (fairyEl) {
        targetParent.insertBefore(rowEl, fairyEl);
      } else {
        targetParent.appendChild(rowEl);
      }
    }

    rowEl.style.display = 'flex';
    var cardBtn = document.getElementById('tnttChristmasCardBtn');
    if (cardBtn) {
      var cardLabel = String(xmasCfg.floatingCardLabel || 'Christmas Card');
      cardBtn.style.display = text ? 'inline-flex' : 'none';
      cardBtn.textContent = text;
      cardBtn.title = cardLabel;
      cardBtn.setAttribute('aria-label', cardLabel);
    }

    var toggleBtn = document.getElementById('tnttChristmasSnowToggleBtn');
    if (toggleBtn) {
      toggleBtn.style.display = showSnowControl ? 'inline-flex' : 'none';
    }
    updateSnowToggleIcon();
    syncBgmButtonsUi();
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
    var fab = document.getElementById('tnttChristmasFab');
    if (fab && fab.parentNode) {
      fab.parentNode.removeChild(fab);
    }
    updateSnowToggleIcon();
  }

  function updateSnowToggleIcon() {
    var btn = document.getElementById('tnttChristmasSnowToggleBtn');
    if (!btn) return;
    var xmasCfg = getChristmasConfig();
    var label = snowUserDisabled
      ? String(xmasCfg.snowStatusOffLabel || 'Snowfall: Off')
      : String(xmasCfg.snowStatusOnLabel || 'Snowfall: On');
    btn.textContent = '❄️';
    btn.title = label;
    btn.setAttribute('aria-label', label);
    btn.classList.toggle('is-off', Boolean(snowUserDisabled));
  }

  function syncFloatingControlVisibility() {
    var fab = document.getElementById('tnttChristmasFab');
    if (fab && fab.parentNode) fab.parentNode.removeChild(fab);
  }

  // ==========================================================================
  // 5. TUYẾT RƠI MÙA ĐÔNG 3 TẦNG + PHẢN ỨNG GIÓ CUỘN TRANG (CANVAS 60FPS)
  // ==========================================================================
  function createCrystalSprite(color) {
    var c = document.createElement('canvas');
    c.width = 24;
    c.height = 24;
    var ctx = c.getContext('2d');
    if (!ctx) return c;
    ctx.translate(12, 12);
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.35;
    ctx.lineCap = 'round';
    for (var a = 0; a < 3; a++) {
      ctx.save();
      ctx.rotate((Math.PI / 3) * a);
      ctx.beginPath();
      ctx.moveTo(0, -8.5);
      ctx.lineTo(0, 8.5);
      ctx.moveTo(-2.4, -5.2);
      ctx.lineTo(0, -3.2);
      ctx.lineTo(2.4, -5.2);
      ctx.moveTo(-2.4, 5.2);
      ctx.lineTo(0, 3.2);
      ctx.lineTo(2.4, 5.2);
      ctx.stroke();
      ctx.restore();
    }
    return c;
  }

  function createSoftDotSprite() {
    var c = document.createElement('canvas');
    c.width = 18;
    c.height = 18;
    var ctx = c.getContext('2d');
    if (!ctx) return c;
    ctx.shadowColor = 'rgba(100, 116, 139, 0.28)';
    ctx.shadowBlur = 3;
    ctx.fillStyle = 'rgba(226, 240, 254, 0.95)';
    ctx.beginPath();
    ctx.arc(9, 9, 3.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
    ctx.lineWidth = 0.7;
    ctx.stroke();
    return c;
  }

  function createGoldDustSprite() {
    var c = document.createElement('canvas');
    c.width = 14;
    c.height = 14;
    var ctx = c.getContext('2d');
    if (!ctx) return c;
    ctx.fillStyle = 'rgba(245, 158, 11, 0.50)';
    ctx.beginPath();
    ctx.arc(7, 7, 2.5, 0, Math.PI * 2);
    ctx.fill();
    return c;
  }

  function ensureSnowSprites() {
    if (snowSprites) return snowSprites;
    snowSprites = {
      crystalSilver: createCrystalSprite('rgba(148, 163, 184, 0.58)'),
      crystalBlue: createCrystalSprite('rgba(96, 165, 250, 0.54)'),
      softDot: createSoftDotSprite(),
      goldDust: createGoldDustSprite(),
    };
    return snowSprites;
  }

  function wireScrollWind() {
    if (scrollWindWired) return;
    scrollWindWired = true;
    var handleScrollWind = function (ev) {
      if (!snowModeRunning || prefersReducedMotion()) return;
      var target = ev ? ev.target : document.documentElement;
      var keyEl =
        target && target.nodeType === 1 ? target : document.documentElement;
      var currentTop =
        keyEl === document.documentElement
          ? window.scrollY || document.documentElement.scrollTop || 0
          : keyEl.scrollTop || 0;
      var prevTop = lastScrollTopMap.get(keyEl);
      lastScrollTopMap.set(keyEl, currentTop);
      if (prevTop === undefined) return;
      var dy = currentTop - prevTop;
      if (!dy) return;
      windTargetX = Math.max(-3.0, Math.min(3.0, windTargetX + dy * 0.042));
      windTargetY = Math.max(-1.2, Math.min(1.2, windTargetY - dy * 0.018));
    };
    document.addEventListener('scroll', handleScrollWind, { passive: true, capture: true });
    window.addEventListener('scroll', handleScrollWind, { passive: true });
  }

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
    if (density === 'light') return isMobile ? 22 : 30;
    if (density === 'heavy') return isMobile ? 42 : 64;
    return isMobile ? 32 : 46;
  }

  function initSnowParticles(width, height) {
    var count = getTargetParticleCount();
    lastSnowMobile = window.innerWidth < 768;
    snowParticles = [];
    for (var i = 0; i < count; i++) {
      var roll = (i * 17 + 7) % 100;
      // 20% tinh thể 6 cánh xoay chậm, 65% hạt tuyết băng mềm có bóng, 15% bụi sao vàng ấm
      var kind = roll < 20 ? 'crystal' : roll < 85 ? 'soft' : 'gold';
      var depth = 0.65 + Math.random() * 0.7;
      snowParticles.push({
        x: Math.random() * width,
        y: Math.random() * height,
        size:
          kind === 'crystal'
            ? 9.5 + Math.random() * 5.5
            : kind === 'gold'
              ? 4.2 + Math.random() * 3.0
              : 5.5 + Math.random() * 4.5,
        vy: (0.42 + Math.random() * 0.68) * depth,
        vx: (Math.random() - 0.5) * 0.34,
        phase: Math.random() * Math.PI * 2,
        rot: Math.random() * Math.PI * 2,
        rotSpeed: (Math.random() < 0.5 ? -1 : 1) * (0.004 + Math.random() * 0.008),
        alpha:
          kind === 'crystal'
            ? 0.72 + Math.random() * 0.25
            : kind === 'gold'
              ? 0.65 + Math.random() * 0.3
              : 0.7 + Math.random() * 0.28,
        depth: depth,
        blueCrystal: i % 2 === 0,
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
    ensureSnowSprites();
    wireScrollWind();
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
      if (!snowModeRunning || !snowCtx || !snowSprites) return;
      var w = window.innerWidth;
      var h = window.innerHeight;
      snowCtx.clearRect(0, 0, w, h);

      // Làm mượt lực gió khi cuộn và trả về tự nhiên
      windCurrentX += (windTargetX - windCurrentX) * 0.12;
      windCurrentY += (windTargetY - windCurrentY) * 0.12;
      windTargetX *= 0.9;
      windTargetY *= 0.88;
      if (Math.abs(windCurrentX) < 0.005) windCurrentX = 0;
      if (Math.abs(windCurrentY) < 0.005) windCurrentY = 0;

      for (var i = 0; i < snowParticles.length; i++) {
        var p = snowParticles[i];
        p.phase += p.kind === 'gold' ? 0.036 : 0.016;
        p.y += p.vy + windCurrentY * p.depth;
        p.x += p.vx + Math.sin(p.phase) * 0.28 + windCurrentX * p.depth;

        if (p.y > h + 14) {
          p.y = -12;
          p.x = Math.random() * w;
        } else if (p.y < -18) {
          p.y = h + 10;
        }
        if (p.x > w + 14) p.x = -12;
        else if (p.x < -14) p.x = w + 12;

        if (p.kind === 'crystal') {
          p.rot += p.rotSpeed;
          snowCtx.save();
          snowCtx.globalAlpha = p.alpha;
          snowCtx.translate(p.x, p.y);
          snowCtx.rotate(p.rot);
          var sprite = p.blueCrystal ? snowSprites.crystalBlue : snowSprites.crystalSilver;
          snowCtx.drawImage(sprite, -p.size / 2, -p.size / 2, p.size, p.size);
          snowCtx.restore();
        } else if (p.kind === 'gold') {
          snowCtx.globalAlpha = Math.max(0.28, p.alpha * (0.65 + 0.35 * Math.sin(p.phase * 2)));
          snowCtx.drawImage(snowSprites.goldDust, p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
        } else {
          snowCtx.globalAlpha = p.alpha;
          snowCtx.drawImage(snowSprites.softDot, p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
        }
      }
      snowCtx.globalAlpha = 1;
      snowRafId = requestAnimationFrame(tick);
    };
    snowRafId = requestAnimationFrame(tick);
  }

  function toggleSnow() {
    snowUserDisabled = !snowUserDisabled;
    document.documentElement.classList.toggle('tntt-snow-off', Boolean(snowUserDisabled));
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
  // 6. GSAP TACTILE PRESS/RELEASE, BUNG HẠT MÙA ĐÔNG & STAGGER REVEAL
  // ==========================================================================
  function triggerTabCardsReveal() {
    requestAnimationFrame(function () {
      var sections = document.querySelectorAll('#mainApp > main > section:not(.hidden)');
      for (var i = 0; i < sections.length; i++) {
        animateStaggeredCards(sections[i]);
      }
    });
  }

  function triggerListRevealFromButton(btn) {
    if (!btn || typeof btn.closest !== 'function') return;
    if (btn.closest('#weekTabsContainer') || btn.id === 'btnMySchedule') {
      requestAnimationFrame(function () {
        animateStaggeredCards(document.getElementById('lichContainer'));
      });
      return;
    }
    if (btn.classList && btn.classList.contains('khsh-chip')) {
      requestAnimationFrame(function () {
        animateStaggeredCards(document.getElementById('khshContainer'));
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

    if (activeSparkleCount >= 32) return;
    var g = getGsap();
    var specs = [
      { glyph: '❄', cls: 'is-ice' },
      { glyph: '✦', cls: 'is-gold' },
      { glyph: '•', cls: 'is-crimson' },
      { glyph: '❄', cls: 'is-frost' },
      { glyph: '✦', cls: 'is-gold' },
      { glyph: '•', cls: 'is-crimson' },
      { glyph: '❄', cls: 'is-ice' },
    ];
    var burstCount = 7;

    for (var i = 0; i < burstCount; i++) {
      var spec = specs[i % specs.length];
      var sp = document.createElement('span');
      sp.className = 'tntt-sparkle-particle ' + spec.cls;
      sp.textContent = spec.glyph;
      sp.style.left = x + 'px';
      sp.style.top = y + 'px';
      sparkleLayer.appendChild(sp);
      activeSparkleCount++;

      var angle = (Math.PI * 2 * i) / burstCount + (Math.random() - 0.5) * 0.48;
      var dist = 24 + Math.random() * 21;
      var dx = Math.round(Math.cos(angle) * dist);
      var dy = Math.round(Math.sin(angle) * dist - 6);
      var rot = (Math.random() < 0.5 ? -1 : 1) * (55 + Math.random() * 85);

      if (g) {
        (function (node, tx, ty, tr) {
          g.fromTo(
            node,
            { xPercent: -50, yPercent: -50, x: 0, y: 0, scale: 0.45, rotation: 0, opacity: 0.96 },
            {
              x: tx,
              y: ty,
              scale: 1.15,
              rotation: tr,
              opacity: 0,
              duration: 0.55,
              ease: 'power2.out',
              onComplete: function () {
                if (node.parentNode) node.parentNode.removeChild(node);
                activeSparkleCount = Math.max(0, activeSparkleCount - 1);
              },
            }
          );
        })(sp, dx, dy, rot);
      } else {
        (function (node) {
          window.setTimeout(function () {
            if (node.parentNode) node.parentNode.removeChild(node);
            activeSparkleCount = Math.max(0, activeSparkleCount - 1);
          }, 480);
        })(sp);
      }
    }
  }

  function isPressAnimatable(btn) {
    return Boolean(
      btn &&
        !btn.disabled &&
        !btn.classList.contains('absolute') &&
        !btn.classList.contains('tntt-xmas-header-snow-btn') &&
        !btn.hasAttribute('data-tntt-bgm-toggle')
    );
  }

  function releasePressedButton(cancelled) {
    if (!activePressBtn) return;
    var btn = activePressBtn;
    activePressBtn = null;
    var g = getGsap();
    if (!g || prefersReducedMotion()) return;

    g.killTweensOf(btn, 'scale');
    if (cancelled) {
      g.to(btn, {
        scale: 1,
        duration: 0.16,
        ease: 'power2.out',
        overwrite: 'auto',
        clearProps: 'transform',
      });
    } else {
      g.to(btn, {
        keyframes: [
          { scale: 1.04, duration: 0.13, ease: 'power2.out' },
          { scale: 1, duration: 0.21, ease: 'back.out(2.6)' },
        ],
        overwrite: 'auto',
        clearProps: 'transform',
      });
    }
  }

  function wireInteractions() {
    if (interactionsWired) return;
    interactionsWired = true;

    // 1. Nhấn chạm tức thì: thu nhẹ 0.93 khi pointerdown -> bật nảy 1.04 -> 1 khi nhấc tay
    document.addEventListener(
      'pointerdown',
      function (ev) {
        var xmasCfg = getChristmasConfig();
        if (xmasCfg.enabled === false || prefersReducedMotion()) return;
        var g = getGsap();
        if (!g) return;
        var target = ev.target;
        if (!target || typeof target.closest !== 'function') return;
        var btn = target.closest('button, .nav-item, [role="button"]');
        if (!isPressAnimatable(btn)) return;

        activePressBtn = btn;
        g.killTweensOf(btn, 'scale');
        g.to(btn, {
          scale: 0.93,
          duration: 0.1,
          ease: 'power2.out',
          overwrite: 'auto',
        });
      },
      { passive: true }
    );

    document.addEventListener(
      'pointerup',
      function () {
        releasePressedButton(false);
      },
      { passive: true }
    );

    document.addEventListener(
      'pointercancel',
      function () {
        releasePressedButton(true);
      },
      { passive: true }
    );

    // 2. Chuyển tab / lọc danh sách / nảy icon Tab đáy / bung hạt mùa đông tại điểm chạm
    document.addEventListener(
      'click',
      function (ev) {
        var xmasCfg = getChristmasConfig();
        if (xmasCfg.enabled === false) return;

        var target = ev.target;
        if (!target || typeof target.closest !== 'function') return;
        var btn = target.closest('button, .nav-item, [role="button"]');
        if (!btn) return;

        var reduced = prefersReducedMotion();
        var g = getGsap();

        if (btn.classList && btn.classList.contains('nav-item')) {
          if (typeof window.scrollTo === 'function') {
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }
          var mainPane = document.querySelector('#mainApp > main');
          if (mainPane && mainPane.scrollTop > 0 && typeof mainPane.scrollTo === 'function') {
            mainPane.scrollTo({ top: 0, behavior: 'smooth' });
          }
          var icon = btn.querySelector('i');
          if (icon && g && !reduced) {
            g.killTweensOf(icon);
            g.fromTo(
              icon,
              { y: -4, scale: 0.85 },
              {
                keyframes: [
                  { y: -5, scale: 1.16, duration: 0.14, ease: 'power2.out' },
                  { y: 0, scale: 1, duration: 0.42, ease: 'elastic.out(1, 0.5)' },
                ],
                clearProps: 'transform',
              }
            );
          }
          triggerTabCardsReveal();
        } else {
          triggerListRevealFromButton(btn);
        }

        if (
          xmasCfg.enableClickSparkles === false ||
          snowUserDisabled ||
          reduced ||
          btn.classList.contains('tntt-xmas-header-snow-btn') ||
          btn.hasAttribute('data-tntt-bgm-toggle')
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

    // 3. Đổi select lọc dữ liệu -> Stagger reveal danh sách mới
    document.addEventListener(
      'change',
      function (ev) {
        var el = ev.target;
        if (!el || el.tagName !== 'SELECT') return;
        var xmasCfg = getChristmasConfig();
        if (xmasCfg.enabled === false) return;
        if (
          el.id === 'filterKhshTuan' ||
          el.id === 'filterKlLoai' ||
          el.id === 'filterKlNganh' ||
          el.id === 'filterLeaveStatus' ||
          el.id === 'filterQuyStatus' ||
          el.id === 'filterQuyBranch' ||
          el.id === 'filterTkNganh' ||
          el.id === 'filterTkCapBac' ||
          el.id === 'sortTkBy' ||
          el.id === 'filterPhStatus'
        ) {
          triggerTabCardsReveal();
        }
      },
      { passive: true }
    );

    // Ẩn menu mở rộng không còn dùng FAB góc dưới phải
  }

  function syncMotionStateClasses() {
    var rootEl = document.documentElement;
    rootEl.classList.toggle('tntt-gsap-ready', Boolean(getGsap() && !prefersReducedMotion()));
    rootEl.classList.toggle('tntt-snow-off', Boolean(snowUserDisabled));
  }

  function applyChristmasTheme() {
    var xmasCfg = getChristmasConfig();
    var enabled = xmasCfg.enabled !== false;
    var rootEl = document.documentElement;
    if (enabled) {
      rootEl.classList.add('tntt-christmas-enabled');
      syncMotionStateClasses();
      // Dọn dẹp tàn dư viền lá thông tối nếu còn trên DOM
      var oldFrame = document.getElementById('tnttChristmasPineFrame');
      if (oldFrame && oldFrame.parentNode) oldFrame.parentNode.removeChild(oldFrame);

      injectLoginChristmasDecor(xmasCfg);
      injectHeaderChristmasBadge(xmasCfg);
      injectAvatarWinterAccent();
      injectFairyLights();
      ensureFloatingControl();
      wireInteractions();
      wireNotificationBellSwing();
      startOrSyncSnow();
      syncBgmEngine(xmasCfg);
      checkAndTriggerPostLoginGreeting();
    } else {
      rootEl.classList.remove('tntt-christmas-enabled', 'tntt-gsap-ready', 'tntt-snow-off');
      stopSnow();
      teardownBgm();
      closeGreetingCard();
      if (bellSwingTimerId) {
        clearInterval(bellSwingTimerId);
        bellSwingTimerId = 0;
      }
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
          syncMotionStateClasses();
          injectLoginChristmasDecor(xmasCfg);
          injectHeaderChristmasBadge(xmasCfg);
          injectAvatarWinterAccent();
          injectFairyLights();
          checkAndTriggerPostLoginGreeting();
          startOrSyncSnow();
          syncBgmEngine(xmasCfg);
        }
      } finally {
        isApplying = false;
      }
    });
  }

  var ANIMATED_PANEL_IDS = {
    panelKhshMain: 1,
    panelTrainingEvaluation: 1,
    panelDisciplineMain: 1,
    panelLeaveRequests: 1,
    mgmtPanelRoster: 1,
    mgmtPanelSchedule: 1,
    mgmtPanelReports: 1,
    mgmtPanelSuperAdmin: 1,
    mgmtPanelDocuments: 1,
    mgmtPanelPermissions: 1,
    panelQuyLedgerV4: 1,
    profileCustomizerBox: 1,
    formKHSHBox: 1,
  };

  var DYNAMIC_LIST_IDS = {
    lichContainer: 1,
    khshContainer: 1,
    trainingRecordsContainer: 1,
    kyLuatContainer: 1,
    leaveRequestsContainer: 1,
    treasuryHistoryContainer: 1,
    thongKeContainer: 1,
    unitReportsDashboard: 1,
    superAdminConsoleContainer: 1,
    mgmtPanelDocuments: 1,
    mgmtPanelPermissions: 1,
    panelQuyLedgerV4: 1,
    phanHoiContainer: 1,
    notificationStackContainer: 1,
  };

  function isElementHiddenNow(el) {
    if (!el || el.nodeType !== 1) return true;
    if (el.classList.contains('hidden')) return true;
    if (el.style && el.style.display === 'none') return true;
    return false;
  }

  function startObserver() {
    if (observerStarted || !document.body) return;
    observerStarted = true;
    var observer = new MutationObserver(function (mutations) {
      if (isApplying) return;
      var needSync = false;
      var listsToReveal = [];
      var panelsToReveal = [];
      var modalsToPop = [];
      var toastsToBounce = [];

      for (var i = 0; i < mutations.length; i++) {
        var m = mutations[i];
        var t = m.target;
        if (t && t.nodeType === 1 && t.getAttribute && t.getAttribute('data-tntt-xmas-node') === '1') {
          continue;
        }
        if (t && t.id && (t.id === 'tnttSparkleLayer' || t.id === 'tnttChristmasCanvas')) {
          continue;
        }
        needSync = true;

        if (m.type === 'attributes' && t && t.nodeType === 1) {
          var isHiddenNow = isElementHiddenNow(t);
          var wasHidden = visibilityStateMap.has(t) ? visibilityStateMap.get(t) : true;
          visibilityStateMap.set(t, isHiddenNow);

          if (wasHidden && !isHiddenNow) {
            if (t.id && /Modal$/.test(t.id) && t.id !== 'tnttChristmasGreetingModal') {
              modalsToPop.push(t);
            } else if (
              (t.tagName === 'SECTION' && t.id && t.id.indexOf('tab') === 0) ||
              (t.id && ANIMATED_PANEL_IDS[t.id])
            ) {
              panelsToReveal.push(t);
            }
          }
        } else if (m.type === 'childList' && t && t.nodeType === 1) {
          if (t.id === 'toastContainer' && m.addedNodes && m.addedNodes.length > 0) {
            for (var j = 0; j < m.addedNodes.length; j++) {
              if (m.addedNodes[j].nodeType === 1) toastsToBounce.push(m.addedNodes[j]);
            }
          } else if (t.id && DYNAMIC_LIST_IDS[t.id]) {
            if (listsToReveal.indexOf(t) === -1) listsToReveal.push(t);
          }
        }
      }

      if (needSync) {
        scheduleSync();
      }
      for (var k = 0; k < toastsToBounce.length; k++) {
        animateToastIn(toastsToBounce[k]);
      }
      for (var p = 0; p < modalsToPop.length; p++) {
        animateModalPopIn(modalsToPop[p]);
      }
      if (panelsToReveal.length > 0 || listsToReveal.length > 0) {
        requestAnimationFrame(function () {
          for (var a = 0; a < panelsToReveal.length; a++) {
            animateStaggeredCards(panelsToReveal[a]);
          }
          for (var b = 0; b < listsToReveal.length; b++) {
            animateStaggeredCards(listsToReveal[b]);
          }
        });
      }
    });
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: ['class', 'style'],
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
    toggleBgm: toggleBgm,
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootstrap, { once: true });
  } else {
    bootstrap();
  }
})();
