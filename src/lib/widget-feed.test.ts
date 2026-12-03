import test from "node:test";
import assert from "node:assert/strict";
import { buildWidgetSnapshot } from "./widget-feed.ts";

test("widget feed assembles changing timetable with links, meal checkpoints (14:00/18:00/21:00), calorie budget, goals, and motivation", () => {
  const date = "2026-12-03";
  const snapshot = buildWidgetSnapshot({
    date,
    timeZone: "Asia/Kolkata",
    email: "cvamsik99@gmail.com",
    now: Date.parse("2026-12-03T09:30:00+05:30"),
    trackerRows: {
      prefs: {
        goalCategory: "career",
        goalTitle: "Land Founding SWE Role",
        dailyMetricLabel: "Outreach & Apps",
        dailyMetricTarget: 3,
      },
      goal: {
        metricByDay: {
          "2026-12-01": 4,
          "2026-12-02": 3,
          "2026-12-03": 2,
        },
        milestonesByCategory: {
          career: [
            { id: "m1", title: "Ship npm CLIs", done: true, doneAt: "2026-11-28" },
            { id: "m2", title: "Book 5 screens", done: false, doneAt: null },
          ],
        },
      },
      todos: [
        {
          id: "t1",
          text: "Send Langfuse observability PR",
          done: false,
          date: "2026-12-03",
          priority: "P1",
          tag: "Deep Work",
          createdAt: 100,
        },
        {
          id: "t2",
          text: "Completed old task",
          done: true,
          date: "2026-12-03",
          priority: "P2",
          tag: "Work",
          createdAt: 50,
        },
      ],
      "plan:blocks": {
        "custom-1": {
          id: "custom-1",
          date,
          startLocal: "17:00",
          durationMinutes: 45,
          timeZone: "Asia/Kolkata",
          kind: "event",
          title: "Founder coffee chat",
          updatedAt: 1,
        },
      },
      "nutrition:programs": {
        prog1: {
          id: "prog1",
          startDate: "2026-12-01",
          mode: "manual",
          goal: "loss",
          updatedAt: 10,
          days: Array.from({ length: 7 }, () => ({
            energy: 1850,
            protein: 150,
            carbs: 180,
            fat: 55,
          })),
        },
      },
      "motivation:custom": [
        { id: "q1", text: "Ship proof, not excuses.", tag: "Mine", createdAt: 10 },
      ],
      "motivation:favs": ["Ship proof, not excuses.", "Consistent days compound."],
    },
    healthRecords: [
      {
        id: "steps-1",
        type: "steps",
        date,
        value: 5420,
        unit: "count",
        source: "Health Connect",
        measuredAt: "2026-12-03T09:00:00+05:30",
        updatedAt: 100,
      },
      {
        id: "cal-1",
        type: "calories_consumed",
        date,
        value: 1120,
        unit: "kcal",
        source: "Health Connect",
        measuredAt: "2026-12-03T09:00:00+05:30",
        updatedAt: 100,
      },
    ],
  });

  assert.equal(snapshot.date, date);
  assert.ok(snapshot.timetable.length >= 8);
  const startupSlot = snapshot.timetable.find((b) =>
    b.title.toLowerCase().includes("startup"),
  );
  assert.ok(startupSlot, "startup applications slot exists");
  assert.ok(startupSlot.links.some((l) => l.url.startsWith("https://")));
  assert.ok(snapshot.timetable.some((b) => b.title === "Founder coffee chat"));

  // Meal checkpoints match 14:00, 18:00, 21:00 and deduplicated Lunch frame
  assert.deepEqual(
    snapshot.mealReminders.map((m) => `${m.slot}@${m.time}`),
    ["lunch@14:00", "snack@18:00", "dinner@21:00"],
  );
  assert.equal(
    snapshot.timetable.filter((b) => b.title.toLowerCase() === "lunch").length,
    1,
  );

  // Calorie budget & Health Connect summary
  assert.equal(snapshot.health.calorieBudget, 1850);
  assert.equal(snapshot.health.serverSteps, 5420);
  assert.equal(snapshot.health.serverCaloriesConsumed, 1120);

  // Open todos exclude completed ones
  assert.equal(snapshot.todos.length, 1);
  assert.equal(snapshot.todos[0].id, "t1");
  assert.ok(snapshot.todos[0].url.includes("task=t1"));

  // Goal streak (Dec 1 & Dec 2 hit >= 3, Dec 3 at 2 -> streak 2)
  assert.equal(snapshot.goal.title, "Land Founding SWE Role");
  assert.equal(snapshot.goal.dailyMetricToday, 2);
  assert.equal(snapshot.goal.dailyMetricTarget, 3);
  assert.equal(snapshot.goal.streakDays, 2);
  assert.equal(snapshot.goal.milestonesDone, 1);
  assert.equal(snapshot.goal.milestonesTotal, 2);
  assert.equal(snapshot.goal.nextMilestone, "Book 5 screens");

  // Motivation deck deduplicates entries
  assert.equal(
    snapshot.motivation.deck.filter((q) => q === "Ship proof, not excuses.")
      .length,
    1,
  );
  assert.ok(snapshot.motivation.deck.includes("Consistent days compound."));
});

