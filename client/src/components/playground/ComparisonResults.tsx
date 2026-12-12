import { FiAlertCircle, FiCheck } from "react-icons/fi";
import type { PlaygroundComparison } from "../../types/prompt";

interface ComparisonResultsProps {
  comparison: PlaygroundComparison;
}

const providerLabel = (provider: "google-gemini" | "ollama") =>
  provider === "google-gemini" ? "Google Gemini" : "Ollama";

const statusLabel = {
  completed: "Completed",
  partial: "Partial success",
  failed: "Failed",
} as const;

const formatDuration = (durationMs: number) =>
  durationMs >= 1000
    ? `${(durationMs / 1000).toFixed(durationMs >= 10000 ? 0 : 1)} s`
    : `${durationMs} ms`;

export default function ComparisonResults({
  comparison,
}: ComparisonResultsProps) {
  return (
    <div className="space-y-4" role="status" aria-live="polite">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-200">
          Comparison results
        </h3>
        <span
          className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
            comparison.status === "completed"
              ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300"
              : comparison.status === "partial"
                ? "bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-200"
                : "bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300"
          }`}
        >
          {statusLabel[comparison.status]}
        </span>
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        {comparison.results.map((result) => (
          <article
            key={`${result.provider}:${result.model}`}
            className="min-w-0 rounded-xl border border-slate-200 bg-slate-50/60 p-3 dark:border-slate-700 dark:bg-slate-950/40"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h4 className="truncate text-sm font-semibold text-slate-800 dark:text-slate-200">
                  {providerLabel(result.provider)}
                </h4>
                <p className="mt-0.5 break-words text-xs text-slate-500 dark:text-slate-400">
                  {result.model}
                </p>
              </div>
              <span
                className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-1 text-[11px] font-semibold ${
                  result.status === "completed"
                    ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300"
                    : "bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300"
                }`}
              >
                {result.status === "completed" ? (
                  <FiCheck />
                ) : (
                  <FiAlertCircle />
                )}
                {result.status === "completed" ? "Succeeded" : "Failed"}
              </span>
            </div>
            <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
              Duration: {formatDuration(result.durationMs)}
            </p>
            {result.usage && (
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Usage
                {result.usage.inputTokens !== undefined
                  ? ` · ${result.usage.inputTokens.toLocaleString()} input`
                  : ""}
                {result.usage.outputTokens !== undefined
                  ? ` · ${result.usage.outputTokens.toLocaleString()} output`
                  : ""}
                {result.usage.totalTokens !== undefined
                  ? ` · ${result.usage.totalTokens.toLocaleString()} total`
                  : ""}
              </p>
            )}
            {result.status === "failed" ? (
              <p role="alert" className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950/40 dark:text-red-300">
                {result.message || "The model could not complete this response."}
              </p>
            ) : (
              <pre className="mt-3 max-h-72 overflow-auto whitespace-pre-wrap break-words rounded-lg bg-white p-3 text-sm leading-6 text-slate-700 dark:bg-slate-900 dark:text-slate-300">
                {result.response || "(empty response)"}
              </pre>
            )}
          </article>
        ))}
      </div>
    </div>
  );
}
