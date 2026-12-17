import { defineConfig, type Plugin } from "vitest/config";
import react from "@vitejs/plugin-react";

/**
 * Strict Content-Security-Policy for production builds. Not applied in dev, where Vite's
 * hot reload needs inline scripts. Servers should also send this as an HTTP header.
 */
const CSP = [
  "default-src 'self'",
  "img-src 'self' blob: data:",
  "style-src 'self' 'unsafe-inline'",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join("; ");

function contentSecurityPolicy(): Plugin {
  return {
    name: "consilium-csp",
    apply: "build",
    transformIndexHtml: () => [
      {
        tag: "meta",
        attrs: { "http-equiv": "Content-Security-Policy", content: CSP },
        injectTo: "head-prepend",
      },
    ],
  };
}

/**
 * Keeps the browser's Host header so the server's same-origin check (Origin vs. Host) passes,
 * just like a reverse proxy such as Caddy does in production.
 */
const API_PROXY = { "/api": { target: "http://127.0.0.1:3000", changeOrigin: false } };

export default defineConfig({
  plugins: [react(), contentSecurityPolicy()],
  // Both the dev server and `vite preview` forward API calls to the Consilium server.
  server: { proxy: API_PROXY },
  preview: { proxy: API_PROXY },
  test: {
    environment: "jsdom",
  },
});
