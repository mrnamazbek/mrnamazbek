import { test } from "node:test";
import assert from "node:assert/strict";
import {
  SPENDING_LIMIT_WINDOWS,
  getWindowStatusAsOf,
  isValidIsoDate,
  queryFactAsOf,
} from "../../src/features/studio/modules/fact-history/model";

test("fact history selects the episode effective on the requested date", () => {
  const [first, second] = SPENDING_LIMIT_WINDOWS;
  assert.equal(first.validUntil, "2026-03-20");
  assert.equal(second.validUntil, null);
  assert.deepEqual(queryFactAsOf("2026-03-09"), {
    status: "empty",
    asOfDate: "2026-03-09",
    label: "No fact yet",
    firstEffectiveDate: "2026-03-10",
    firstEpisodeId: "ep-1",
  });
  for (const [date, fact] of [
    ["2026-03-10", first],
    ["2026-03-19", first],
    ["2026-03-20", second],
    ["2026-12-31", second],
  ] as const) {
    assert.deepEqual(queryFactAsOf(date), { status: "found", asOfDate: date, fact });
  }
  assert.equal(getWindowStatusAsOf(first, "2026-03-20"), "superseded");
  assert.equal(getWindowStatusAsOf(second, "2026-03-20"), "active");
});

test("fact history accepts real calendar dates without timezone conversion", () => {
  assert.equal(isValidIsoDate("2024-02-29"), true);
  for (const date of ["", "0000-03-20", "2026-02-29", "2026-03-20T12:00:00Z"]) {
    assert.equal(queryFactAsOf(date).status, "invalid");
  }
});
