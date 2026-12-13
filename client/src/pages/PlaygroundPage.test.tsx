// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import PlaygroundPage from "./PlaygroundPage";
import type { PlaygroundExecution } from "../types/prompt";

vi.mock("../components/layout/DashboardLayout", () => ({
  default: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

vi.mock("../components/playground/ExecutionHistory", () => ({
  default: ({
    onExecutionRetried,
  }: {
    onExecutionRetried: (execution: PlaygroundExecution) => void;
  }) => (
    <button
      type="button"
      onClick={() =>
        onExecutionRetried({
          _id: "execution-1",
          recordType: "execution",
          sourcePrompt: "prompt-1",
          sourceVersion: 1,
          promptTitle: "Saved prompt",
          resolvedPrompt: "Resolved prompt",
          variableValues: {},
          input: "",
          temperature: null,
          provider: "google-gemini",
          model: "gemini-3.5-flash-lite",
          response: "Retried response",
          status: "succeeded",
          message: "",
          createdAt: "2026-03-01T10:00:00.000Z",
        })
      }
    >
      Retry single execution
    </button>
  ),
}));

vi.mock("../components/playground/ModelCatalogSelector", () => ({
  default: () => <div>Model catalog selector</div>,
}));

vi.mock("../components/playground/ComparisonResults", () => ({
  default: () => <div>Comparison results</div>,
}));

vi.mock("../hooks/useTheme", () => ({
  useTheme: () => ({ isDark: false, toggleTheme: vi.fn() }),
}));

vi.mock("../store/hooks", () => ({
  useAppSelector: () => ({ user: { name: "Test user" } }),
}));

vi.mock("../services/promptApi", () => ({
  getPrompts: vi.fn().mockResolvedValue({ prompts: [] }),
}));

vi.mock("../services/communityApi", () => ({
  getCommunityPrompts: vi.fn().mockResolvedValue({ prompts: [] }),
}));

vi.mock("../services/playgroundApi", () => ({
  createPlaygroundComparison: vi.fn(),
  createPlaygroundExecution: vi.fn(),
}));

describe("PlaygroundPage", () => {
  afterEach(cleanup);

  it("switches to single-run mode when retrying a single execution", () => {
    render(
      <MemoryRouter>
        <PlaygroundPage />
      </MemoryRouter>,
    );

    fireEvent.click(
      screen.getByRole("button", {
        name: "Compare models",
        pressed: false,
      }),
    );
    expect(
      screen.getByRole("button", {
        name: "Compare models",
        pressed: true,
      }),
    ).toBeTruthy();

    fireEvent.click(
      screen.getByRole("button", { name: "Retry single execution" }),
    );

    expect(
      screen.getByRole("button", { name: "Single run" }).getAttribute("aria-pressed"),
    ).toBe("true");
    expect(screen.getByText("Retried response")).toBeTruthy();
  });
});
