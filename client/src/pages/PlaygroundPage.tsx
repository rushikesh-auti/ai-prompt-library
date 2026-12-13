import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  FiAlertCircle,
  FiCheck,
  FiLoader,
  FiSearch,
  FiZap,
} from "react-icons/fi";
import DashboardLayout from "../components/layout/DashboardLayout";
import ExecutionHistory from "../components/playground/ExecutionHistory";
import ModelCatalogSelector from "../components/playground/ModelCatalogSelector";
import ComparisonResults from "../components/playground/ComparisonResults";
import { useTheme } from "../hooks/useTheme";
import {
  createPlaygroundComparison,
  createPlaygroundExecution,
  type ComparisonModelSelection,
} from "../services/playgroundApi";
import { getPrompts } from "../services/promptApi";
import { getCommunityPrompts } from "../services/communityApi";
import { useAppSelector } from "../store/hooks";
import type { CommunityPrompt } from "../types/community";
import type { AIProvider, PlaygroundExecution, Prompt } from "../types/prompt";
import {
  replaceVariables,
  validateVariableValues,
} from "../utils/promptVariables";

type PromptSource = "personal" | "community";
type SelectablePrompt = Prompt | CommunityPrompt;
type ExecutionMode = "single" | "comparison";

const GEMINI_MODELS = [
  "gemini-3.5-flash-lite",
  "gemini-3.8-flash",
  "gemini-4-hydrogen",
] as const;
const DEFAULT_GEMINI_MODEL = GEMINI_MODELS[0];
const EXECUTION_PROVIDERS = [
  { value: "", label: "Select a provider" },
  { value: "google-gemini", label: "Google Gemini" },
  { value: "ollama", label: "Ollama" },
  { value: "openai", label: "OpenAI (unavailable)" },
  { value: "anthropic", label: "Anthropic (unavailable)" },
] as const;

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

const providerName = (provider: AIProvider | null) => {
  if (provider === "google-gemini") return "Google Gemini";
  if (provider === "openai") return "OpenAI";
  if (provider === "anthropic") return "Anthropic";
  if (provider === "ollama") return "Ollama";
  return "Not specified";
};

const isAIProvider = (value: string): value is AIProvider =>
  value === "google-gemini" ||
  value === "openai" ||
  value === "anthropic" ||
  value === "ollama";

