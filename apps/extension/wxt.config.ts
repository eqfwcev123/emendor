import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "wxt";

const extensionKey =
  "MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEA6qiMu1T9cqZyq8KgjsiDCgAxr59TjIc7U5g1Pwqm17oHVEGFLOEIZ1g+M5N40Njoz5bvfNLF57Vi0JRpi04Ho/kSJoMW4Z69siLePkf9vcsoz89+b/kIkfG9H+Te+xTWhH80vTYJkYR+76LU61B6NfuMca/11oD/oTkxnkQpX+YgfyesH6xkLbb6BTD0flHLP+t0PT2cJ3K+cB1a1x6MJ3psuS3sQq5EOygMuurKeFn4vu3WVHJptKeH01qnPhxs2TyKEUyk6VvKDa7WwXA95FKuU4OSfb+1yrn4xePzcDpKEPaf+B6AS7G3XvrHlIiSxaFK5JwtUdjIQmFq//UDywIDAQAB";

// The overlay harness is a development-only page. It is left out of every build
// unless asked for, so it can never reach the Web Store listing:
//   EMENDOR_HARNESS=1 pnpm dev:extension   → chrome-extension://<id>/harness.html
const SHIPPED = ["background", "content", "popup"];

export default defineConfig({
  modules: ["@wxt-dev/module-react"],
  filterEntrypoints: process.env.EMENDOR_HARNESS === "1" ? undefined : SHIPPED,
  // A fixed port of its own, so another project's server on 3000 can't take
  // the dev server's live-reload connection.
  dev: {
    server: { port: 3130 },
  },
  webExt: {
    // A real page to try a capture on. The web app on :3001 is only needed for
    // sign-in and magic links, which are off (HOSTING_ENABLED).
    startUrls: ["https://en.wikipedia.org/wiki/Screenshot"],
  },
  vite: () => ({
    plugins: [tailwindcss()],
  }),
  // `key` pins the extension ID for local `wxt` dev. The Chrome Web Store
  // rejects any package whose manifest contains it, so production builds omit it.
  manifest: ({ command }) => ({
    name: "Emendor",
    // Also the store summary (132 characters max); see docs/store/listing.md.
    description:
      "Capture any part of a web page as an image and clean text for your AI chat, with emails, phone numbers and API keys blacked out.",
    ...(command === "serve" ? { key: extensionKey } : {}),
    // Add "identity" back when sign-in returns (HOSTING_ENABLED in packages/shared):
    // lib/session.ts uses it for the sign-in window.
    permissions: ["activeTab", "scripting", "storage", "tabs"],
    host_permissions: ["<all_urls>"],
    commands: {
      "toggle-overlay": {
        suggested_key: {
          default: "Ctrl+Shift+X",
          mac: "Command+Shift+X",
        },
        description: "Frame a region",
      },
    },
    icons: {
      16: "/icon/16.png",
      32: "/icon/32.png",
      48: "/icon/48.png",
      128: "/icon/128.png",
    },
  }),
});
