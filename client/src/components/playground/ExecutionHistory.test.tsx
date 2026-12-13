// @vitest-environment jsdom

import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ExecutionHistory from "./ExecutionHistory";
import {
  deletePlaygroundExecution,
  getPlaygroundExecution,
  getPlaygroundExecutions,
  retryPlaygroundExecution,
} from "../../services/playgroundApi";
import type {
  PlaygroundExecution,
  PlaygroundExecutionPage,
} from "../../types/prompt";

vi.mock("../../services/playgroundApi", () => ({
  deletePlaygroundExecution: vi.fn(),
  getPlaygroundExecution: vi.fn(),
  getPlaygroundExecutions: vi.fn(),
  retryPlaygroundExecution: vi.fn(),
}));

const summary = {
  _id: "execution-1",
  recordType: "execution" as const,
  sourceVersion: 2,
  promptTitle: "Saved prompt",
  provider: "google-gemini" as const,
  model: "gemini-3.8-flash",
  status: "failed" as const,
  message: "Temporary provider failure",
  createdAt: "2026-03-01T10:00:00.000Z",
};

const execution: PlaygroundExecution = {
  ...summary,
  recordType: "execution",
  sourcePrompt: "prompt-1",
  resolvedPrompt: "Write about the saved topic.",
  variableValues: { topic: "Saved topic" },
  input: "Keep it concise",
  temperature: 0.4,
  response: "",
};

const historyPage: PlaygroundExecutionPage = {
  executions: [summary],
  total: 1,
  page: 1,
  limit: 20,
  pages: 1,
};

const flushInitialHistory = async () => {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(200);
  });
};

