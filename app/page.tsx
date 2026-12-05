'use client';

import { useEffect, useState } from 'react';
import gsap from 'gsap';

const ASSET_VERSION = process.env.NEXT_PUBLIC_BMBS_ASSET_VERSION || '1';
const BMBS_SCRIPT_ID = 'bmbs-app-script';

function stripInlineScripts(html: string): string {
  return html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '');
}

export default function BmbsAppPage() {
  const [htmlContent, setHtmlContent] = useState<string>('');

  // Effect 1: Khởi tạo RPC proxy & nạp HTML giao diện có AbortController chống chạy trùng Strict Mode
  useEffect(() => {
    const win = window as any;
    win.gsap = gsap;

    const createRpcProxy = () => {
      let onSuccess: ((res: any) => void) | null = null;
      let onFailure: ((err: any) => void) | null = null;

      const handler: ProxyHandler<any> = {
        get(_, prop: string) {
          if (prop === 'withSuccessHandler') {
            return (fn: (res: any) => void) => {
              onSuccess = fn;
              return new Proxy({}, handler);
            };
          }
          if (prop === 'withFailureHandler') {
            return (fn: (err: any) => void) => {
              onFailure = fn;
              return new Proxy({}, handler);
            };
          }
          // Mọi lời gọi hàm backend (apiLogin, apiGetAppData, apiGuiPhanHoi...)
          return async (...args: any[]) => {
            try {
              const headers: Record<string, string> = { 'Content-Type': 'application/json' };
              let savedToken = win.__bmbsSessionToken || '';
              let savedUser = win.__bmbsSessionUser || '';
              if (!savedToken || !savedUser) {
                try {
                  const raw = localStorage.getItem('BMBS_SAVED_USER_V2');
                  if (raw) {
                    const parsed = JSON.parse(raw);
                    if (!savedToken && parsed?.sessionToken) savedToken = parsed.sessionToken;
                    if (!savedUser && (parsed?.username || parsed?.fullName)) {
                      savedUser = parsed.username || parsed.fullName;
                    }
                  }
                } catch {}
              }
              if (savedToken) headers['X-BMBS-Token'] = savedToken;
              if (savedUser) headers['X-BMBS-User'] = encodeURIComponent(savedUser);

              const res = await fetch('/api/bmbs', {
                method: 'POST',
                headers,
                body: JSON.stringify({ functionName: prop, args }),
              });
              let data: any = {};
              try {
                data = await res.json();
              } catch {
                data = {};
              }

              if (res.status === 401 && prop !== 'apiLogin') {
                if (typeof win.hideLoading === 'function') {
                  win.hideLoading();
                } else {
                  document.getElementById('loadingOverlay')?.classList.add('hidden');
                }
                if (!win.__bmbsHandling401) {
                  win.__bmbsHandling401 = true;
                  win.__bmbsSessionToken = '';
                  win.__bmbsSessionUser = '';
                  try {
                    localStorage.removeItem('BMBS_SAVED_USER_V2');
                  } catch {}
                  const loginPassEl = document.getElementById('loginPass') as HTMLInputElement | null;
                  if (loginPassEl) loginPassEl.value = '';
                  document.getElementById('mainApp')?.classList.add('hidden');
                  document.getElementById('loginScreen')?.classList.remove('hidden');
                  if (typeof win.showToast === 'function') {
                    win.showToast(
                      data?.message ||
                        'Phiên đăng nhập đã hết hạn hoặc cần xác thực lại. Vui lòng đăng nhập lại!',
                      'warning'
                    );
                  }
                  setTimeout(() => {
                    win.__bmbsHandling401 = false;
                  }, 2000);
                }
                return;
              }

              if (!res.ok) throw new Error(data.message || 'Lỗi máy chủ');
              if (prop === 'apiLogin' && data?.success) {
                win.__bmbsHandling401 = false;
              }
              if (onSuccess) onSuccess(data);
            } catch (err: any) {
              if (onFailure) onFailure(err);
              else console.error('RPC Error:', err);
            }
          };
        },
      };
      return new Proxy({}, handler);
    };

    win.google = {
      script: {
        get run() {
          return createRpcProxy();
        },
      },
    };

    const existingScript =
      document.getElementById(BMBS_SCRIPT_ID) ||
      document.querySelector('script[data-bmbs-app="1"]');
    const alreadyInjected = Boolean(win.__bmbsAppScriptInjected || existingScript);

    if (alreadyInjected) {
      // Giữ nguyên DOM và event listeners nếu đã khởi tạo xong
      if (document.getElementById('loginLogo')) {
        return;
      }
      // Trong dev khi HMR remount làm reset state sau khi classic script đã thực thi trên window -> reload sạch 1 lần
      if (process.env.NODE_ENV === 'development' && !win.__bmbsHmrReloading) {
        win.__bmbsHmrReloading = true;
        window.location.reload();
      }
      return;
    }

    const controller = new AbortController();
    let cancelled = false;
    const versionSuffix = `?v=${encodeURIComponent(ASSET_VERSION)}`;

    fetch(`/bmbs-body.html${versionSuffix}`, { signal: controller.signal })
      .then((res) => {
        if (!res.ok) {
          throw new Error(`HTTP ${res.status} khi nạp bmbs-body.html`);
        }
        return res.text();
      })
      .then((rawHtml) => {
        if (cancelled) return;
        const cleanHtml = stripInlineScripts(rawHtml);
        setHtmlContent(cleanHtml);
      })
      .catch((err: any) => {
        if (err?.name === 'AbortError' || cancelled) return;
        console.error('Failed to load BMBS UI:', err);
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, []);

  // Effect 2: Chỉ nạp lớp phủ giao diện TNTT/Giáng Sinh + bmbs-app.js đúng 1 lần sau khi htmlContent commit vào DOM
  useEffect(() => {
    if (!htmlContent) return;

    const win = window as any;
    win.gsap = gsap;
    const versionSuffix = `?v=${encodeURIComponent(ASSET_VERSION)}`;

    // 2A. Nạp CSS Giáng Sinh, Desktop Bento & cấu hình chữ/engine idempotent
    if (!document.getElementById('tntt-christmas-css')) {
      const link = document.createElement('link');
      link.id = 'tntt-christmas-css';
      link.dataset.tnttAsset = '1';
      link.rel = 'stylesheet';
      link.href = `/christmas-theme.css${versionSuffix}`;
      (document.head || document.documentElement).appendChild(link);
    }

    if (!document.getElementById('tntt-desktop-bento-css')) {
      const bentoLink = document.createElement('link');
      bentoLink.id = 'tntt-desktop-bento-css';
      bentoLink.dataset.tnttAsset = '1';
      bentoLink.rel = 'stylesheet';
      bentoLink.href = `/desktop-bento.css${versionSuffix}`;
      (document.head || document.documentElement).appendChild(bentoLink);
    }

    const injectDesktopBentoScript = () => {
      if (
        win.__tnttDesktopBentoScriptInjected ||
        document.getElementById('tntt-desktop-bento-script')
      ) {
        return;
      }
      win.__tnttDesktopBentoScriptInjected = true;
      const bentoScript = document.createElement('script');
      bentoScript.id = 'tntt-desktop-bento-script';
      bentoScript.dataset.tnttAsset = '1';
      bentoScript.src = `/desktop-bento.js${versionSuffix}`;
      bentoScript.onerror = (err) => {
        console.error('Failed to load Desktop Bento script:', err);
      };
      document.body.appendChild(bentoScript);
    };

    const injectEngineScript = () => {
      if (
        !win.__tnttUiEngineScriptInjected &&
        !document.getElementById('tntt-ui-engine-script')
      ) {
        win.__tnttUiEngineScriptInjected = true;
        const engineScript = document.createElement('script');
        engineScript.id = 'tntt-ui-engine-script';
        engineScript.dataset.tnttAsset = '1';
        engineScript.src = `/tntt-ui-engine.js${versionSuffix}`;
        engineScript.onerror = (err) => {
          console.error('Failed to load TNTT UI engine script:', err);
        };
        document.body.appendChild(engineScript);
      }
      injectDesktopBentoScript();
    };

    if (
      !win.__tnttUiTextsScriptInjected &&
      !document.getElementById('tntt-ui-texts-script')
    ) {
      win.__tnttUiTextsScriptInjected = true;
      const textsScript = document.createElement('script');
      textsScript.id = 'tntt-ui-texts-script';
      textsScript.dataset.tnttAsset = '1';
      textsScript.src = `/tntt-ui-texts.js${versionSuffix}`;
      textsScript.onload = injectEngineScript;
      textsScript.onerror = (err) => {
        console.error('Failed to load TNTT UI texts script:', err);
        injectEngineScript();
      };
      document.body.appendChild(textsScript);
    } else if (win.TNTT_UI_CONFIG) {
      injectEngineScript();
    }

    // 2B. Nạp script lõi bmbs-app.js đúng 1 lần
    const existingScript =
      document.getElementById(BMBS_SCRIPT_ID) ||
      document.querySelector('script[data-bmbs-app="1"]');

    if (win.__bmbsAppScriptInjected || existingScript) {
      return;
    }

    win.__bmbsAppScriptInjected = true;

    const script = document.createElement('script');
    script.id = BMBS_SCRIPT_ID;
    script.dataset.bmbsApp = '1';
    script.src = `/bmbs-app.js${versionSuffix}`;
    script.onload = () => {
      win.__bmbsAppScriptLoaded = true;
      if (typeof win.onload === 'function' && !win.__bmbsOnloadRan) {
        win.__bmbsOnloadRan = true;
        win.onload();
      }
      const loadV4Features = () => {
        if (!win.__bmbsV4ScriptInjected && !document.getElementById('bmbs-v4-features-script')) {
          win.__bmbsV4ScriptInjected = true;
          const v4Script = document.createElement('script');
          v4Script.id = 'bmbs-v4-features-script';
          v4Script.dataset.bmbsV4 = '1';
          v4Script.src = `/bmbs-v4-features.js${versionSuffix}`;
          v4Script.onload = () => {
            if (win.BMBS_V4 && typeof win.BMBS_V4.init === 'function') {
              win.BMBS_V4.init();
            }
            if (win.TNTT_UI_ENGINE && typeof win.TNTT_UI_ENGINE.reapply === 'function') {
              win.TNTT_UI_ENGINE.reapply();
            }
            if (win.TNTT_DESKTOP_BENTO && typeof win.TNTT_DESKTOP_BENTO.reapply === 'function') {
              win.TNTT_DESKTOP_BENTO.reapply();
            }
          };
          v4Script.onerror = (err) => {
            console.error('Failed to load BMBS v4 features script:', err);
          };
          document.body.appendChild(v4Script);
        } else if (win.BMBS_V4 && typeof win.BMBS_V4.init === 'function') {
          win.BMBS_V4.init();
          if (win.TNTT_DESKTOP_BENTO && typeof win.TNTT_DESKTOP_BENTO.reapply === 'function') {
            win.TNTT_DESKTOP_BENTO.reapply();
          }
        }
      };

      if (!win.__bmbsV4DocsScriptInjected && !document.getElementById('bmbs-v4-docs-script')) {
        win.__bmbsV4DocsScriptInjected = true;
        const docsScript = document.createElement('script');
        docsScript.id = 'bmbs-v4-docs-script';
        docsScript.dataset.bmbsV4Docs = '1';
        docsScript.src = `/bmbs-v4-docs.js${versionSuffix}`;
        docsScript.onload = loadV4Features;
        docsScript.onerror = (err) => {
          console.error('Failed to load BMBS v4 docs script:', err);
          loadV4Features();
        };
        document.body.appendChild(docsScript);
      } else {
        loadV4Features();
      }
      if (win.TNTT_UI_ENGINE && typeof win.TNTT_UI_ENGINE.reapply === 'function') {
        win.TNTT_UI_ENGINE.reapply();
      }
      if (win.TNTT_DESKTOP_BENTO && typeof win.TNTT_DESKTOP_BENTO.reapply === 'function') {
        win.TNTT_DESKTOP_BENTO.reapply();
      }
    };
    script.onerror = (err) => {
      console.error('Failed to load BMBS script:', err);
    };
    document.body.appendChild(script);
  }, [htmlContent]);

  if (!htmlContent) {
    return (
      <div className="min-h-[100dvh] bg-[#F5F6F8] flex items-center justify-center">
        <div className="bg-white px-5 py-3.5 rounded-full shadow-[0_8px_24px_rgba(15,23,42,0.06)] flex items-center gap-3 border border-slate-900/5">
          <div className="spinner"></div>
          <span className="text-xs font-bold text-slate-800">Đang khởi động Hệ thống BMBS...</span>
        </div>
      </div>
    );
  }

  return <div dangerouslySetInnerHTML={{ __html: htmlContent }} />;
}
