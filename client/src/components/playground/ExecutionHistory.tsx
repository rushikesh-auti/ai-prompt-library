import { useEffect, useState } from "react";
import {
  FiChevronLeft,
  FiChevronRight,
  FiEye,
  FiLoader,
  FiRefreshCw,
  FiTrash2,
} from "react-icons/fi";
import {
  deletePlaygroundExecution,
  getPlaygroundExecution,
  getPlaygroundExecutions,
  retryPlaygroundExecution,
} from "../../services/playgroundApi";
import ComparisonResults from "./ComparisonResults";
import type {
  AIProvider,
  PlaygroundExecution,
  PlaygroundExecutionPage,
  PlaygroundExecutionQuery,
  PlaygroundExecutionStatus,
} from "../../types/prompt";

interface ExecutionHistoryProps {
  refreshKey: number;
  onExecutionRetried: (execution: PlaygroundExecution) => void;
}

interface ExecutionFilters {
  search: string;
  provider: AIProvider | "";
  model: string;
  status: PlaygroundExecutionStatus | "";
  dateFrom: string;
  dateTo: string;
}

const EMPTY_PAGE: PlaygroundExecutionPage = {
  executions: [],
  total: 0,
  page: 1,
  limit: 20,
  pages: 1,
};

const getErrorMessage = (error: unknown, fallback: string) =>
  error &&
  typeof error === "object" &&
  "response" in error &&
  error.response &&
  typeof error.response === "object" &&
  "data" in error.response &&
  error.response.data &&
  typeof error.response.data === "object" &&
  "message" in error.response.data
    ? String(error.response.data.message)
    : fallback;

const providerLabel = (provider: AIProvider | null) => {
  if (provider === "google-gemini") return "Google Gemini";
  if (provider === "openai") return "OpenAI";
  if (provider === "anthropic") return "Anthropic";
  if (provider === "ollama") return "Ollama";
  return "No provider";
};

const statusLabel: Record<PlaygroundExecutionStatus, string> = {
  succeeded: "Succeeded",
  failed: "Failed",
  unavailable: "Unavailable",
  completed: "Completed",
  partial: "Partial success",
};

const executionQuery = (
  values: {
    search: ExecutionFilters["search"];
    provider: ExecutionFilters["provider"];
    model: ExecutionFilters["model"];
    status: ExecutionFilters["status"];
    dateFrom: ExecutionFilters["dateFrom"];
    dateTo: ExecutionFilters["dateTo"];
  },
  page: number,
): PlaygroundExecutionQuery => ({
  page,
  limit: 20,
  ...(values.search.trim() ? { search: values.search.trim() } : {}),
  ...(values.provider
    ? { provider: values.provider }
    : {}),
  ...(values.model.trim() ? { model: values.model.trim() } : {}),
  ...(values.status
    ? { status: values.status }
    : {}),
  ...(values.dateFrom ? { dateFrom: values.dateFrom } : {}),
  ...(values.dateTo ? { dateTo: values.dateTo } : {}),
});

