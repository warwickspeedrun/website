const { test } = require("node:test");
const assert = require("node:assert/strict");
const { duration, importSchedule } = require("../scripts/archive.cjs");
const edition = () => ({ id: "example", title: "Example event", starts_on: "2026-01-01", ends_on: "2026-01-02", venue: "Example", charity: "Example", sources: [], runs: [] });
const line = (id, overrides = {}) => ({ id, game: "Pokémon Red", category: "Any%", runners: [{ runnerName: "A Runner", profile: { username: "other", country: "GB" } }], console: "GB", estimate: "PT1H2M3S", position: id, ...overrides });
const schedule = (...lines) => ({ published: true, lines });

test("duration converts Oengus ISO duration including hours over 24", () => {
    assert.equal(duration("PT1H2M3S"), "01:02:03");
    assert.equal(duration("P1DT1H"), "25:00:00");
    assert.equal(duration("PT0S"), "00:00:00");
    assert.throws(() => duration("bogus"));
});

test("imports schedule order, co-op runners and skips setup blocks", () => {
    const result = importSchedule(edition(), schedule(line(3), { id: 2, setupBlock: true }, line(1, { runners: [{ runnerName: "A" }, { profile: { displayName: "B" } }] })));
    assert.equal(result.skipped, 1);
    assert.deepEqual(result.edition.runs.map(r => r.id), ["oengus-1", "oengus-3"]);
    assert.deepEqual(result.edition.runs[0].runners, ["A", "B"]);
    assert.equal(result.edition.runs[0].status, "scheduled");
    assert.equal(result.edition.runs[0].vod, null);
    assert.equal(JSON.stringify(result).includes("country"), false);
});

test("reimport retains manual edits, warns about changes and never deletes", () => {
    const first = importSchedule(edition(), schedule(line(1), line(2))).edition;
    first.runs[0].vod = "https://youtu.be/abcdefghijk";
    first.runs[0].status = "completed";
    const result = importSchedule(first, schedule(line(1, { game: "Changed" }), line(3)));
    assert.deepEqual(result.edition.runs.slice(0, 2), first.runs);
    assert.equal(result.added, 1);
    assert.equal(result.warnings.length, 2);
});

test("rejects invalid/duplicate IDs, unpublished and wrong edition schedules", () => {
    assert.throws(() => importSchedule(edition(), schedule(line(1), line(1))));
    assert.throws(() => importSchedule(edition(), { ...schedule(line(1)), published: false }));
    assert.throws(() => importSchedule({ ...edition(), sources: [{ label: "Schedule", url: "https://oengus.io/marathon/expected/schedule/main" }] }, { ...schedule(line(1)), marathonId: "wrong", slug: "main" }));
});