export default function PlaygroundPage() {
  const navigate = useNavigate();
  const { isDark, toggleTheme } = useTheme();
  const { user } = useAppSelector((state) => state.auth);
  const [source, setSource] = useState<PromptSource>("personal");
  const [search, setSearch] = useState("");
  const [prompts, setPrompts] = useState<SelectablePrompt[]>([]);
  const [selectedPrompt, setSelectedPrompt] = useState<SelectablePrompt | null>(
    null,
  );
  const [selectedSource, setSelectedSource] = useState<PromptSource | null>(
    null,
  );
  const [executionProvider, setExecutionProvider] = useState<AIProvider | null>(
    null,
  );
  const [loadingPrompts, setLoadingPrompts] = useState(true);
  const [promptError, setPromptError] = useState<string | null>(null);
  const [variableValues, setVariableValues] = useState<Record<string, string>>(
    {},
  );
  const [input, setInput] = useState("");
  const [selectedModel, setSelectedModel] =
    useState<string>(DEFAULT_GEMINI_MODEL);
  const [executionMode, setExecutionMode] =
    useState<ExecutionMode>("single");
  const [comparisonSelections, setComparisonSelections] = useState<
    ComparisonModelSelection[]
  >([]);
  const [comparison, setComparison] = useState<Extract<
    PlaygroundExecution,
    { recordType: "comparison" }
  > | null>(null);
  const [comparisonRunning, setComparisonRunning] = useState(false);
  const [execution, setExecution] = useState<PlaygroundExecution | null>(null);
  const [historyRefreshKey, setHistoryRefreshKey] = useState(0);
  const [executionError, setExecutionError] = useState<string | null>(null);
  const [running, setRunning] = useState(false);

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      setLoadingPrompts(true);
      setPromptError(null);
      const request =
        source === "personal"
          ? getPrompts({
              all: true,
              ...(search.trim() ? { search: search.trim() } : {}),
            }).then((result) => result.prompts)
          : getCommunityPrompts({
              page: 1,
              limit: 50,
              ...(search.trim() ? { search: search.trim() } : {}),
            }).then((result) => result.prompts);

      request
        .then((items) => {
          if (active) setPrompts(items);
        })
        .catch((error: unknown) => {
          if (active) {
            setPromptError(
              getErrorMessage(
                error,
                "Unable to load prompts for the Playground.",
              ),
            );
          }
        })
        .finally(() => {
          if (active) setLoadingPrompts(false);
        });
    }, 200);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [search, source]);

  const variables = useMemo(
    () => selectedPrompt?.variables ?? [],
    [selectedPrompt],
  );
  const missingVariables = validateVariableValues(variables, variableValues);
  const preview = useMemo(
    () =>
      selectedPrompt
        ? replaceVariables(selectedPrompt.content, variables, variableValues)
        : "",
    [selectedPrompt, variableValues, variables],
  );

  const selectPrompt = (prompt: SelectablePrompt) => {
    setSelectedPrompt(prompt);
    setSelectedSource(source);
    setExecutionProvider(prompt.provider);
    setSelectedModel(
      prompt.provider === "google-gemini" &&
        GEMINI_MODELS.some((model) => model === prompt.model)
        ? prompt.model
        : DEFAULT_GEMINI_MODEL,
    );
    setInput("");
    setVariableValues(
      Object.fromEntries(
        (prompt.variables || []).map((variable) => [
          variable.name,
          variable.defaultValue || "",
        ]),
      ),
    );
    setExecution(null);
    setComparison(null);
    setComparisonSelections([]);
    setExecutionError(null);
  };

  const runPrompt = async () => {
    if (!selectedPrompt || missingVariables.length || running) return;
    setRunning(true);
    setExecution(null);
    setExecutionError(null);
    try {
      const result = await createPlaygroundExecution({
        promptId: selectedPrompt._id,
        variableValues,
        input,
        provider: executionProvider,
        model:
          executionProvider === "google-gemini"
            ? selectedModel
            : selectedPrompt.model,
        temperature: selectedPrompt.temperature,
      });
      setExecution(result);
      setHistoryRefreshKey((current) => current + 1);
    } catch (error: unknown) {
      setExecutionError(
        getErrorMessage(error, "The execution could not be started."),
      );
    } finally {
      setRunning(false);
    }
  };

  const runComparison = async () => {
    if (
      !selectedPrompt ||
      missingVariables.length ||
      comparisonRunning ||
      comparisonSelections.length < 2 ||
      comparisonSelections.length > 4
    ) {
      return;
    }
    setComparisonRunning(true);
    setComparison(null);
    setExecutionError(null);
    try {
      const result = await createPlaygroundComparison({
        promptId: selectedPrompt._id,
        variableValues,
        input,
        temperature: selectedPrompt.temperature,
        models: comparisonSelections,
      });
      setComparison(result);
      setHistoryRefreshKey((current) => current + 1);
    } catch (error: unknown) {
      setExecutionError(
        getErrorMessage(error, "The comparison could not be started."),
      );
    } finally {
      setComparisonRunning(false);
    }
  };

  const handleExecutionRetried = (retried: PlaygroundExecution) => {
    setExecution(retried);
    if (retried.recordType === "comparison") {
      setExecutionMode("comparison");
      setComparison(retried);
    } else {
      setExecutionMode("single");
      setComparison(null);
    }
  };

  const handleViewChange = (view: string) => {
    if (view === "playground") return;
    if (view === "explore") {
      navigate("/community");
      return;
    }
    if (view === "community-saved") {
      navigate("/community/saved");
      return;
    }
    navigate("/", {
      state: { dashboardView: view },
    });
  };

  return (
    <DashboardLayout
      activeView="playground"
      onViewChange={handleViewChange}
      onAddPrompt={() =>
        navigate("/", {
          state: { dashboardView: "all", openAddPrompt: true },
        })
      }
      search=""
      onSearchChange={() => undefined}
      isDark={isDark}
      onThemeToggle={toggleTheme}
    >
      <div className="mx-auto max-w-7xl space-y-6">
        <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-violet-600 dark:text-violet-400">
              Promptwise workspace
            </p>
            <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-3xl">
              AI Playground
            </h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500 dark:text-slate-400">
              Shape a prompt, preview its variables, and prepare an execution
              with your own input.
            </p>
          </div>
          <div className="inline-flex w-fit items-center gap-2 rounded-full border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-800 dark:border-amber-900/70 dark:bg-amber-950/40 dark:text-amber-200">
            <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
            Gemini uses server-side credentials
          </div>
        </header>

        <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
          <section className="space-y-5">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                    Choose a prompt
                  </h2>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    Personal prompts and active public community prompts.
                  </p>
                </div>
                <FiZap className="mt-0.5 text-violet-500" size={18} />
              </div>

              <div className="mt-4 grid grid-cols-2 rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
                {(
                  [
                    ["personal", "My library"],
                    ["community", "Community"],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setSource(key)}
                    aria-pressed={source === key}
                    className={`rounded-lg px-3 py-2 text-sm font-medium transition ${
                      source === key
                        ? "bg-white text-violet-700 shadow-sm dark:bg-slate-700 dark:text-violet-200"
                        : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <label className="relative mt-3 block">
                <FiSearch
                  size={16}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                />
                <input
                  type="search"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search prompts..."
                  aria-label="Search prompts"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-9 pr-3 text-sm text-slate-800 outline-none transition focus:border-violet-400 focus:ring-2 focus:ring-violet-100 dark:border-slate-700 dark:bg-slate-950 dark:text-white dark:focus:ring-violet-950"
                />
              </label>

              <div className="mt-3 max-h-64 space-y-2 overflow-y-auto pr-1">
                {loadingPrompts ? (
                  <div
                    role="status"
                    className="flex items-center justify-center gap-2 py-8 text-sm text-slate-500"
                  >
                    <FiLoader className="animate-spin" /> Loading prompts...
                  </div>
                ) : promptError ? (
                  <p
                    role="alert"
                    className="rounded-xl bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950/40 dark:text-red-300"
                  >
                    {promptError}
                  </p>
                ) : prompts.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-slate-200 px-4 py-8 text-center text-sm text-slate-500 dark:border-slate-700">
                    {source === "personal"
                      ? "No personal prompts match your search."
                      : "No public community prompts match your search."}
                  </p>
                ) : (
                  prompts.map((prompt) => (
                    <button
                      key={prompt._id}
                      type="button"
                      onClick={() => selectPrompt(prompt)}
                      aria-pressed={selectedPrompt?._id === prompt._id}
                      className={`w-full rounded-xl border p-3 text-left transition ${
                        selectedPrompt?._id === prompt._id
                          ? "border-violet-300 bg-violet-50 ring-1 ring-violet-200 dark:border-violet-700 dark:bg-violet-950/40 dark:ring-violet-900"
                          : "border-slate-200 hover:border-slate-300 hover:bg-slate-50 dark:border-slate-800 dark:hover:border-slate-700 dark:hover:bg-slate-800/60"
                      }`}
                    >
                      <span className="flex items-center justify-between gap-3">
                        <span className="truncate text-sm font-semibold text-slate-800 dark:text-slate-100">
                          {prompt.title}
                        </span>
                        {selectedPrompt?._id === prompt._id && (
                          <FiCheck className="shrink-0 text-violet-600" />
                        )}
                      </span>
                      <span className="mt-1 block truncate text-xs text-slate-500 dark:text-slate-400">
                        {prompt.description || prompt.content}
                      </span>
                      <span className="mt-2 inline-flex rounded-md bg-slate-100 px-2 py-0.5 text-[11px] text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                        {prompt.category}
                      </span>
                    </button>
                  ))
                )}
              </div>
            </div>

            {selectedPrompt && (
              <>
                <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="text-xs font-medium uppercase tracking-wide text-slate-400">
                        Selected prompt
                      </p>
                      <h2 className="mt-1 text-base font-semibold text-slate-900 dark:text-white">
                        {selectedPrompt.title}
                      </h2>
                    </div>
                    <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                      {selectedSource === "community"
                        ? "Public community prompt"
                        : "Personal library"}
                    </span>
                  </div>
                  <div className="mt-3 grid gap-2 text-xs text-slate-500 dark:text-slate-400 sm:grid-cols-2">
                    <p>
                      Provider metadata: {providerName(selectedPrompt.provider)}
                    </p>
                    <p>
                      Model metadata: {selectedPrompt.model || "Not specified"}
                    </p>
                  </div>
                  {executionMode === "single" && (
                    <>
                      <label className="mt-4 block text-sm font-medium text-slate-700 dark:text-slate-300">
                        Execution provider
                        <select
                          value={executionProvider ?? ""}
                          onChange={(event) => {
                            const provider = isAIProvider(event.target.value)
                              ? event.target.value
                              : null;
                            setExecutionProvider(provider);
                            setSelectedModel(
                              provider === "google-gemini" &&
                                selectedPrompt.provider === "google-gemini" &&
                                GEMINI_MODELS.some(
                                  (model) => model === selectedPrompt.model,
                                )
                                ? selectedPrompt.model
                                : DEFAULT_GEMINI_MODEL,
                            );
                          }}
                          className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-100 dark:border-slate-700 dark:bg-slate-950 dark:text-white dark:focus:ring-violet-950"
                        >
                          {EXECUTION_PROVIDERS.map(({ value, label }) => (
                            <option key={value || "none"} value={value}>
                              {label}
                            </option>
                          ))}
                        </select>
                        <span className="mt-1 block text-xs font-normal text-slate-500 dark:text-slate-400">
                          Gemini uses the server-side API key. Ollama is available
                          only when configured on the server.
                        </span>
                      </label>
                      {executionProvider === "google-gemini" && (
                        <label className="mt-4 block text-sm font-medium text-slate-700 dark:text-slate-300">
                          Gemini model
                          <select
                            value={selectedModel}
                            onChange={(event) =>
                              setSelectedModel(event.target.value)
                            }
                            className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-100 dark:border-slate-700 dark:bg-slate-950 dark:text-white dark:focus:ring-violet-950"
                          >
                            {GEMINI_MODELS.map((model) => (
                              <option key={model} value={model}>
                                {model}
                              </option>
                            ))}
                          </select>
                        </label>
                      )}
                    </>
                  )}

                  {variables.length > 0 && (
                    <div className="mt-5 space-y-3">
                      <div>
                        <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                          Dynamic variables
                        </h3>
                        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                          Required values are checked before an execution is
                          saved.
                        </p>
                      </div>
                      {variables.map((variable) => {
                        const missing = missingVariables.includes(
                          variable.name,
                        );
                        return (
                          <label
                            key={variable.name}
                            htmlFor={`playground-variable-${variable.name}`}
                            className="block text-sm font-medium text-slate-700 dark:text-slate-300"
                          >
                            {variable.label || variable.name}
                            {!variable.required && (
                              <span className="ml-1 font-normal text-slate-400">
                                Optional
                              </span>
                            )}
                            {variable.description && (
                              <span className="mt-1 block text-xs font-normal text-slate-500">
                                {variable.description}
                              </span>
                            )}
                            <input
                              id={`playground-variable-${variable.name}`}
                              value={variableValues[variable.name] ?? ""}
                              maxLength={1000}
                              onChange={(event) =>
                                setVariableValues((current) => ({
                                  ...current,
                                  [variable.name]: event.target.value,
                                }))
                              }
                              aria-invalid={missing}
                              className={`mt-1.5 w-full rounded-lg border bg-white px-3 py-2.5 text-sm outline-none focus:ring-2 dark:bg-slate-950 ${
                                missing
                                  ? "border-red-300 focus:border-red-400 focus:ring-red-100 dark:border-red-900"
                                  : "border-slate-200 focus:border-violet-400 focus:ring-violet-100 dark:border-slate-700 dark:text-white dark:focus:ring-violet-950"
                              }`}
                            />
                            {missing && (
                              <span
                                role="alert"
                                className="mt-1 block text-xs text-red-600"
                              >
                                {variable.label || variable.name} is required.
                              </span>
                            )}
                          </label>
                        );
                      })}
                    </div>
                  )}
                </section>

                <details className="group rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
                  <summary className="cursor-pointer list-none px-4 py-3.5 text-sm font-semibold text-slate-800 marker:hidden dark:text-slate-200 sm:px-5">
                    <span className="flex items-center justify-between">
                      Resolved prompt preview
                      <span className="text-xs font-normal text-slate-400 group-open:hidden">
                        Show
                      </span>
                      <span className="hidden text-xs font-normal text-slate-400 group-open:inline">
                        Hide
                      </span>
                    </span>
                  </summary>
                  <pre className="mx-4 mb-4 max-h-72 overflow-y-auto whitespace-pre-wrap break-words rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs leading-6 text-slate-700 dark:border-slate-800 dark:bg-slate-950/70 dark:text-slate-200 sm:mx-5">
                    {preview}
                  </pre>
                </details>
              </>
            )}
          </section>

          <section className="space-y-5">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                    Execution workspace
                  </h2>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    Provide task-specific input, then review the response area.
                  </p>
                </div>
                <span className="rounded-lg bg-violet-50 p-2 text-violet-700 dark:bg-violet-950/50 dark:text-violet-300">
                  <FiZap size={17} />
                </span>
              </div>

              <div className="mt-5 grid grid-cols-2 rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
                {(
                  [
                    ["single", "Single run"],
                    ["comparison", "Compare models"],
                  ] as const
                ).map(([mode, label]) => (
                  <button
                    key={mode}
                    type="button"
                    aria-pressed={executionMode === mode}
                    onClick={() => {
                      setExecutionMode(mode);
                      setExecutionError(null);
                    }}
                    className={`rounded-lg px-3 py-2 text-sm font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-600 ${
                      executionMode === mode
                        ? "bg-white text-violet-700 shadow-sm dark:bg-slate-700 dark:text-violet-200"
                        : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {executionMode === "comparison" && (
                <div className="mt-5">
                  <ModelCatalogSelector
                    value={comparisonSelections}
                    onChange={(selections) => {
                      setComparisonSelections(selections);
                      setComparison(null);
                      setExecutionError(null);
                    }}
                  />
                </div>
              )}

              <label
                htmlFor="playground-input"
                className="mt-5 block text-sm font-semibold text-slate-800 dark:text-slate-200"
              >
                Input
              </label>
              <textarea
                id="playground-input"
                value={input}
                onChange={(event) => setInput(event.target.value)}
                maxLength={10000}
                rows={7}
                placeholder="Add context or data for this prompt run..."
                className="mt-2 w-full resize-y rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3 text-sm leading-6 text-slate-800 outline-none focus:border-violet-400 focus:bg-white focus:ring-2 focus:ring-violet-100 dark:border-slate-700 dark:bg-slate-950 dark:text-white dark:placeholder:text-slate-500 dark:focus:ring-violet-950"
              />
              <div className="mt-1 flex justify-end text-[11px] text-slate-400">
                {input.length.toLocaleString()} / 10,000
              </div>

              <div className="mt-5 flex flex-col gap-3 rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-4 dark:border-slate-700 dark:bg-slate-950/40">
                <div>
                  <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                    Response
                  </h3>
                  <p className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400">
                    Generated text appears here when the server-side provider
                    request completes.
                  </p>
                </div>
                <div
                  aria-live="polite"
                  className="min-h-36 whitespace-pre-wrap break-words rounded-lg bg-white p-3 text-sm leading-6 text-slate-600 dark:bg-slate-900 dark:text-slate-300"
                >
                  {executionMode === "comparison" &&
                  comparisonRunning ? (
                    <span
                      role="status"
                      className="inline-flex items-center gap-2 text-slate-500"
                    >
                      <FiLoader className="animate-spin" /> Running model
                      comparison...
                    </span>
                  ) : executionMode === "comparison" && comparison ? (
                    <ComparisonResults comparison={comparison} />
                  ) : executionMode === "comparison" && executionError ? (
                    <span
                      role="alert"
                      className="inline-flex items-start gap-2 text-red-700 dark:text-red-300"
                    >
                      <FiAlertCircle className="mt-0.5 shrink-0" />
                      {executionError}
                    </span>
                  ) : executionMode === "comparison" ? (
                    <span className="text-slate-400">
                      Select 2–4 models to run a comparison.
                    </span>
                  ) : running ? (
                    <span className="inline-flex items-center gap-2 text-slate-500">
                      <FiLoader className="animate-spin" /> Preparing
                      execution...
                    </span>
                  ) : executionError ? (
                    <span
                      role="alert"
                      className="inline-flex items-start gap-2 text-red-700 dark:text-red-300"
                    >
                      <FiAlertCircle className="mt-0.5 shrink-0" />
                      {executionError}
                    </span>
                  ) : execution?.status === "unavailable" ? (
                    <span className="inline-flex items-start gap-2 text-amber-800 dark:text-amber-200">
                      <FiAlertCircle className="mt-0.5 shrink-0" />
                      {execution.message} No content was sent to an AI provider.
                      This attempt was saved privately.
                    </span>
                  ) : execution?.status === "succeeded" ? (
                    execution.response
                  ) : execution?.status === "failed" ? (
                    <span
                      role="alert"
                      className="text-red-700 dark:text-red-300"
                    >
                      {execution.message ||
                        "The provider could not complete this execution."}
                    </span>
                  ) : selectedPrompt ? (
                    <span className="text-slate-400">
                      The response will appear here after you run the prompt.
                    </span>
                  ) : (
                    <span className="text-slate-400">
                      Choose a prompt to prepare your execution.
                    </span>
                  )}
                </div>
                {execution?.status === "succeeded" && execution.usage && (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Usage
                    {execution.usage.inputTokens !== undefined
                      ? ` · ${execution.usage.inputTokens.toLocaleString()} input tokens`
                      : ""}
                    {execution.usage.outputTokens !== undefined
                      ? ` · ${execution.usage.outputTokens.toLocaleString()} output tokens`
                      : ""}
                    {execution.usage.totalTokens !== undefined
                      ? ` · ${execution.usage.totalTokens.toLocaleString()} total`
                      : ""}
                  </p>
                )}
              </div>

              {executionError && (
                <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
                  No execution was recorded because the request could not be
                  completed.
                </p>
              )}
              {execution?.status === "unavailable" && (
                <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
                  Private record
                  {execution.sourceVersion
                    ? ` · source version ${execution.sourceVersion}`
                    : ""}
                  {" · "}
                  {new Date(execution.createdAt).toLocaleString()}
                </p>
              )}

              <button
                type="button"
                onClick={() =>
                  executionMode === "single"
                    ? void runPrompt()
                    : void runComparison()
                }
                disabled={
                  !selectedPrompt ||
                  missingVariables.length > 0 ||
                  running ||
                  comparisonRunning ||
                  (executionMode === "comparison" &&
                    (comparisonSelections.length < 2 ||
                      comparisonSelections.length > 4))
                }
                className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-violet-600 px-4 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-violet-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-600 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {running || comparisonRunning ? (
                  <>
                    <FiLoader className="animate-spin" />{" "}
                    {executionMode === "comparison"
                      ? "Comparing models..."
                      : "Generating..."}
                  </>
                ) : (
                  <>
                    <FiZap size={16} />{" "}
                    {executionMode === "comparison"
                      ? "Compare models"
                      : "Run prompt"}
                  </>
                )}
              </button>
              <p className="mt-3 text-center text-[11px] leading-5 text-slate-400">
                Signed in as {user?.name || "you"}. Prompt values and input are
                sent only to this authenticated API and are never exposed to
                other users.
              </p>
            </div>
          </section>
        </div>
        <ExecutionHistory
          refreshKey={historyRefreshKey}
          onExecutionRetried={handleExecutionRetried}
        />
      </div>
    </DashboardLayout>
  );
}
