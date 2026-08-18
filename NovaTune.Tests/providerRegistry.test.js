const ProviderRegistry = require("../main/metrofuse/providers/providerRegistry");

function provider(id, resolve) {
  return { id, name: id, capabilities: {}, health: async () => ({ ok: true }), search: async () => [], resolve };
}

describe("ProviderRegistry", () => {
  test("falls back in configured order", async () => {
    const registry = new ProviderRegistry()
      .register(provider("first", async () => { throw new Error("offline"); }))
      .register(provider("second", async () => ({ url: "https://media.test/audio", cacheKey: "second:1" })));
    await expect(registry.resolve({ id: "1" }, { order: ["first", "second"] })).resolves.toMatchObject({ providerId: "second" });
  });

  test("forced provider does not silently switch source", async () => {
    const registry = new ProviderRegistry()
      .register(provider("first", async () => { throw new Error("wrong match"); }))
      .register(provider("second", async () => ({ url: "https://media.test/audio" })));
    await expect(registry.resolve({ id: "1" }, { providerId: "first" })).rejects.toMatchObject({ failures: [{ providerId: "first", reason: "wrong match" }] });
  });
});
