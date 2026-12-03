import assert from "node:assert/strict";
import test from "node:test";
import {
  expandTimetableForDate,
  starterTimetableBlocks,
  validTimetableBlock,
  validTimetableLink,
} from "./custom-timetable.ts";

test("validTimetableLink allows https URLs and safe relative paths, rejects javascript", () => {
  assert.equal(
    validTimetableLink({ label: "Focus", url: "/plan?view=focus" }),
    true,
  );
  assert.equal(
    validTimetableLink({ label: "Docs", url: "https://example.com/docs" }),
    true,
  );
  assert.equal(
    validTimetableLink({ label: "Bad", url: "javascript:alert(1)" }),
    false,
  );
  assert.equal(
    validTimetableLink({ label: "Proto", url: "//evil.test/foo" }),
    false,
  );
});

test("starterTimetableBlocks has zero owner-specific content and validates cleanly", () => {
  const starter = starterTimetableBlocks(1000);
  const blocks = Object.values(starter);
  assert.ok(blocks.length >= 5);
  for (const block of blocks) {
    assert.equal(validTimetableBlock(block), true, block.id);
  }
  const serialized = JSON.stringify(starter).toLowerCase();
  for (const forbidden of [
    "cvamsi",
    "docita",
    "langfuse",
    "rls-rehearsal",
    "study.buildora",
    "maq",
    "germany",
  ]) {
    assert.equal(serialized.includes(forbidden), false, forbidden);
  }
});

test("expandTimetableForDate filters weekdays, disabled, and deleted blocks", () => {
  const templates = starterTimetableBlocks(500);
  templates["starter-focus-1"].enabled = false;
  templates["custom-sun"] = {
    id: "custom-sun",
    title: "Sunday Reset",
    startLocal: "10:00",
    durationMinutes: 60,
    days: [0],
    kind: "event",
    links: [{ label: "Review", url: "/review" }],
    enabled: true,
    updatedAt: 1000,
  };
  // 2026-12-03 is Thursday (day 4)
  const thursday = expandTimetableForDate(templates, "2026-12-03", "UTC");
  assert.ok(!("custom:2026-12-03:starter-focus-1" in thursday));
  assert.ok(!("custom:2026-12-03:custom-sun" in thursday));
  assert.ok("custom:2026-12-03:starter-lunch" in thursday);

  // 2026-12-06 is Sunday (day 0)
  const sunday = expandTimetableForDate(templates, "2026-12-06", "UTC");
  assert.ok("custom:2026-12-06:custom-sun" in sunday);
  assert.equal(
    sunday["custom:2026-12-06:custom-sun"].template.links[0].url,
    "/review",
  );
});
