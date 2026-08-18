"use strict";

const DEFAULT_TIMEOUT_MS = 25_000;
const USER_AGENT = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131 Safari/537.36";

async function request(url, options = {}) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(new Error("HTTP request timed out")), options.timeoutMs || DEFAULT_TIMEOUT_MS);
  const signal = options.signal
    ? AbortSignal.any([options.signal, controller.signal])
    : controller.signal;
  try {
    return await fetch(url, {
      ...options,
      signal,
      headers: {
        "User-Agent": USER_AGENT,
        Accept: "application/json,text/plain,*/*",
        ...(options.headers || {}),
      },
    });
  } finally {
    clearTimeout(timeout);
  }
}

async function json(url, options = {}) {
  const response = await request(url, options);
  const text = await response.text();
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${text.slice(0, 180)}`);
  if (!text.trim()) throw new Error("Server returned an empty response");
  try { return JSON.parse(text); }
  catch (_) { throw new Error(`Server returned invalid JSON: ${text.slice(0, 120)}`); }
}

function splitEndpoints(value) {
  return String(value || "")
    .split(/[\s,;]+/)
    .map((entry) => entry.trim().replace(/\/$/, ""))
    .filter((entry) => /^https?:\/\//i.test(entry));
}

module.exports = { request, json, splitEndpoints, USER_AGENT };
