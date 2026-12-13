// @vitest-environment jsdom

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import ComparisonResults from "./ComparisonResults";
import type { PlaygroundComparison } from "../../types/prompt";

const baseComparison = (
  status: PlaygroundComparison["status"],
): PlaygroundComparison => ({
  _id: "comparison-1",
  recordType: "comparison",
  sourcePrompt: "prompt-1",
  sourceVersion: 2,
  promptTitle: "Saved prompt",
  resolvedPrompt: "Resolved",
  variableValues: {},
  input: "",
  provider: null,
  model: "",
  temperature: null,
  response: "",
  status,
  message: "",
  createdAt: "2026-03-01T10:00:00.000Z",
  results: [
    {
      provider: "google-gemini",
      model: "gemini-a",
      status: "completed",
      response: "Gemini response",
      message: "",
      durationMs: 1250,
      usage: { inputTokens: 10, outputTokens: 5, totalTokens: 15 },
      completedAt: "2026-03-01T10:00:01.000Z",
    },
    {
      provider: "ollama",
      model: "llama-a",
      status: "failed",
      response: "",
      message: "Safe provider failure",
      durationMs: 80,
      completedAt: "2026-03-01T10:00:01.000Z",
    },
  ],
});

describe("ComparisonResults", () => {
  afterEach(cleanup);

  it("renders partial success, duration, usage, and a safe failure", () => {
    render(<ComparisonResults comparison={baseComparison("partial")} />);
    expect(screen.getByText("Partial success")).toBeTruthy();
    expect(screen.getByText("Gemini response")).toBeTruthy();
    expect(screen.getByText(/1.3 s/)).toBeTruthy();
    expect(screen.getByText(/15 total/)).toBeTruthy();
    expect(screen.getByText("Safe provider failure")).toBeTruthy();
  });

  it("renders completed and all-failed aggregate states", () => {
    const completed = baseComparison("completed");
    completed.results[1].status = "completed";
    completed.results[1].response = "Ollama response";
    const { rerender } = render(
      <ComparisonResults comparison={completed} />,
    );
    expect(screen.getByText("Completed")).toBeTruthy();

    const failed = baseComparison("failed");
    failed.results[0].status = "failed";
    failed.results[0].response = "";
    rerender(<ComparisonResults comparison={failed} />);
    expect(screen.getAllByText("Failed").length).toBeGreaterThan(0);
  });
});
