import { logger, metadata, task } from "@trigger.dev/sdk";
import { analyse } from "./analyse.js";

// Triggered by the n8n workflow "SYNAPSE · QNX run reports" when a QNX run misses deadlines.
// Heavier, retryable analysis runs here, off the real-time target.
export const synapseDeadlineMiss = task({
  id: "synapse-deadline-miss",
  retry: { maxAttempts: 3 },
  run: async (payload: { summary?: string; report: Parameters<typeof analyse>[0] }) => {
    if (!payload?.report?.nodes?.length) throw new Error("Payload has no QNX report");
    logger.info("QNX run received", { build: payload.report.build, os: payload.report.os, summary: payload.summary });
    const result = analyse(payload.report);
    for (const f of result.findings) {
      logger.warn(`${f.name} (${f.node}) missed ${f.misses}/${f.jobs} deadlines`, {
        concentrated_at_ms: f.concentrated_at_ms,
        co_released_with: f.co_released_with,
        blocking_send_path: f.blocking_send_path,
      });
      logger.info(f.recommendation);
    }
    metadata.set("verdict", result.verdict).set("findings", result.findings.length);
    return result;
  },
});
