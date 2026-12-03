// One place that talks to the network. Every failure becomes an Error that names the
// host and what went wrong, so the page can say exactly which source is down.

export class SourceError extends Error {
  constructor(message, { cause } = {}) {
    super(message, { cause });
    this.name = "SourceError";
  }
}

export async function fetchJson(url, { timeoutMs = 20000 } = {}) {
  const host = new URL(url).host;
  let res;
  try {
    res = await fetch(url, {
      signal: AbortSignal.timeout(timeoutMs),
      headers: { accept: "application/json", "user-agent": "rx-price-tracker/0.1" },
    });
  } catch (err) {
    const why = err?.name === "TimeoutError" ? `no answer within ${timeoutMs / 1000}s` : err?.cause?.code || err?.message || String(err);
    throw new SourceError(`${host}: ${why}`, { cause: err });
  }
  if (!res.ok) {
    throw new SourceError(`${host} answered HTTP ${res.status}`);
  }
  try {
    return await res.json();
  } catch (err) {
    throw new SourceError(`${host} sent something that is not JSON`, { cause: err });
  }
}
