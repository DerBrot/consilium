import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { z } from "zod";
import { App } from "./App.js";
import { applyTheme, readPreference, resolveTheme, ThemeProvider } from "./theme.js";
import "./styles.css";

// Zod probes for `eval` support, which the strict Content-Security-Policy blocks.
z.config({ jitless: true });

// Set the theme before the first paint so there is no flash of the wrong colours.
applyTheme(resolveTheme(readPreference()));

const root = document.getElementById("root");
if (!root) throw new Error("Root element missing");

createRoot(root).render(
  <StrictMode>
    <ThemeProvider>
      <App />
    </ThemeProvider>
  </StrictMode>,
);
