jest.mock("../services/providerRegistry", () => ({
  getProviderAdapter: jest.fn(),
  getRegisteredProviderIds: jest.fn(),
}));

const {
  getProviderAdapter,
  getRegisteredProviderIds,
} = require("../services/providerRegistry");
const { GEMINI_MODELS } = require("../services/geminiProvider");
const { getModelCatalog } = require("../services/modelCatalog");

describe("model catalog", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    getRegisteredProviderIds.mockReturnValue(["google-gemini", "ollama"]);
  });

  test("lists supported Gemini models and installed Ollama models without pricing metadata", async () => {
    getProviderAdapter.mockImplementation((provider) => {
      if (provider === "google-gemini") return { execute: jest.fn() };
      if (provider === "ollama") {
        return {
          listModels: jest.fn().mockResolvedValue([
            {
              id: "llama3.2:latest",
              name: "llama3.2:latest",
              details: { family: "llama", parameterSize: "3B" },
            },
          ]),
        };
      }
      return undefined;
    });

    const catalog = await getModelCatalog();

    expect(catalog.providers).toEqual([
      expect.objectContaining({
        id: "google-gemini",
        name: "Google Gemini",
        available: true,
        models: expect.arrayContaining([
          expect.objectContaining({
            id: GEMINI_MODELS[0],
            available: true,
            capabilities: ["text-generation"],
          }),
        ]),
      }),
      {
        id: "ollama",
        name: "Ollama",
        available: true,
        models: [
          {
            id: "llama3.2:latest",
            name: "llama3.2:latest",
            available: true,
            details: { family: "llama", parameterSize: "3B" },
          },
        ],
      },
    ]);
    expect(JSON.stringify(catalog).toLowerCase()).not.toMatch(
      /pricing|free|paid/,
    );
  });

  test("returns configured-but-unavailable providers without leaking errors", async () => {
    getProviderAdapter.mockImplementation((provider) =>
      provider === "ollama"
        ? {
            listModels: jest
              .fn()
              .mockRejectedValue(new Error("unavailable")),
          }
        : undefined,
    );

    const catalog = await getModelCatalog();

    expect(catalog.providers).toEqual([
      {
        id: "google-gemini",
        name: "Google Gemini",
        available: false,
        message: "Google Gemini is not configured on this server.",
        models: [],
      },
      {
        id: "ollama",
        name: "Ollama",
        available: false,
        message: "Ollama could not complete this request. Please try again later.",
        models: [],
      },
    ]);
  });
});
