"use strict";

class ProviderRegistry {
  constructor() {
    this.providers = new Map();
  }

  register(provider) {
    if (!provider || typeof provider.id !== "string") throw new TypeError("Provider must have an id");
    for (const method of ["health", "search", "resolve"]) {
      if (typeof provider[method] !== "function") throw new TypeError(`${provider.id}.${method} is required`);
    }
    if (this.providers.has(provider.id)) throw new Error(`Provider already registered: ${provider.id}`);
    this.providers.set(provider.id, provider);
    return this;
  }

  get(id) {
    return this.providers.get(id) || null;
  }

  capabilities() {
    return [...this.providers.values()].map((provider) => ({
      id: provider.id,
      name: provider.name,
      capabilities: { ...(provider.capabilities || {}) },
    }));
  }

  async resolve(track, options = {}) {
    const order = Array.isArray(options.order) ? options.order : [...this.providers.keys()];
    const forced = options.providerId ? [options.providerId] : order;
    const failures = [];

    for (const id of forced) {
      const provider = this.providers.get(id);
      if (!provider) continue;
      try {
        const resolution = await provider.resolve(track, options);
        if (resolution?.url) return { ...resolution, providerId: provider.id };
        failures.push({ providerId: id, reason: "empty-resolution" });
      } catch (error) {
        failures.push({ providerId: id, reason: error instanceof Error ? error.message : String(error) });
      }
    }

    const error = new Error("No audio provider could resolve this track");
    error.failures = failures;
    throw error;
  }
}

module.exports = ProviderRegistry;
