"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const clock = require("../timer.js");

test("target is Beijing midnight entering 2027", () => {
  assert.equal(clock.TARGET_MS, Date.parse("2027-01-01T00:00:00+08:00"));
  assert.equal(new Date(clock.TARGET_MS).toISOString(), "2026-12-31T16:00:00.000Z");
  assert.equal(clock.YEAR_MS, 365 * clock.DAY_MS);
});

test("counts hours remaining on the morning of December 31, 2026", () => {
  const snapshot = clock.getSnapshot(Date.parse("2026-12-31T10:00:00+08:00"));
  assert.equal(snapshot.celebration, false);
  assert.equal(snapshot.days, 0);
  assert.equal(snapshot.hours, 14);
  assert.equal(snapshot.minutes, 0);
  assert.equal(snapshot.seconds, 0);
  assert.ok(snapshot.progress > 99.8 && snapshot.progress < 100);
});

test("counts down to the final second", () => {
  const snapshot = clock.getSnapshot(clock.TARGET_MS - 1000);
  assert.equal(snapshot.celebration, false);
  assert.equal(snapshot.days, 0);
  assert.equal(snapshot.hours, 0);
  assert.equal(snapshot.minutes, 0);
  assert.equal(snapshot.seconds, 1);
});

test("midnight flips to the celebration state at zero", () => {
  const snapshot = clock.getSnapshot(clock.TARGET_MS);
  assert.equal(snapshot.celebration, true);
  assert.equal(snapshot.days, 0);
  assert.equal(snapshot.hours, 0);
  assert.equal(snapshot.minutes, 0);
  assert.equal(snapshot.seconds, 0);
  assert.equal(snapshot.progress, 100);
  assert.equal(snapshot.percentText, "100.0%");
});

test("after arrival it counts time elapsed in 2027", () => {
  const elapsed = clock.DAY_MS + 60 * 60 * 1000 + 60 * 1000 + 1000;
  const snapshot = clock.getSnapshot(clock.TARGET_MS + elapsed);
  assert.equal(snapshot.celebration, true);
  assert.equal(snapshot.days, 1);
  assert.equal(snapshot.hours, 1);
  assert.equal(snapshot.minutes, 1);
  assert.equal(snapshot.seconds, 1);
});

test("year progress is bounded and reaches 50 percent at midyear", () => {
  const start = clock.getSnapshot(Date.parse("2026-01-01T00:00:00+08:00"));
  const middle = clock.getSnapshot(Date.parse("2026-07-02T12:00:00+08:00"));
  const past = clock.getSnapshot(Date.parse("2028-01-01T00:00:00+08:00"));
  assert.equal(start.progress, 0);
  assert.equal(middle.progress, 50);
  assert.equal(past.progress, 100);
});

test("units are zero padded", () => {
  assert.equal(clock.pad2(0), "00");
  assert.equal(clock.pad2(7), "07");
  assert.equal(clock.pad2(12), "12");
});
