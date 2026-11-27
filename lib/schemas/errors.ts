// specs/12 §6 — error codes, retryability and category.
import { z } from "zod";
import { ErrorCode } from "./enums";
import { Text200 } from "./primitives";

export const ErrorCategory = z.enum(["retryable", "terminal", "needs_human"]);
export const AppError = z.strictObject({ code: ErrorCode, message: Text200, retryable: z.boolean(), category: ErrorCategory });
export type AppError = z.infer<typeof AppError>;
export type ErrorCategory = z.infer<typeof ErrorCategory>;
type Code = z.infer<typeof ErrorCode>;

export const ERROR_META: Record<Code, { retryable: boolean; category: ErrorCategory; message: string }> = {
  BAD_REQUEST: { retryable: false, category: "terminal", message: "The request was malformed or too large." },
  NOT_FOUND: { retryable: false, category: "terminal", message: "That item does not exist." },
  NO_ACCESS: { retryable: false, category: "needs_human", message: "Enter the access code to start live runs." },
  LIVE_DISABLED: { retryable: false, category: "terminal", message: "Live runs are not configured on this deployment." },
  RUN_LIMIT: { retryable: false, category: "needs_human", message: "Today's live-run limit has been reached." },
  RATE_LIMITED: { retryable: true, category: "retryable", message: "Too many requests. Try again shortly." },
  RUN_CAP: { retryable: false, category: "terminal", message: "This run reached its model-call cap." },
  LLM_AUTH: { retryable: false, category: "terminal", message: "The model gateway rejected the key." },
  LLM_BUDGET: { retryable: false, category: "terminal", message: "The model budget for this key is used up." },
  LLM_MODEL: { retryable: false, category: "terminal", message: "The model gateway does not offer the configured model." },
  LLM_RATE_LIMIT: { retryable: true, category: "retryable", message: "The model gateway is busy. Retry this step." },
  LLM_UNAVAILABLE: { retryable: true, category: "retryable", message: "The model gateway did not respond. Retry this step." },
  STEP_TIMEOUT: { retryable: true, category: "retryable", message: "The step took too long. Retry this step." },
  OUTPUT_INVALID: { retryable: true, category: "retryable", message: "The agent's output failed validation. Retry this step." },
  TOOL_CAP: { retryable: true, category: "retryable", message: "The agent used too many tool calls. Retry this step." },
  INTERRUPTED: { retryable: true, category: "retryable", message: "The step was interrupted. Retry this step." },
  CANCELLED: { retryable: true, category: "retryable", message: "The run was cancelled." },
  INTERNAL: { retryable: true, category: "retryable", message: "Something went wrong. Retry this step." },
};

export function appError(code: Code, message?: string): AppError {
  const meta = ERROR_META[code];
  return { code, message: (message ?? meta.message).slice(0, 200), retryable: meta.retryable, category: meta.category };
}
