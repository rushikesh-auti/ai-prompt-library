const adapters = new Map();

const registerProviderAdapter = (provider, adapter) => {
  if (!adapter || typeof adapter.execute !== "function") {
    throw new TypeError("Provider adapters must implement execute()");
  }
  if (adapters.has(provider)) {
    throw new Error(`A provider adapter is already registered for ${provider}`);
  }
  adapters.set(provider, adapter);
};

const getProviderAdapter = (provider) => adapters.get(provider);

const getRegisteredProviderIds = () => [...adapters.keys()];

module.exports = {
  registerProviderAdapter,
  getProviderAdapter,
  getRegisteredProviderIds,
};
