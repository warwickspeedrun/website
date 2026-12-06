const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { eventPhase, countdownTarget, formatCountdown, visibleInPhase, milestoneStates, nextDelay, readEvent } = require("../assets/event.js");
const event = { opens: 1000, closes: 2000, starts: 3000, ends: 4000, schedulePublished: false, signupAvailable: true };

test("every boundary transitions at the configured instant", () => {
    for (const [now, phase] of [[0, "upcoming"], [999, "upcoming"], [1000, "sub"], [1999, "sub"], [2000, "sub-closed"], [2999, "sub-closed"], [3000, "during"], [3999, "during"], [4000, "after"]]) {
        assert.equal(eventPhase(event, now), phase);
    }
});

test("manual schedule publication and legacy null opening", () => {
    assert.equal(eventPhase({...event, schedulePublished: true}, 2000), "schedule");
    assert.equal(eventPhase({...event, schedulePublished: true}, 1500), "sub");
    assert.equal(eventPhase({...event, opens: null}, 0), "sub");
});

test("countdown target follows phase; live event still schedules end transition", () => {
    for (const [phase, target] of [["upcoming", 1000], ["sub", 2000], ["sub-closed", 3000], ["schedule", 3000], ["during", null], ["after", null]]) assert.equal(countdownTarget(event, phase), target);
    assert.equal(nextDelay(event, 1999, 2000), 1);
    assert.equal(nextDelay(event, 3999, null), 1);
    assert.equal(nextDelay(event, 4000, null), null);
    assert.equal(nextDelay({ ...event, opens: null, closes: 90_000_000, starts: 100_000_000, ends: 200_000_000 }, 0, 90_000_000), 60_000);
});

test("countdown never displays negative or empty durations", () => {
    assert.equal(formatCountdown(-1), "0 seconds");
    assert.equal(formatCountdown(1), "1 second");
    assert.equal(formatCountdown(61_000), "1 minute and 1 second");
    assert.equal(formatCountdown(8 * 86_400_000 + 3600_000), "8 days");
});

test("phase membership is exact and milestones are independent", () => {
    assert.equal(visibleInPhase("sub sub-closed", "sub-closed"), true);
    assert.equal(visibleInPhase("sub-closed", "sub"), false);
    assert.deepEqual(milestoneStates(event, "upcoming"), { opens: "pending", closes: "pending", schedule: "pending", event: "pending" });
    assert.deepEqual(milestoneStates({...event, schedulePublished: true}, "after"), { opens: "past", closes: "past", schedule: "past", event: "past" });
    assert.equal(milestoneStates(event, "during").schedule, "pending");
});

test("readEvent rejects invalid dates and preserves null opening", () => {
    const dataset = { submissionsOpen: "", submissionsClose: "2026-01-31T23:59:00Z", eventStart: "2026-02-14T10:00:00Z", eventEnd: "2026-02-15T21:00:00Z", schedulePublished: "true", signupAvailable: "true" };
    assert.equal(readEvent({ dataset }).opens, null);
    assert.equal(readEvent({ dataset }).schedulePublished, true);
    assert.equal(readEvent({ dataset }).signupAvailable, true);
    assert.equal(readEvent({ dataset: {...dataset, eventStart: "invalid"} }), null);
});

test("annual links can be null without publishing unavailable actions", () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "wasd-event-"));
    try {
        for (const dir of ["scripts", "data"]) fs.mkdirSync(path.join(root, dir));

        for (const file of ["scripts/sync-event.cjs", "config.toml", "redirects.conf"]) {
            fs.copyFileSync(path.join(__dirname, "..", file), path.join(root, file));
        }

        const fixture = JSON.parse(fs.readFileSync(path.join(__dirname, "../data/event.json"), "utf8"));
        const routes = { signup: "signup", donate: "donate", schedule: "schedule", volunteer: "volunteer", contribute: "volunteer" };
        const keys = ["signup", "schedule", "donate", "volunteer"];
        const available = Object.fromEntries(keys.map(key => [key, `https://example.com/${key}`]));

        for (const links of [available, ...keys.map(key => ({...available, [key]: null})), Object.fromEntries(keys.map(key => [key, null]))]) {
            for (const published of [true, false]) {
                fs.writeFileSync(path.join(root, "data/event.json"), JSON.stringify({...fixture, schedule_published: published, links}));
                execFileSync(process.execPath, [path.join(root, "scripts/sync-event.cjs")]);

                const config = fs.readFileSync(path.join(root, "config.toml"), "utf8");
                const redirects = fs.readFileSync(path.join(root, "redirects.conf"), "utf8");
                const showSchedule = published && links.schedule !== null;

                assert.ok(config.includes(`show_schedule = ${showSchedule}`));

                for (const key of ["signup", "donate", "volunteer"]) assert.ok(config.includes(`has_${key} = ${links[key] !== null}`));

                for (const [route, key] of Object.entries(routes)) {
                    const status = links[key] === null ? "404" : `302 "${links[key]}"`;
                    assert.ok(redirects.includes(`/${route} {\n    add_header Cache-Control "no-store" always;\n    return ${status};`));
                }
                const scheduleEvent = {...event, schedulePublished: showSchedule, signupAvailable: links.signup !== null};

                assert.equal(milestoneStates(scheduleEvent, "sub").opens, links.signup === null ? "pending" : "current");
                assert.equal(milestoneStates(scheduleEvent, "after").opens, "past");
                assert.equal(eventPhase(scheduleEvent, 2500), showSchedule ? "schedule" : "sub-closed");
                assert.equal(milestoneStates(scheduleEvent, "during").schedule, showSchedule ? "past" : "pending");
                assert.equal(milestoneStates(scheduleEvent, "after").schedule, showSchedule ? "past" : "pending");

                execFileSync(process.execPath, [path.join(root, "scripts/sync-event.cjs"), "--check"]);
            }
        }
    } finally {
        fs.rmSync(root, { recursive: true, force: true });
    }
});