describe("ExecutionHistory", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.mocked(getPlaygroundExecutions).mockResolvedValue(historyPage);
    vi.mocked(getPlaygroundExecution).mockResolvedValue(execution);
    vi.mocked(retryPlaygroundExecution).mockResolvedValue({
      ...execution,
      status: "succeeded",
      response: "Retried response",
    });
    vi.mocked(deletePlaygroundExecution).mockResolvedValue(undefined);
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.clearAllMocks();
  });

  it("loads the current user's records and applies server-side search filters", async () => {
    render(
      <ExecutionHistory refreshKey={0} onExecutionRetried={vi.fn()} />,
    );
    await flushInitialHistory();

    expect(screen.getByText("Saved prompt")).toBeTruthy();
    expect(getPlaygroundExecutions).toHaveBeenCalledWith({
      page: 1,
      limit: 20,
    });

    fireEvent.change(screen.getByRole("searchbox", { name: "Search execution history" }), {
      target: { value: "  launch " },
    });
    await flushInitialHistory();

    expect(getPlaygroundExecutions).toHaveBeenLastCalledWith({
      page: 1,
      limit: 20,
      search: "launch",
    });
  });

  it("applies provider/status/date filters and requests the next server page", async () => {
    vi.mocked(getPlaygroundExecutions)
      .mockResolvedValueOnce(historyPage)
      .mockResolvedValue({
        ...historyPage,
        page: 2,
        pages: 2,
        total: 21,
      });
    render(
      <ExecutionHistory refreshKey={0} onExecutionRetried={vi.fn()} />,
    );
    await flushInitialHistory();

    fireEvent.change(screen.getByRole("combobox", { name: "Filter by provider" }), {
      target: { value: "google-gemini" },
    });
    fireEvent.change(screen.getByRole("combobox", { name: "Filter by status" }), {
      target: { value: "failed" },
    });
    fireEvent.change(screen.getByRole("textbox", { name: "Filter by model" }), {
      target: { value: "gemini-3.8-flash" },
    });
    fireEvent.change(screen.getByLabelText("Filter from date"), {
      target: { value: "2026-03-01" },
    });
    fireEvent.change(screen.getByLabelText("Filter to date"), {
      target: { value: "2026-03-31" },
    });
    await flushInitialHistory();

    expect(getPlaygroundExecutions).toHaveBeenLastCalledWith({
      page: 1,
      limit: 20,
      provider: "google-gemini",
      status: "failed",
      model: "gemini-3.8-flash",
      dateFrom: "2026-03-01",
      dateTo: "2026-03-31",
    });

    fireEvent.click(screen.getByRole("button", { name: "Next history page" }));
    await flushInitialHistory();
    expect(getPlaygroundExecutions).toHaveBeenLastCalledWith({
      page: 2,
      limit: 20,
      provider: "google-gemini",
      status: "failed",
      model: "gemini-3.8-flash",
      dateFrom: "2026-03-01",
      dateTo: "2026-03-31",
    });
  });

  it("shows a complete snapshot, retries it, and confirms record deletion", async () => {
    const onExecutionRetried = vi.fn();
    render(
      <ExecutionHistory refreshKey={0} onExecutionRetried={onExecutionRetried} />,
    );
    await flushInitialHistory();

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Details" }));
      await Promise.resolve();
    });
    expect(screen.getByText("Write about the saved topic.")).toBeTruthy();
    expect(screen.getByText("Keep it concise")).toBeTruthy();

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /retry/i }));
      await Promise.resolve();
    });
    expect(onExecutionRetried).toHaveBeenCalledTimes(1);
    expect(retryPlaygroundExecution).toHaveBeenCalledWith("execution-1");
    expect(onExecutionRetried).toHaveBeenCalledWith(
      expect.objectContaining({ response: "Retried response" }),
    );

    fireEvent.click(
      screen.getByRole("button", { name: "Delete Saved prompt" }),
    );
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Confirm" }));
      await Promise.resolve();
    });
    expect(deletePlaygroundExecution).toHaveBeenCalledWith("execution-1");
  });

  it("renders comparison summaries, details, retry, and deletion", async () => {
    const comparisonSummary = {
      _id: "comparison-1",
      recordType: "comparison" as const,
      sourceVersion: 2,
      promptTitle: "Comparison prompt",
      status: "partial" as const,
      results: [
        {
          provider: "google-gemini" as const,
          model: "gemini-3.8-flash",
          status: "completed" as const,
          durationMs: 125,
        },
        {
          provider: "ollama" as const,
          model: "llama3.2",
          status: "failed" as const,
          durationMs: 80,
        },
      ],
      createdAt: "2026-03-01T10:00:00.000Z",
    };
    vi.mocked(getPlaygroundExecutions).mockResolvedValue({
      executions: [comparisonSummary],
      total: 1,
      page: 1,
      limit: 20,
      pages: 1,
    });
    vi.mocked(getPlaygroundExecution).mockResolvedValue({
      _id: "comparison-1",
      recordType: "comparison",
      sourcePrompt: "prompt-1",
      sourceVersion: 2,
      promptTitle: "Comparison prompt",
      resolvedPrompt: "Resolved comparison prompt",
      variableValues: { topic: "Launch" },
      input: "Keep it concise",
      provider: null,
      model: "",
      temperature: 0.4,
      response: "",
      status: "partial",
      message: "",
      createdAt: "2026-03-01T10:00:00.000Z",
      results: [
        {
          provider: "google-gemini",
          model: "gemini-3.8-flash",
          status: "completed",
          response: "Gemini answer",
          message: "",
          durationMs: 125,
          usage: { inputTokens: 4, outputTokens: 3, totalTokens: 7 },
          completedAt: "2026-03-01T10:00:01.000Z",
        },
        {
          provider: "ollama",
          model: "llama3.2",
          status: "failed",
          response: "",
          message: "Safe provider failure",
          durationMs: 80,
          completedAt: "2026-03-01T10:00:01.000Z",
        },
      ],
    });

    const onExecutionRetried = vi.fn();
    render(
      <ExecutionHistory
        refreshKey={0}
        onExecutionRetried={onExecutionRetried}
      />,
    );
    await flushInitialHistory();

    expect(screen.getByText("Comparison prompt")).toBeTruthy();
    expect(screen.getByText(/Comparison · Partial success/)).toBeTruthy();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Details" }));
      await Promise.resolve();
    });
    expect(screen.getByText("Gemini answer")).toBeTruthy();
    expect(screen.getByText("Safe provider failure")).toBeTruthy();

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /retry/i }));
      await Promise.resolve();
    });
    expect(retryPlaygroundExecution).toHaveBeenCalledWith("comparison-1");
  });
});
