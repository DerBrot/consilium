import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { z } from "zod";
import { App } from "./App.js";
import "./styles.css";

// Zod probes for `eval` support, which the strict Content-Security-Policy blocks.
z.config({ jitless: true });

const root = document.getElementById("root");
if (!root) throw new Error("Root element missing");

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