test("widget feed Sunday routine has no study blocks and falls back to 2000 kcal budget", () => {
  const snapshot = buildWidgetSnapshot({
    date: "2026-12-06",
    timeZone: "Asia/Kolkata",
    email: "cvamsik99@gmail.com",
    now: Date.parse("2026-12-06T10:00:00+05:30"),
    trackerRows: {},
    healthRecords: [],
  });

  assert.equal(snapshot.health.calorieBudget, 2000);
  assert.equal(snapshot.sprintFocus, null);
  assert.ok(
    !snapshot.timetable.some((b) => b.kind === "study"),
    "Sunday has no career work/study blocks",
  );
  assert.equal(snapshot.mealReminders.length, 3);
});

test("non-owner user receives zero Vamsi sprint data and expands custom timetable + targets", () => {
  const date = "2026-12-03";
  const snapshot = buildWidgetSnapshot({
    date,
    timeZone: "America/New_York",
    email: "alex@example.com",
    now: Date.parse("2026-12-03T10:00:00-05:00"),
    trackerRows: {
      prefs: {
        goalCategory: "fitness",
        goalTitle: "Run 10K under 50m",
        stepGoal: 12000,
        calorieBudget: 2300,
      },
      "timetable:template": {
        "custom-block-1": {
          id: "custom-block-1",
          title: "Tempo Run Prep",
          subtitle: "Warm up + drills",
          startLocal: "07:00",
          durationMinutes: 45,
          days: [4],
          kind: "health",
          links: [{ label: "Training Plan", url: "https://example.com/plan" }],
          enabled: true,
          updatedAt: 100,
        },
      },
    },
    healthRecords: [],
  });

  assert.equal(snapshot.isOwner, false);
  assert.equal(snapshot.sprintFocus, null);
  assert.equal(snapshot.health.stepGoal, 12000);
  assert.equal(snapshot.health.calorieBudget, 2300);
  assert.equal(snapshot.goal.category, "fitness");

  const dumped = JSON.stringify(snapshot).toLowerCase();
  for (const ownerTerm of [
    "cvamsi",
    "docita",
    "langfuse",
    "rls-rehearsal",
    "study.buildora",
    "vitamin b12",
    "trojan-horse",
  ]) {
    assert.equal(dumped.includes(ownerTerm), false, `leaked ${ownerTerm}`);
  }
  const runBlock = snapshot.timetable.find((b) => b.title === "Tempo Run Prep");
  assert.ok(runBlock);
  assert.equal(runBlock.url, "https://example.com/plan");
});