export default function ExecutionHistory({
  refreshKey,
  onExecutionRetried,
}: ExecutionHistoryProps) {
  const [filters, setFilters] = useState<ExecutionFilters>({
    search: "",
    provider: "",
    model: "",
    status: "",
    dateFrom: "",
    dateTo: "",
  });
  const [page, setPage] = useState(1);
  const [history, setHistory] = useState(EMPTY_PAGE);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<PlaygroundExecution | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [retryingId, setRetryingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const toggleDetails = (id: string) => {
    if (selectedId === id) {
      setSelectedId(null);
      setDetailLoading(false);
      return;
    }
    setDetail(null);
    setDetailError(null);
    setDetailLoading(true);
    setSelectedId(id);
  };

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      setLoading(true);
      setError(null);
      getPlaygroundExecutions(executionQuery(filters, page))
        .then((result) => {
          if (!active) return;
          setHistory(result);
          if (result.page !== page) setPage(result.page);
        })
        .catch((requestError: unknown) => {
          if (active) {
            setError(
              getErrorMessage(
                requestError,
                "Unable to load your execution history.",
              ),
            );
          }
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }, 200);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [filters, page, refreshKey, reloadKey]);

  useEffect(() => {
    if (!selectedId) return;
    let active = true;
    getPlaygroundExecution(selectedId)
      .then((execution) => {
        if (active) setDetail(execution);
      })
      .catch((requestError: unknown) => {
        if (active) {
          setDetailError(
            getErrorMessage(
              requestError,
              "Unable to load this execution's details.",
            ),
          );
        }
      })
      .finally(() => {
        if (active) setDetailLoading(false);
      });

    return () => {
      active = false;
    };
  }, [selectedId]);

  const updateFilter = <K extends keyof ExecutionFilters,>(
    key: K,
    value: ExecutionFilters[K],
  ) => {
    setFilters((current) => ({ ...current, [key]: value }));
    setPage(1);
  };

  const retry = async (id: string) => {
    setRetryingId(id);
    setError(null);
    try {
      const execution = await retryPlaygroundExecution(id);
      onExecutionRetried(execution);
      setReloadKey((current) => current + 1);
    } catch (requestError: unknown) {
      setError(
        getErrorMessage(requestError, "Unable to retry this execution."),
      );
    } finally {
      setRetryingId(null);
    }
  };

  const remove = async (id: string) => {
    setDeletingId(id);
    setError(null);
    try {
      await deletePlaygroundExecution(id);
      if (selectedId === id) setSelectedId(null);
      setDeletingId(null);
      setReloadKey((current) => current + 1);
    } catch (requestError: unknown) {
      setError(
        getErrorMessage(requestError, "Unable to delete this execution."),
      );
      setDeletingId(null);
    }
  };

  return (
    <section
      aria-labelledby="execution-history-heading"
      className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2
            id="execution-history-heading"
            className="text-base font-semibold text-slate-900 dark:text-white"
          >
            Execution history
          </h2>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Your saved prompt runs, including their input and output snapshots.
          </p>
        </div>
        <span className="text-xs text-slate-500 dark:text-slate-400">
          {history.total} record{history.total === 1 ? "" : "s"}
        </span>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
          Search history
          <input
            type="search"
            value={filters.search}
            onChange={(event) => updateFilter("search", event.target.value)}
            placeholder="Prompt, input, or response"
            aria-label="Search execution history"
            className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
          />
        </label>
        <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
          Provider
          <select
            value={filters.provider}
            onChange={(event) => {
              const value = event.target.value;
              updateFilter(
                "provider",
                value === "google-gemini" ||
                  value === "openai" ||
                  value === "anthropic" ||
                  value === "ollama"
                  ? value
                  : "",
              );
            }}
            aria-label="Filter by provider"
            className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
          >
            <option value="">All providers</option>
            <option value="google-gemini">Google Gemini</option>
            <option value="openai">OpenAI</option>
            <option value="anthropic">Anthropic</option>
            <option value="ollama">Ollama</option>
          </select>
        </label>
        <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
          Exact model
          <input
            value={filters.model}
            onChange={(event) => updateFilter("model", event.target.value)}
            aria-label="Filter by model"
            placeholder="Model name"
            className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
          />
        </label>
        <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
          Status
          <select
            value={filters.status}
            onChange={(event) => {
              const value = event.target.value;
              updateFilter(
                "status",
                value === "succeeded" ||
                  value === "failed" ||
                  value === "unavailable" ||
                  value === "completed" ||
                  value === "partial"
                  ? value
                  : "",
              );
            }}
            aria-label="Filter by status"
            className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
          >
            <option value="">All statuses</option>
            <option value="succeeded">Succeeded</option>
            <option value="failed">Failed</option>
            <option value="unavailable">Unavailable</option>
            <option value="completed">Completed</option>
            <option value="partial">Partial success</option>
          </select>
        </label>
        <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
          From date
          <input
            type="date"
            value={filters.dateFrom}
            onChange={(event) => updateFilter("dateFrom", event.target.value)}
            aria-label="Filter from date"
            className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
          />
        </label>
        <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
          To date
          <input
            type="date"
            value={filters.dateTo}
            onChange={(event) => updateFilter("dateTo", event.target.value)}
            aria-label="Filter to date"
            className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
          />
        </label>
      </div>

      {error && (
        <p role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950/40 dark:text-red-300">
          {error}
        </p>
      )}

      {loading ? (
        <div role="status" className="mt-5 flex items-center gap-2 text-sm text-slate-500">
          <FiLoader className="animate-spin" /> Loading execution history…
        </div>
      ) : history.executions.length === 0 ? (
        <p className="mt-5 rounded-xl border border-dashed border-slate-200 px-4 py-8 text-center text-sm text-slate-500 dark:border-slate-700">
          No executions match these filters.
        </p>
      ) : (
        <ul className="mt-4 space-y-3">
          {history.executions.map((execution) => (
            <li
              key={execution._id}
              className="rounded-xl border border-slate-200 p-3 dark:border-slate-700"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                    {execution.promptTitle}
                  </h3>
                  {execution.recordType === "comparison" ? (
                    <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      <p>
                        Comparison · {statusLabel[execution.status]} ·{" "}
                        {execution.results?.length ?? 0} model
                        {(execution.results?.length ?? 0) === 1 ? "" : "s"}
                      </p>
                      {execution.results && execution.results.length > 0 && (
                        <p className="mt-1 break-words">
                          {execution.results
                            .map(
                              (result) =>
                                `${providerLabel(result.provider)} ${result.model} · ${result.durationMs} ms`,
                            )
                            .join(" | ")}
                        </p>
                      )}
                    </div>
                  ) : (
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      {providerLabel(execution.provider ?? null)} ·{" "}
                      {execution.model || "Model not specified"} ·{" "}
                      {statusLabel[execution.status]}
                    </p>
                  )}
                  <p className="mt-1 text-xs text-slate-400">
                    {new Date(execution.createdAt).toLocaleString()}
                    {execution.sourceVersion
                      ? ` · source version ${execution.sourceVersion}`
                      : ""}
                  </p>
                  {execution.message && (
                    <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                      {execution.message}
                    </p>
                  )}
                </div>
                <div className="flex shrink-0 flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => toggleDetails(execution._id)}
                    aria-expanded={selectedId === execution._id}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <FiEye size={14} />{" "}
                    {selectedId === execution._id ? "Hide details" : "Details"}
                  </button>
                  <button
                    type="button"
                    onClick={() => void retry(execution._id)}
                    disabled={retryingId === execution._id}
                    className="inline-flex items-center gap-1 rounded-lg border border-violet-200 px-2.5 py-1.5 text-xs font-medium text-violet-700 hover:bg-violet-50 disabled:opacity-50 dark:border-violet-900 dark:text-violet-300"
                  >
                    <FiRefreshCw
                      size={14}
                      className={
                        retryingId === execution._id ? "animate-spin" : ""
                      }
                    />
                    {retryingId === execution._id ? "Retrying…" : "Retry"}
                  </button>
                  {deletingId === execution._id ? (
                    <span className="inline-flex items-center gap-1">
                      <span className="text-xs text-slate-500">Delete?</span>
                      <button
                        type="button"
                        onClick={() => void remove(execution._id)}
                        className="rounded-lg bg-red-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-red-700"
                      >
                        Confirm
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeletingId(null)}
                        className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs dark:border-slate-700"
                      >
                        Cancel
                      </button>
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setDeletingId(execution._id)}
                      aria-label={`Delete ${execution.promptTitle}`}
                      className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 dark:border-red-900 dark:text-red-300"
                    >
                      <FiTrash2 size={14} /> Delete
                    </button>
                  )}
                </div>
              </div>

              {selectedId === execution._id && (
                <div className="mt-3 border-t border-slate-100 pt-3 dark:border-slate-800">
                  {detailLoading ? (
                    <p role="status" className="text-xs text-slate-500">
                      Loading execution details…
                    </p>
                  ) : detailError ? (
                    <p role="alert" className="text-xs text-red-700">
                      {detailError}
                    </p>
                  ) : detail?.recordType === "comparison" ? (
                    <div className="space-y-3 text-xs">
                      <DetailField
                        label="Resolved prompt"
                        value={detail.resolvedPrompt}
                      />
                      <DetailField
                        label="Input"
                        value={detail.input || "(empty)"}
                      />
                      <p className="text-slate-500 dark:text-slate-400">
                        Variable values: {JSON.stringify(detail.variableValues)}
                      </p>
                      <ComparisonResults comparison={detail} />
                    </div>
                  ) : detail ? (
                    <div className="space-y-3 text-xs">
                      <p className="text-slate-500 dark:text-slate-400">
                        {statusLabel[detail.status]} ·{" "}
                        {providerLabel(detail.provider ?? null)} ·{" "}
                        {detail.model || "Model not specified"} · temperature{" "}
                        {detail.temperature ?? "not specified"}
                      </p>
                      <DetailField label="Resolved prompt" value={detail.resolvedPrompt} />
                      <DetailField label="Input" value={detail.input || "(empty)"} />
                      <DetailField
                        label="Response"
                        value={detail.response || "(empty)"}
                      />
                      {detail.message && (
                        <DetailField label="Provider message" value={detail.message} />
                      )}
                      <p className="text-slate-500 dark:text-slate-400">
                        Variable values: {JSON.stringify(detail.variableValues)}
                      </p>
                      {detail.usage && (
                        <p className="text-slate-500 dark:text-slate-400">
                          Usage: {JSON.stringify(detail.usage)}
                        </p>
                      )}
                    </div>
                  ) : null}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 dark:border-slate-800">
        <span className="text-xs text-slate-500">
          Page {history.page} of {history.pages}
        </span>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setPage(history.page - 1)}
            disabled={loading || history.page <= 1}
            aria-label="Previous history page"
            className="rounded-lg border border-slate-200 p-2 text-slate-600 disabled:opacity-40 dark:border-slate-700 dark:text-slate-300"
          >
            <FiChevronLeft size={16} />
          </button>
          <button
            type="button"
            onClick={() => setPage(history.page + 1)}
            disabled={loading || history.page >= history.pages}
            aria-label="Next history page"
            className="rounded-lg border border-slate-200 p-2 text-slate-600 disabled:opacity-40 dark:border-slate-700 dark:text-slate-300"
          >
            <FiChevronRight size={16} />
          </button>
        </div>
      </div>
    </section>
  );
}

function DetailField({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="font-semibold text-slate-700 dark:text-slate-200">
        {label}
      </p>
      <pre className="mt-1 max-h-72 overflow-auto whitespace-pre-wrap break-words rounded-lg bg-slate-50 p-3 leading-5 text-slate-600 dark:bg-slate-950 dark:text-slate-300">
        {value}
      </pre>
    </div>
  );
}
