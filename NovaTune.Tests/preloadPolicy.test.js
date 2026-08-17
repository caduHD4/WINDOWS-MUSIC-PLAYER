const { targetBytesForDistance } = require("../main/metrofuse/preloadPolicy");

test("preload priority decreases with queue distance", () => {
  const bitrate = 256000;
  expect(targetBytesForDistance(1, bitrate)).toBeGreaterThan(targetBytesForDistance(2, bitrate));
  expect(targetBytesForDistance(2, bitrate)).toBeGreaterThan(targetBytesForDistance(3, bitrate));
});

test("preload target is bounded for unknown and extreme bitrates", () => {
  expect(targetBytesForDistance(1, null)).toBe(1024 * 1024);
  expect(targetBytesForDistance(1, 999999999)).toBe(5 * 1024 * 1024);
  expect(targetBytesForDistance(5, 1000)).toBe(512 * 1024);
});
