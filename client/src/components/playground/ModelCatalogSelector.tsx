import { useEffect, useState } from "react";
import { FiCheck, FiLoader } from "react-icons/fi";
import { getPlaygroundModelCatalog } from "../../services/playgroundApi";
import type {
  ComparisonModelSelection,
  PlaygroundModelCatalog,
} from "../../services/playgroundApi";

interface ModelCatalogSelectorProps {
  value: ComparisonModelSelection[];
  onChange: (value: ComparisonModelSelection[]) => void;
}

const getErrorMessage = (error: unknown) =>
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
    : "Unable to load available models.";

export default function ModelCatalogSelector({
  value,
  onChange,
}: ModelCatalogSelectorProps) {
  const [catalog, setCatalog] = useState<PlaygroundModelCatalog | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    getPlaygroundModelCatalog()
      .then((result) => {
        if (active) setCatalog(result);
      })
      .catch((requestError: unknown) => {
        if (active) setError(getErrorMessage(requestError));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const toggleModel = (selection: ComparisonModelSelection) => {
    const key = `${selection.provider}\u0000${selection.model}`;
    const exists = value.some(
      (item) =>
        `${item.provider}\u0000${item.model}` === key,
    );
    if (exists) {
      onChange(
        value.filter(
          (item) =>
            `${item.provider}\u0000${item.model}` !== key,
        ),
      );
      return;
    }
    if (value.length >= 4) return;
    onChange([...value, selection]);
  };

  if (loading) {
    return (
      <div role="status" className="flex items-center gap-2 text-sm text-slate-500">
        <FiLoader className="animate-spin" /> Loading available models...
      </div>
    );
  }

  if (error) {
    return (
      <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950/40 dark:text-red-300">
        {error}
      </p>
    );
  }

  return (
    <fieldset>
      <legend className="text-sm font-semibold text-slate-800 dark:text-slate-200">
        Models to compare
      </legend>
      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
        Choose 2–4 distinct models. {value.length} selected.
      </p>
      <div className="mt-3 space-y-3">
        {catalog?.providers.map((provider) => (
          <div
            key={provider.id}
            className="rounded-xl border border-slate-200 p-3 dark:border-slate-700"
          >
            <div className="flex items-center justify-between gap-3">
              <span className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                {provider.name}
              </span>
              {!provider.available && (
                <span className="text-xs text-amber-700 dark:text-amber-300">
                  Unavailable
                </span>
              )}
            </div>
            {!provider.available && provider.message && (
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                {provider.message}
              </p>
            )}
            {provider.available && provider.models.length === 0 && (
              <p
                role="status"
                className="mt-1 text-xs text-slate-500 dark:text-slate-400"
              >
                {provider.message || "No models are currently available."}
              </p>
            )}
            {provider.available && provider.models.length > 0 && (
              <div className="mt-2 grid gap-2 sm:grid-cols-2">
                {provider.models.map((model) => {
                  const selected = value.some(
                    (item) =>
                      item.provider === provider.id &&
                      item.model === model.id,
                  );
                  const disabled =
                    !model.available ||
                    (!selected && value.length >= 4);
                  return (
                    <button
                      key={`${provider.id}:${model.id}`}
                      type="button"
                      aria-pressed={selected}
                      disabled={disabled}
                      onClick={() =>
                        toggleModel({
                          provider: provider.id,
                          model: model.id,
                        })
                      }
                      className={`flex min-h-11 items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left text-xs transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-600 disabled:cursor-not-allowed disabled:opacity-50 ${
                        selected
                          ? "border-violet-300 bg-violet-50 text-violet-800 ring-1 ring-violet-200 dark:border-violet-700 dark:bg-violet-950/40 dark:text-violet-200"
                          : "border-slate-200 text-slate-700 hover:border-slate-300 dark:border-slate-700 dark:text-slate-300"
                      }`}
                    >
                      <span>
                        <span className="block font-medium">{model.name}</span>
                        {model.details && (
                          <span className="mt-0.5 block text-[10px] text-slate-400">
                            {Object.entries(model.details)
                              .filter(([, item]) => typeof item === "string")
                              .map(([, item]) => item)
                              .join(" · ")}
                          </span>
                        )}
                      </span>
                      {selected && <FiCheck className="shrink-0" />}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        ))}
      </div>
    </fieldset>
  );
}
