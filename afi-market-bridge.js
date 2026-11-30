/* AFI coordinated market-data bridge */
(function () {
  "use strict";

  const API = "https://afi-market-data.machariajohnwork.workers.dev/";
  const INITIAL_WAIT_SEC = 65;
  const PAIR_DELAY_MS = 9000;
  const FETCH_TIMEOUT_MS = 15000;
  const MIN_CANDLES = 210;

  const PAIRS = [
    ["EURUSD", "EUR/USD"],
    ["GBPUSD", "GBP/USD"],
    ["USDJPY", "USD/JPY"],
    ["USDCHF", "USD/CHF"],
    ["AUDUSD", "AUD/USD"],
    ["NZDUSD", "NZD/USD"],
    ["USDCAD", "USD/CAD"],
    ["XAUUSD", "XAU/USD"]
  ];

  const sleep = (ms, signal) =>
    new Promise((resolve, reject) => {
      if (signal?.aborted) return reject(new DOMException("Aborted", "AbortError"));
      const id = setTimeout(resolve, ms);
      signal?.addEventListener(
        "abort",
        () => {
          clearTimeout(id);
          reject(new DOMException("Aborted", "AbortError"));
        },
        { once: true }
      );
    });

  let activeController = null;

  async function loadCandles(symbol, signal) {
    const url =
      `${API}?action=candles&symbol=${encodeURIComponent(symbol)}` +
      `&interval=5min&outputsize=250`;

    const timeoutSignal = AbortSignal.timeout(FETCH_TIMEOUT_MS);
    const combinedSignal = signal
      ? AbortSignal.any([signal, timeoutSignal])
      : timeoutSignal;

    const response = await fetch(url, {
      cache: "no-store",
      signal: combinedSignal
    });

    const rawText = await response.text();
    let data = {};
    try {
      data = rawText ? JSON.parse(rawText) : {};
    } catch {
      if (!response.ok) {
        throw new Error(`HTTP ${response.status} from market data worker`);
      }
      throw new Error("Malformed JSON response from market data worker");
    }

    if (!response.ok) {
      throw new Error(data.error || `Market data request failed (HTTP ${response.status})`);
    }

    if (!Array.isArray(data.candles)) {
      throw new Error("Candle data is missing");
    }

    const candles = data.candles.map(c => ({
      time: c.datetime || c.time,
      open: Number(c.open),
      high: Number(c.high),
      low: Number(c.low),
      close: Number(c.close)
    }));

    if (candles.length < MIN_CANDLES) {
      throw new Error(`Only ${candles.length} candles received; ${MIN_CANDLES} required`);
    }

    for (const c of candles) {
      if (
        !c.time ||
        !Number.isFinite(c.open) ||
        !Number.isFinite(c.high) ||
        !Number.isFinite(c.low) ||
        !Number.isFinite(c.close) ||
        c.high < c.low ||
        c.close <= 0
      ) {
        throw new Error("Invalid candle data");
      }
    }

    return candles;
  }

  function renderResults(panel, results) {
    const nodes = results.map(r => {
      const p = document.createElement("p");
      p.textContent = r.success
        ? `${r.pair}: ${r.count} candles validated`
        : `${r.pair}: ERROR: ${r.error}`;
      p.style.color = r.success ? "#7cdbb2" : "#ff9b9b";
      return p;
    });
    panel.replaceChildren(...nodes);
  }

  window.cancelAnalysis = function () {
    if (activeController) {
      activeController.abort();
    }
  };

  window.runAnalysis = async function () {
    if (activeController) return;

    const panel = document.getElementById("analysis");
    const button = document.querySelector('button[onclick="runAnalysis()"]');
    if (!panel) return;

    const controller = new AbortController();
    activeController = controller;
    window.AFI_ANALYSIS_RUNNING = true;

    if (button) button.disabled = true;

    for (const id of ["sl", "tp", "rr"]) {
      const el = document.getElementById(id);
      if (el) el.textContent = "--";
    }

    const results = [];

    try {
      for (let remaining = INITIAL_WAIT_SEC; remaining > 0; remaining--) {
        panel.textContent =
          `Pausing price refresh to let the API rate limit reset. Starting in ${remaining}s...`;
        await sleep(1000, controller.signal);
      }

      for (let i = 0; i < PAIRS.length; i++) {
        const [pair, symbol] = PAIRS[i];

        const statusLine = document.createElement("p");
        statusLine.textContent = `Checking ${pair} (${i + 1} of ${PAIRS.length})...`;
        renderResults(panel, results);
        panel.prepend(statusLine);

        try {
          const candles = await loadCandles(symbol, controller.signal);
          results.push({ pair, success: true, count: candles.length });
        } catch (error) {
          if (error.name === "AbortError") throw error;
          results.push({
            pair,
            success: false,
            error: error.name === "TimeoutError" ? "Request timed out" : error.message
          });
        }

        renderResults(panel, results);

        if (i < PAIRS.length - 1) {
          await sleep(PAIR_DELAY_MS, controller.signal);
        }
      }

      const successful = results.filter(r => r.success).length;

      const summary = document.createElement("p");
      summary.className = "green";
      summary.textContent =
        `${successful} of ${PAIRS.length} instruments passed candle validation.`;
      panel.prepend(summary);

      const note = document.createElement("p");
      note.className = "muted";
      note.textContent =
        "Historical data validation only. Trading signals and automatic execution remain disabled until all required safety checks are connected.";
      panel.appendChild(note);
    } catch (error) {
      if (error.name === "AbortError") {
        const cancelled = document.createElement("p");
        cancelled.className = "muted";
        cancelled.textContent = "Analysis cancelled.";
        panel.prepend(cancelled);
      } else {
        panel.textContent = `Unexpected error: ${error.message}`;
      }
    } finally {
      activeController = null;
      window.AFI_ANALYSIS_RUNNING = false;
      if (button) button.disabled = false;
    }
  };
})();
