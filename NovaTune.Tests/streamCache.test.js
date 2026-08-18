const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

jest.mock("electron", () => ({ net: { fetch: jest.fn() } }));
const { net } = require("electron");
const streamCache = require("../main/metrofuse/streamCache");

describe("stream cache", () => {
  let directory;
  beforeEach(() => {
    directory = fs.mkdtempSync(path.join(os.tmpdir(), "metrofuse-cache-test-"));
    streamCache.configure(directory, 64);
    net.fetch.mockReset();
  });
  afterEach(() => fs.rmSync(directory, { recursive: true, force: true }));

  test("preloads a prefix and serves it as a valid media range", async () => {
    const bytes = Buffer.alloc(512 * 1024, 7);
    net.fetch.mockResolvedValue(new Response(bytes, {
      status: 206,
      headers: { "content-range": `bytes 0-${bytes.length - 1}/${bytes.length * 4}`, "content-type": "audio/mp4" },
    }));
    const resolution = { url: "https://media.test/audio", cacheKey: "youtubeMusic:test:140", mimeType: "audio/mp4", headers: {} };
    const url = streamCache.register(resolution);
    const result = await streamCache.prefetch(resolution, bytes.length);
    expect(result).toMatchObject({ hit: false, bytes: bytes.length });

    const token = url.split("/").pop();
    const response = await streamCache.handle(new Request(url, { headers: { Range: "bytes=0-" } }), token);
    expect(response.status).toBe(206);
    expect(response.headers.get("content-range")).toBe(`bytes 0-${bytes.length - 1}/${bytes.length * 4}`);
    expect(Buffer.from(await response.arrayBuffer())).toEqual(bytes);
    expect(net.fetch).toHaveBeenCalledTimes(1);
  });

  test("finds a fully cached track without resolving its provider again", async () => {
    const bytes = Buffer.alloc(128 * 1024, 3);
    net.fetch.mockResolvedValue(new Response(bytes, {
      status: 206,
      headers: { "content-range": `bytes 0-${bytes.length - 1}/${bytes.length}` },
    }));
    const resolution = {
      url: "https://media.test/full",
      cacheKey: "youtubeMusic:offline:140",
      requestKey: "youtubeMusic:offline",
      providerId: "youtubeMusic",
      requestedQuality: "high",
      mimeType: "audio/mp4",
      headers: {},
    };
    await streamCache.prefetch(resolution, bytes.length);
    streamCache.configure(directory, 64);
    expect(streamCache.findComplete("youtubeMusic:offline", { preferAnyQuality: true })).toMatchObject({
      cached: true,
      providerId: "youtubeMusic",
      contentLength: bytes.length,
    });
  });
});
