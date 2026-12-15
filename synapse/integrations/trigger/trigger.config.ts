import { defineConfig } from "@trigger.dev/sdk";

// Set TRIGGER_PROJECT_REF (proj_...) in your shell or .env; it is not a secret.
export default defineConfig({
  project: process.env.TRIGGER_PROJECT_REF ?? "proj_opucocqqmlwknkxbcaiz",
  dirs: ["./src/trigger"],
  maxDuration: 60,
  retries: {
    enabledInDev: true,
    default: { maxAttempts: 3, minTimeoutInMs: 1000, maxTimeoutInMs: 10000, factor: 2 },
  },
});
