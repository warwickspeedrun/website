const { test } = require('node:test');
const assert = require('node:assert/strict');
const { eventPhase, countdownTarget, formatCountdown, visibleInPhase, milestoneStates, nextDelay, readEvent } = require('../static/scripts/site.js');
const event = { opens: 1000, closes: 2000, starts: 3000, ends: 4000, schedulePublished: false };

test('every boundary transitions at the configured instant', () => {
    for (const [now, phase] of [[0, 'upcoming'], [999, 'upcoming'], [1000, 'sub'], [1999, 'sub'], [2000, 'sub-closed'], [2999, 'sub-closed'], [3000, 'during'], [3999, 'during'], [4000, 'after']]) {
        assert.equal(eventPhase(event, now), phase);
    }
});
test('manual schedule publication and legacy null opening', () => {
    assert.equal(eventPhase({...event, schedulePublished: true}, 2000), 'schedule');
    assert.equal(eventPhase({...event, schedulePublished: true}, 1500), 'sub');
    assert.equal(eventPhase({...event, opens: null}, 0), 'sub');
});
test('countdown target follows phase; live event still schedules end transition', () => {
    for (const [phase, target] of [['upcoming', 1000], ['sub', 2000], ['sub-closed', 3000], ['schedule', 3000], ['during', null], ['after', null]]) assert.equal(countdownTarget(event, phase), target);
    assert.equal(nextDelay(event, 1999, 2000), 1);
    assert.equal(nextDelay(event, 3999, null), 1);
    assert.equal(nextDelay(event, 4000, null), null);
    assert.equal(nextDelay({ ...event, opens: null, closes: 90_000_000, starts: 100_000_000, ends: 200_000_000 }, 0, 90_000_000), 60_000);
});
test('countdown never displays negative or empty durations', () => {
    assert.equal(formatCountdown(-1), '0 seconds');
    assert.equal(formatCountdown(1), '1 second');
    assert.equal(formatCountdown(61_000), '1 minute and 1 second');
    assert.equal(formatCountdown(8 * 86_400_000 + 3600_000), '8 days');
});
test('phase membership is exact and milestones are independent', () => {
    assert.equal(visibleInPhase('sub sub-closed', 'sub-closed'), true);
    assert.equal(visibleInPhase('sub-closed', 'sub'), false);
    assert.deepEqual(milestoneStates(event, 'upcoming'), { opens: 'pending', closes: 'pending', schedule: 'pending', event: 'pending' });
    assert.deepEqual(milestoneStates({...event, schedulePublished: true}, 'after'), { opens: 'past', closes: 'past', schedule: 'past', event: 'past' });
    assert.equal(milestoneStates(event, 'during').schedule, 'pending');
});
test('readEvent rejects invalid dates and preserves null opening', () => {
    const dataset = { submissionsOpen: '', submissionsClose: '2026-01-31T23:59:00Z', eventStart: '2026-02-14T10:00:00Z', eventEnd: '2026-02-15T21:00:00Z', schedulePublished: 'true' };
    assert.equal(readEvent({ dataset }).opens, null);
    assert.equal(readEvent({ dataset }).schedulePublished, true);
    assert.equal(readEvent({ dataset: {...dataset, eventStart: 'invalid'} }), null);
});
