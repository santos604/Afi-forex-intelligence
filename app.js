(function () {
  "use strict";

  const pairs = [
    "EURUSD",
    "GBPUSD",
    "USDJPY",
    "USDCHF",
    "AUDUSD",
    "USDCAD",
    "NZDUSD",
    "XAUUSD"
  ];

  const marketsEl = document.getElementById("markets");
  const analyzeBtn = document.getElementById("analyze");
  const stopBtn = document.getElementById("stop");
  const planTitle = document.getElementById("plan-title");
  const planCopy = document.getElementById("plan-copy");

  if (marketsEl) {
    marketsEl.innerHTML = pairs
      .map(
        (pair) =>
          `<div class="market" data-pair="${pair}"><b>${pair}</b><span>${
            pair === "XAUUSD" ? "Gold" : "Forex"
          } · Awaiting feed</span></div>`
      )
      .join("");
  }

  if (analyzeBtn) {
    analyzeBtn.addEventListener("click", () => {
      if (planTitle) planTitle.textContent = "Example plan: EURUSD";
      if (planCopy) {
        planCopy.textContent =
          "Illustrative only: a real signal requires broker price data, validated strategy rules and risk checks. No order has been sent.";
      }
    });
  }

  if (stopBtn) {
    stopBtn.addEventListener("click", () => {
      if (planTitle) planTitle.textContent = "Execution remains disabled";
      if (planCopy) {
        planCopy.textContent =
          "No live connection exists, so there are no AFI orders to stop.";
      }
    });
  }

  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("./sw.js").catch(() => {});
    });
  }
})();
