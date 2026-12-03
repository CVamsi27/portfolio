import assert from "node:assert/strict";
import test from "node:test";
import {
  dueCustomTelegramMessages,
  dueTimetableTelegramAlerts,
  renderTelegramTemplate,
  validBotToken,
  validCustomTelegramMessage,
  validTimeZone,
} from "./user-telegram.ts";
import type { TimetableTemplateBlock } from "./custom-timetable.ts";

test("validBotToken and validTimeZone reject invalid formats", () => {
  assert.equal(
    validBotToken("123456789:AAH_abcdefghijklmnopqrstuvwxyz123"),
    true,
  );
  assert.equal(validBotToken("bad token"), false);
  assert.equal(validBotToken("short"), false);
  assert.equal(validTimeZone("America/New_York"), true);
  assert.equal(validTimeZone("Mars/Olympus"), false);
});

test("renderTelegramTemplate replaces placeholders safely", () => {
  const out = renderTelegramTemplate(
    "{{date}} | Goal: {{goal}} | Steps: {{steps}} | Food: {{calories}} | Next: {{next_block}}",
    {
      date: "2026-12-03",
      goal: "Ship v2",
      steps: 6420,
      calories: 1450,
      nextBlock: "Deep Focus",
    },
  );
  assert.equal(
    out,
    "2026-12-03 | Goal: Ship v2 | Steps: 6,420 | Food: 1450 kcal | Next: Deep Focus",
  );
});

test("dueCustomTelegramMessages and dueTimetableTelegramAlerts fire only inside window", () => {
  const rule = {
    id: "r1",
    title: "Evening check-in",
    message: "Goal check: {{goal}} ({{steps}} steps)",
    time: "18:00",
    days: [4], // 2026-12-03 is Thursday
    linkLabel: "Open NOVA",
    linkUrl: "/hub",
    enabled: true,
    updatedAt: 1,
  };
  assert.equal(validCustomTelegramMessage(rule), true);

  const nowDue = Date.parse("2026-12-03T18:05:00Z");
  const due = dueCustomTelegramMessages({
    rules: [rule],
    timeZone: "UTC",
    now: nowDue,
    recipientScope: "user-1",
    vars: { goal: "Consistent days", steps: 5000 },
  });
  assert.equal(due.length, 1);
  assert.match(due[0].text, /Evening check-in · 18:00/);
  assert.match(due[0].text, /Goal check: Consistent days \(5,000 steps\)/);
  assert.match(due[0].text, /https:\/\/personal\.buildora\.work\/hub/);

  const tooLate = dueCustomTelegramMessages({
    rules: [rule],
    timeZone: "UTC",
    now: Date.parse("2026-12-03T18:30:00Z"),
    recipientScope: "user-1",
    vars: {},
  });
  assert.equal(tooLate.length, 0);

  const block: TimetableTemplateBlock = {
    id: "b1",
    title: "Deep Work",
    startLocal: "09:00",
    durationMinutes: 60,
    days: [4],
    kind: "focus",
    links: [{ label: "Focus", url: "/plan?view=focus" }],
    enabled: true,
    updatedAt: 1,
  };
  const ttDue = dueTimetableTelegramAlerts({
    blocks: [block],
    timeZone: "UTC",
    now: Date.parse("2026-12-03T09:04:00Z"),
    recipientScope: "user-1",
  });
  assert.equal(ttDue.length, 1);
  assert.match(ttDue[0].text, /NOVA timetable · 09:00/);
});
