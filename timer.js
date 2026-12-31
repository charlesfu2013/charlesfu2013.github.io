/*
 * 2027 countdown clock — Beijing time (UTC+8).
 * Shared by the browser page and the Node test suite.
 */
(function (root, factory) {
  "use strict";

  const api = factory();

  if (typeof module === "object" && module.exports) {
    module.exports = api;
  }

  if (root) {
    root.Countdown2027 = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const TARGET_MS = Date.parse("2027-01-01T00:00:00+08:00");
  const YEAR_START_MS = Date.parse("2026-01-01T00:00:00+08:00");
  const YEAR_MS = TARGET_MS - YEAR_START_MS;
  const DAY_MS = 24 * 60 * 60 * 1000;
  const HOUR_MS = 60 * 60 * 1000;
  const MINUTE_MS = 60 * 1000;
  const SECOND_MS = 1000;

  function pad2(value) {
    return String(value).padStart(2, "0");
  }

  function getSnapshot(now) {
    const timestamp = Number.isFinite(now) ? now : Date.now();
    const celebration = timestamp >= TARGET_MS;
    const distance = Math.abs(celebration ? timestamp - TARGET_MS : TARGET_MS - timestamp);

    const days = Math.floor(distance / DAY_MS);
    const hours = Math.floor((distance % DAY_MS) / HOUR_MS);
    const minutes = Math.floor((distance % HOUR_MS) / MINUTE_MS);
    const seconds = Math.floor((distance % MINUTE_MS) / SECOND_MS);
    const progress = Math.min(100, Math.max(0, ((timestamp - YEAR_START_MS) / YEAR_MS) * 100));
    const displayProgress = celebration ? 100 : Math.min(99.9, progress);

    return {
      celebration,
      days,
      hours,
      minutes,
      seconds,
      progress,
      percent: displayProgress,
      percentText: displayProgress.toFixed(1) + "%",
    };
  }

  function initClock() {
    if (typeof document === "undefined") {
      return null;
    }

    const els = {
      days: document.getElementById("days"),
      hours: document.getElementById("hours"),
      minutes: document.getElementById("minutes"),
      seconds: document.getElementById("seconds"),
      grid: document.getElementById("timer-grid"),
      progressLabel: document.getElementById("progress-label"),
      progressValue: document.getElementById("progress-value"),
      progressTrack: document.getElementById("progress-track"),
      progressFill: document.getElementById("progress-fill"),
    };

    if (!els.days || !els.hours || !els.minutes || !els.seconds) {
      return null;
    }

    const root = document.documentElement;
    const reduceMotion = typeof window.matchMedia === "function"
      ? window.matchMedia("(prefers-reduced-motion: reduce)")
      : null;
    let lastState = null;
    let lastSecondsText = null;
    let timerId = null;

    function render() {
      const snapshot = getSnapshot(Date.now());
      const state = snapshot.celebration ? "celebration" : "before";
      const secondsText = pad2(snapshot.seconds);

      if (state !== lastState) {
        lastState = state;
        root.dataset.state = state;

        if (els.grid) {
          els.grid.setAttribute(
            "aria-label",
            snapshot.celebration ? "2027 年已经到来的时长" : "距离 2027 年元旦的倒计时"
          );
        }

        document.dispatchEvent(new CustomEvent("countdown:statechange", {
          detail: { celebration: snapshot.celebration },
        }));
      }

      els.days.textContent = pad2(snapshot.days);
      els.hours.textContent = pad2(snapshot.hours);
      els.minutes.textContent = pad2(snapshot.minutes);
      els.seconds.textContent = secondsText;

      if (secondsText !== lastSecondsText) {
        lastSecondsText = secondsText;
        if (!reduceMotion || !reduceMotion.matches) {
          els.seconds.classList.remove("is-ticking");
          void els.seconds.offsetWidth;
          els.seconds.classList.add("is-ticking");
        }
      }

      const progress = snapshot.percent;
      const progressText = snapshot.percentText;

      if (els.progressLabel) {
        els.progressLabel.textContent = snapshot.celebration ? "2026 → 2027 · 已抵达" : "2026 已走过";
      }
      if (els.progressValue) {
        els.progressValue.textContent = progressText;
      }
      if (els.progressFill) {
        els.progressFill.style.width = progress.toFixed(1) + "%";
      }
      if (els.progressTrack) {
        els.progressTrack.setAttribute("aria-valuenow", progress.toFixed(1));
        els.progressTrack.setAttribute(
          "aria-valuetext",
          snapshot.celebration ? "已抵达 2027" : "2026 已走过 " + progressText
        );
        els.progressTrack.setAttribute("aria-label", snapshot.celebration ? "2027 年进度" : "2026 年进度");
      }
    }

    function scheduleNextTick() {
      const now = Date.now();
      const delay = Math.max(80, SECOND_MS - (now % SECOND_MS) + 18);
      timerId = window.setTimeout(function () {
        render();
        scheduleNextTick();
      }, delay);
    }

    render();
    scheduleNextTick();

    document.addEventListener("visibilitychange", function () {
      if (!document.hidden) {
        window.clearTimeout(timerId);
        render();
        scheduleNextTick();
      }
    });

    return { render, stop: function () { window.clearTimeout(timerId); } };
  }

  return {
    TARGET_MS,
    YEAR_START_MS,
    YEAR_MS,
    DAY_MS,
    pad2,
    getSnapshot,
    ui: initClock(),
  };
});
