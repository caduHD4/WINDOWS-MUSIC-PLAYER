"use strict";

function targetBytesForDistance(distance, bitrate) {
  const seconds = distance === 1 ? 30 : distance === 2 ? 18 : 10;
  const estimated = bitrate ? Math.ceil((bitrate / 8) * seconds) : 1024 * 1024;
  return Math.max(512 * 1024, Math.min(5 * 1024 * 1024, estimated));
}

module.exports = { targetBytesForDistance };
