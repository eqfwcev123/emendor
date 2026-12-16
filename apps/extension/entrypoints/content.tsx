import "@fontsource/inter/400.css";
import "@fontsource/inter/500.css";
import "@fontsource/inter/600.css";
import "@fontsource/jetbrains-mono/400.css";
import "@fontsource/jetbrains-mono/500.css";
import { createRoot, type Root } from "react-dom/client";
import { browser } from "wxt/browser";
import { createShadowRootUi } from "wxt/utils/content-script-ui/shadow-root";
import { App } from "../components/App";
import "../styles/overlay.css";

const CONTENT_FLAG = "__emendorContent";

export default defineContentScript({
  matches: ["http://*/*", "https://*/*"],
  cssInjectionMode: "ui",
  async main(ctx) {
    const marker = globalThis as typeof globalThis & { [CONTENT_FLAG]?: boolean };
    if (marker[CONTENT_FLAG]) return;
    marker[CONTENT_FLAG] = true;

    let open = false;
    let ui: Awaited<ReturnType<typeof createShadowRootUi>> | null = null;
    let lastToggle = 0;

    function requestToggle() {
      const now = Date.now();
      if (now - lastToggle < 400) return;
      lastToggle = now;
      void openOverlay();
    }

    async function close() {
      ui?.remove();
      ui = null;
      open = false;
    }

    async function openOverlay() {
      if (open) {
        await close();
        return;
      }
      ui = await createShadowRootUi(ctx, {
        name: "emendor-ui",
        position: "overlay",
        anchor: "body",
        onMount(container) {
          const root = createRoot(container);
          root.render(<App onClose={() => void close()} />);
          return root;
        },
        onRemove(root) {
          (root as Root | undefined)?.unmount();
        },
      });
      ui.mount();
      open = true;
    }

    window.addEventListener(
      "keydown",
      (event) => {
        if (event.repeat || event.code !== "KeyX") return;
        if (!(event.ctrlKey || event.metaKey) || !event.shiftKey || event.altKey) return;
        event.preventDefault();
        event.stopPropagation();
        requestToggle();
      },
      true,
    );

    browser.runtime.onMessage.addListener((message) => {
      if (message?.type === "toggle-overlay") requestToggle();
    });

    ctx.onInvalidated(() => {
      marker[CONTENT_FLAG] = false;
      void close();
    });
  },
});
