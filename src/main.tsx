import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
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
    window.dispatchEvent(new Event("gz:app-installed"));
  });

  document.addEventListener("click", (event: MouseEvent) => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    const link = target.closest<HTMLAnchorElement>('a[href="/?baixar=1"]');
    if (!link) return;

    const prompt = window.__gzInstallPrompt;
    if (!prompt) return; // Keep the existing guide as a cross-browser fallback.

    event.preventDefault();
    window.__gzInstallPrompt = undefined;
    void (async () => {
      try {
        await prompt.prompt();
        const choice = await prompt.userChoice;
        if (choice.outcome === "dismissed") {
          // The browser may offer the prompt again after a later visit.
          window.__gzInstallPrompt = undefined;
        }
      } catch (error) {
        console.warn("Glúten Zero: não foi possível abrir a instalação.", error);
      }
    })();
  });
}

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch((error: unknown) => {
      console.error("Service worker registration failed:", error);
    });
  });
}
