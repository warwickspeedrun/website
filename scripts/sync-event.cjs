const fs = require("node:fs");
const path = require("node:path");
const root = path.resolve(__dirname, "..");
const check = process.argv.includes("--check");
const event = JSON.parse(fs.readFileSync(path.join(root, "data/event.json"), "utf8"));
const timezone = "Europe/London";
const formatter = new Intl.DateTimeFormat("en-GB", {
    timeZone: timezone, day: "numeric", month: "short", year: "numeric",
});

function fail(message) { throw new Error(message); }
function timestamp(value, key) {
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/.test(value) || !Number.isFinite(Date.parse(value))) {
        fail(`${key} must be an ISO timestamp with an explicit timezone`);
    }
    const day = value.slice(0, 10);
    if (new Date(`${day}T12:00:00Z`).toISOString().slice(0, 10) !== day) fail(`Invalid calendar date in ${key}`);
    return Date.parse(value);
}

function dateOnly(value) {
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) fail("schedule_expected_on must be YYYY-MM-DD");
    const date = new Date(`${value}T12:00:00Z`);
    if (!Number.isFinite(+date) || date.toISOString().slice(0, 10) !== value) fail("Invalid schedule_expected_on");
    return date;
}

function parts(date) {
    return Object.fromEntries(formatter.formatToParts(new Date(date)).map(({type, value}) => [type, value]));
}

function ordinal(value) {
    const n = Number(value);
    return `${n}${n % 100 >= 11 && n % 100 <= 13 ? "th" : ({1: "st", 2: "nd", 3: "rd"}[n % 10] || "th")}`;
}

function label(date, year = false) {
    const p = parts(date);
    return `${ordinal(p.day)} ${p.month}${year ? ` ${p.year}` : ""}`;
}

function range(start, end) {
    const a = parts(start), b = parts(end);
    if (a.year === b.year && a.month === b.month) {
        return a.day === b.day ? label(start) : `${a.day}-${ordinal(b.day)} ${b.month}`;
    }
    return `${label(start, a.year !== b.year)} - ${label(end, a.year !== b.year)}`;
}

function url(value, key) {
    // only https and safe characters in quoted nginx return
    if (typeof value !== "string" || /[\s"'\\$;{}#]/.test(value)) fail(`Invalid URL: ${key}`);

    const parsed = new URL(value);
    if (parsed.protocol !== "https:" || parsed.username || parsed.password) fail(`Expected HTTPS URL: ${key}`);
    return value;
}

function replaceBlock(file, name, body) {
    const target = path.join(root, file);
    const original = fs.readFileSync(target, "utf8");
    const begin = `# BEGIN GENERATED ${name}`, end = `# END GENERATED ${name}`;
    const startIndex = original.indexOf(begin), endIndex = original.indexOf(end);

    if (startIndex < 0 || endIndex < startIndex || original.lastIndexOf(begin) !== startIndex || original.lastIndexOf(end) !== endIndex) fail(`Missing or duplicate generated block in ${file}`);
    const next = original.slice(0, startIndex) + `${begin}\n${body}\n${end}` + original.slice(endIndex + end.length);

    if (original === next) return;
    if (check) {
        console.error(`${file} is out of date; run npm run event`);
        process.exitCode = 1;
    } else fs.writeFileSync(target, next);
}

if (!Number.isInteger(event.year) || event.year < 2016) fail("Invalid event year");

if (typeof event.schedule_published !== "boolean") fail("schedule_published must be boolean");

const opens = event.submissions_open_at === null ? null : timestamp(event.submissions_open_at, "submissions_open_at");
const closes = timestamp(event.submissions_close_at, "submissions_close_at");
const starts = timestamp(event.starts_at, "starts_at");
const ends = timestamp(event.ends_at, "ends_at");
const expected = dateOnly(event.schedule_expected_on);

if (!(closes < starts && starts < ends && (opens === null || opens < closes))) fail("Event timestamps are not in chronological order");

if (Number(parts(starts).year) !== event.year) fail("Event year does not match the start date in Europe/London");

if (typeof event.venue !== "string" || !event.venue.trim() || /[\x00-\x1f]/.test(event.venue)) fail("Invalid venue");

url(event.venue_url, "venue_url");
for (const key of ["signup", "schedule", "donate", "volunteer"]) {
    if (event.links[key] !== null) url(event.links[key], key);
}

// keep config.extra available throughout templates
const extra = {
    event_year: String(event.year),
    submissions_open_time: event.submissions_open_at ?? "",
    submissions_open_date: opens === null ? "-" : label(opens, parts(opens).year !== String(event.year)),
    sub_close_time: event.submissions_close_at, subs_close_date: label(closes, parts(closes).year !== String(event.year)),
    schedule_release_date: label(expected, parts(expected).year !== String(event.year)), show_schedule: event.schedule_published && event.links.schedule !== null,
    has_signup: event.links.signup !== null, has_donate: event.links.donate !== null, has_volunteer: event.links.volunteer !== null,
    countdown_time: event.starts_at, end_time: event.ends_at,
    event_date_range: range(starts, ends),
    campus_location: event.venue, campus_location_url: event.venue_url,
};
replaceBlock("config.toml", "EVENT", Object.entries(extra).map(([key, value]) => `${key} = ${JSON.stringify(value)}`).join("\n"));
const redirects = { signup: event.links.signup, donate: event.links.donate, schedule: event.links.schedule, volunteer: event.links.volunteer, contribute: event.links.volunteer };
replaceBlock("redirects.conf", "EVENT", Object.entries(redirects).map(([route, destination]) =>
    `location ${route === "volunteer" || route === "contribute" ? "" : "= "}/${route} {\n    add_header Cache-Control "no-store" always;\n    return ${destination === null ? "404" : `302 "${destination}"`};\n}`).join("\n\n"));
