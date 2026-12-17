import { z } from "zod";

// Zod probes for `eval` support when schemas are created, which the strict
// Content-Security-Policy blocks and reports. This module is imported before anything that
// defines schemas, so the probe never runs.
z.config({ jitless: true });
