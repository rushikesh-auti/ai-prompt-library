// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ModelCatalogSelector from "./ModelCatalogSelector";
import { getPlaygroundModelCatalog } from "../../services/playgroundApi";

vi.mock("../../services/playgroundApi", () => ({
  getPlaygroundModelCatalog: vi.fn(),
}));

describe("ModelCatalogSelector", () => {
  beforeEach(() => {
    vi.mocked(getPlaygroundModelCatalog).mockResolvedValue({
      providers: [
        {
          id: "google-gemini",
          name: "Google Gemini",
          available: true,
          models: [
            { id: "gemini-a", name: "Gemini A", available: true },
            { id: "gemini-b", name: "Gemini B", available: true },
          ],
        },
        {
          id: "ollama",
          name: "Ollama",
          available: false,
          message: "Ollama is not configured.",
          models: [],
        },
      ],
    });
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("loads catalog models and enforces selection limits", async () => {
    const onChange = vi.fn();
    render(<ModelCatalogSelector value={[]} onChange={onChange} />);

    await act(async () => {
      await Promise.resolve();
    });

    fireEvent.click(screen.getByRole("button", { name: /Gemini A/i }));
    expect(onChange).toHaveBeenCalledWith([
      { provider: "google-gemini", model: "gemini-a" },
    ]);
    expect(screen.getByText("Ollama is not configured.")).toBeTruthy();

    const fourSelections = [
      { provider: "google-gemini", model: "one" },
      { provider: "google-gemini", model: "two" },
      { provider: "google-gemini", model: "three" },
      { provider: "ollama", model: "four" },
    ] as const;
    cleanup();
    render(
      <ModelCatalogSelector
        value={[...fourSelections]}
        onChange={onChange}
      />,
    );
    await act(async () => {
      await Promise.resolve();
    });
    expect(
      screen
        .getByRole("button", { name: /Gemini B/i })
        .hasAttribute("disabled"),
    ).toBe(true);
  });

  it("shows a catalog loading error", async () => {
    vi.mocked(getPlaygroundModelCatalog).mockRejectedValue({
      response: { data: { message: "Catalog unavailable" } },
    });
    render(<ModelCatalogSelector value={[]} onChange={vi.fn()} />);

    await act(async () => {
      await Promise.resolve();
    });
    expect(screen.getByRole("alert").textContent).toContain(
      "Catalog unavailable",
    );
  });

  it("explains when Ollama is available but has no installed models", async () => {
    vi.mocked(getPlaygroundModelCatalog).mockResolvedValue({
      providers: [
        {
          id: "ollama",
          name: "Ollama",
          available: true,
          message: "Ollama is running, but no local models are installed.",
          models: [],
        },
      ],
    });
    render(<ModelCatalogSelector value={[]} onChange={vi.fn()} />);

    await act(async () => {
      await Promise.resolve();
    });

    expect(screen.getByRole("status").textContent).toContain(
      "Ollama is running, but no local models are installed.",
    );
  });
});
