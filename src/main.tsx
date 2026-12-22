import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import { supabase } from "./lib/supabase";
import "./styles.css";
import "./components/recipes.css";
import "./components/community.css";
import "./components/access-gate.css";

type GzInstallPrompt = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
};

declare global {
  interface Window {
    __gzInstallPrompt?: GzInstallPrompt;
  }
}


function getInstallPlatform(): "android" | "ios" | "windows" | "macos" | "linux" | "other" {
  const ua = navigator.userAgent || "";
  if (/android/i.test(ua)) return "android";
  if (/iPhone|iPad|iPod/i.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)) return "ios";
  if (/Windows/i.test(ua)) return "windows";
  if (/Macintosh|Mac OS X/i.test(ua)) return "macos";
  if (/Linux/i.test(ua)) return "linux";
  return "other";
}

async function registerConfirmedInstallation(source: "appinstalled_event" | "standalone_launch" | "ios_standalone") {
  if (!supabase) return;
  try {
    const storageKey = "gz:confirmed-installation-id";
    let installationId = localStorage.getItem(storageKey);
    if (!installationId) {
      installationId = crypto.randomUUID();
      localStorage.setItem(storageKey, installationId);
    }
    const { error } = await supabase.rpc("register_app_installation", {
      p_installation_id: installationId,
      p_platform: getInstallPlatform(),
      p_source: source,
    });
    if (error) console.warn("GlútenLac: não foi possível registrar a instalação confirmada.", error.message);
  } catch (error) {
    console.warn("GlútenLac: falha ao registrar instalação.", error);
  }
}

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);

// Capture the browser's native install prompt once, at app startup. This lets
// the visible "Baixar app" link trigger installation without an extra page.
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (event: Event) => {
    event.preventDefault();
    window.__gzInstallPrompt = event as GzInstallPrompt;
    window.dispatchEvent(new Event("gz:install-prompt-available"));
  });

  window.addEventListener("appinstalled", () => {
    window.__gzInstallPrompt = undefined;
    void registerConfirmedInstallation("appinstalled_event");
    window.dispatchEvent(new Event("gz:app-installed"));
  });

  document.addEventListener("click", (event: MouseEvent) => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    const link = target.closest<HTMLAnchorElement>('a[href="/?baixar=1"]');
    if (!link) return;

    event.preventDefault();
    const prompt = window.__gzInstallPrompt;
    if (!prompt) {
      const installed = window.matchMedia("(display-mode: standalone)").matches ||
        (navigator as Navigator & { standalone?: boolean }).standalone === true;
      if (installed) {
        window.alert("O GlútenLac já está instalado neste dispositivo.");
      } else if (/iPhone|iPad|iPod/i.test(navigator.userAgent)) {
        window.alert("Para instalar no iPhone, abra este site no Safari e use Compartilhar > Adicionar à Tela de Início. O iOS não permite que sites iniciem a instalação diretamente.");
      } else {
        window.alert("A instalação direta não está disponível neste navegador agora. Abra o GlútenLac no Chrome ou Edge atualizado e tente novamente.");
      }
      return;
    }

    window.__gzInstallPrompt = undefined;
    void (async () => {
      try {
        await prompt.prompt();
        const choice = await prompt.userChoice;
        if (choice.outcome === "accepted") {
          window.dispatchEvent(new Event("gz:install-accepted"));
        }
      } catch (error) {
        console.warn("GlútenLac: não foi possível abrir a instalação.", error);
        window.alert("O navegador não conseguiu iniciar a instalação. Tente novamente.");
      }
    })();
  });
}

if (typeof window !== "undefined") {
  const standalone = window.matchMedia("(display-mode: standalone)").matches;
  const iosStandalone = (navigator as Navigator & { standalone?: boolean }).standalone === true;
  if (iosStandalone) void registerConfirmedInstallation("ios_standalone");
  else if (standalone) void registerConfirmedInstallation("standalone_launch");
}

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    const hadController = Boolean(navigator.serviceWorker.controller);
    if (hadController) {
      navigator.serviceWorker.addEventListener("controllerchange", () => {
        window.location.reload();
      }, { once: true });
    }
    navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" })
      .then(registration => registration.update())
      .catch((error: unknown) => {
        console.error("Service worker registration/update failed:", error);
      });
  });
}
