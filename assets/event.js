const SECOND = 1000;
const MINUTE = 60 * SECOND;
const DAY = 24 * 60 * MINUTE;

function eventPhase(event, now) {
    if (event.opens !== null && now < event.opens) return "upcoming";
    if (now < event.closes) return "sub";
    if (now < event.starts) return event.schedulePublished ? "schedule" : "sub-closed";
    if (now < event.ends) return "during";
    return "after";
}

function countdownTarget(event, phase) {
    if (phase === "upcoming") return event.opens;
    if (phase === "sub") return event.closes;
    if (phase === "sub-closed" || phase === "schedule") return event.starts;
    return null;
}

function formatCountdown(distance) {
    let remaining = Math.max(0, Math.ceil(distance / SECOND));
    const units = [[86400, "day"], [3600, "hour"], [60, "minute"], [1, "second"]];
    const parts = [];
    for (const [size, name] of units) {
        const count = Math.floor(remaining / size);
        remaining %= size;
        if (count) parts.push(`${count} ${name}${count === 1 ? "" : "s"}`);
    }
    if (distance >= 7 * DAY) return parts[0];
    return parts.slice(0, 2).join(" and ") || "0 seconds";
}

function visibleInPhase(phases, phase) {
    return phases.split(/\s+/).includes(phase);
}

function milestoneStates(event, phase) {
    const before = phase === "upcoming";
    const submitting = phase === "sub";
    const during = phase === "during";
    const after = phase === "after";
    return {
        opens: before ? "pending" : submitting ? (event.signupAvailable ? "current" : "pending") : "past",
        closes: before || submitting ? "pending" : phase === "sub-closed" ? "current" : "past",
        schedule: before || submitting || !event.schedulePublished ? "pending" : phase === "schedule" ? "current" : "past",
        event: after ? "past" : during ? "current" : "pending",
    };
}

function nextDelay(event, now, target) {
    const future = [event.opens, event.closes, event.starts, event.ends].filter(time => time !== null && time > now);
    if (!future.length) return null;
    const next = Math.min(...future) - now;
    return Math.min(next, target !== null && target - now <= DAY ? SECOND : MINUTE);
}

function readEvent(body) {
    const data = body.dataset;
    const event = {
        opens: data.submissionsOpen ? Date.parse(data.submissionsOpen) : null,
        closes: Date.parse(data.submissionsClose),
        starts: Date.parse(data.eventStart),
        ends: Date.parse(data.eventEnd),
        schedulePublished: data.schedulePublished === "true",
        signupAvailable: data.signupAvailable === "true",
    };
    if (![event.closes, event.starts, event.ends].every(Number.isFinite) ||
        !(event.closes < event.starts && event.starts < event.ends) ||
        (event.opens !== null && !(Number.isFinite(event.opens) && event.opens < event.closes))) return null;
    return event;
}

// render hero first
function renderEvent(root, event, now, previousPhase) {
    const phase = eventPhase(event, now);
    const target = countdownTarget(event, phase);
    if (phase !== previousPhase) {
        for (const element of root.querySelectorAll("[data-phase]")) {
            element.hidden = !visibleInPhase(element.dataset.phase, phase);
        }
        const milestones = milestoneStates(event, phase);
        for (const element of root.querySelectorAll("[data-milestone]")) {
            const state = milestones[element.dataset.milestone];
            element.dataset.state = state;
            const status = element.querySelector("[data-milestone-state]");
            if (status) {
                status.textContent = state === "current" ? "Current" : state === "past" ? "Complete" : "Upcoming";
                status.hidden = false;
            }
            if (state === "current") element.setAttribute("aria-current", "step");
            else element.removeAttribute("aria-current");
        }
    }
    for (const element of root.querySelectorAll("[data-countdown]")) {
        element.hidden = target === null;
        element.textContent = target === null ? "" : formatCountdown(target - now);
    }
    return { phase, target };
}

function initEvent() {
    const event = readEvent(document.body);
    if (!event) return;
    let previousPhase;
    let timer;
    function update() {
        clearTimeout(timer);
        const now = Date.now();
        const { phase, target } = renderEvent(document, event, now, previousPhase);
        previousPhase = phase;
        const delay = nextDelay(event, now, target);
        if (delay !== null) timer = setTimeout(update, delay);
    }
    update();
    document.addEventListener("visibilitychange", () => {
        if (!document.hidden) update();
    });
    window.addEventListener("pageshow", update);
}

if (typeof document !== "undefined") {
    const event = readEvent(document.body);
    if (event) renderEvent(document, event, Date.now());
    document.addEventListener("DOMContentLoaded", initEvent, { once: true });
}
if (typeof module !== "undefined") {
    module.exports = { eventPhase, countdownTarget, formatCountdown, visibleInPhase, milestoneStates, nextDelay, readEvent };
}
