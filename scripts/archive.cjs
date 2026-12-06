const fs = require("node:fs");
const path = require("node:path");
const root = path.resolve(__dirname, "..");
const archiveDir = path.join(root, "data/archive");
const idPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const statuses = new Set(["scheduled", "completed", "cancelled", "unknown"]);
const readJson = file => JSON.parse(fs.readFileSync(file, "utf8"));
const text = value => typeof value === "string" ? value.trim() : "";
const isString = value => typeof value === "string" && value.trim().length > 0;
const nullableString = value => value === null || isString(value);
function isUrl(value) {
    try { return typeof value === "string" && new URL(value).protocol === "https:"; }
    catch { return false; }
}

function isDate(value) {
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const date = new Date(value);
    return Number.isFinite(+date) && date.toISOString().slice(0, 10) === value;
}

function validateEdition(edition) {
    const errors = [];
    const check = (condition, message) => { if (!condition) errors.push(message); };

    if (!edition || typeof edition !== "object") return ["Expected an edition object"];

    check(typeof edition.id === "string" && idPattern.test(edition.id), "Invalid edition id");
    check(isString(edition.title), "Missing title");

    if (edition.outline != null) check(typeof edition.outline === "string" && /^#[0-9a-f]{6}$/i.test(edition.outline), "Invalid outline");

    if (edition.logo != null) {
        const prefix = `images/archive/${edition.id}/`;
        check(typeof edition.logo === "string" && edition.logo.startsWith(prefix) && /^[a-zA-Z0-9_-]+\.(?:svg|webp|png)$/.test(edition.logo.slice(prefix.length)) && fs.existsSync(path.join(root, "static", edition.logo)), "Invalid or missing logo");
    }

    for (const key of ["venue", "charity"]) check(nullableString(edition[key]), `Invalid ${key}`);

    check((edition.starts_on === null && edition.ends_on === null) || (isDate(edition.starts_on) && isDate(edition.ends_on) && edition.starts_on <= edition.ends_on), "Invalid edition dates");

    if (edition.raised_pence !== undefined) check(edition.raised_pence === null || (Number.isSafeInteger(edition.raised_pence) && edition.raised_pence >= 0), "Invalid raised_pence");

    if (edition.fundraising_applicable !== undefined) check(typeof edition.fundraising_applicable === "boolean", "Invalid fundraising_applicable");

    if (edition.fundraising_applicable === false) check(edition.raised_pence == null, "Non-fundraising edition must not have a fundraising total");

    check(Array.isArray(edition.sources) && edition.sources.every(s => s && isString(s.label) && isUrl(s.url)), "Invalid sources");

    if (!Array.isArray(edition.runs)) return [...errors, "Missing runs array"];

    const ids = new Set();
    for (const [index, run] of edition.runs.entries()) {
        const prefix = `Run ${index + 1}`;
        if (!run || typeof run !== "object") { errors.push(`${prefix}: not an object`); continue; }

        check(typeof run.id === "string" && idPattern.test(run.id) && !ids.has(run.id), `${prefix}: invalid or duplicate id`);
        ids.add(run.id);

        check(isString(run.game), `${prefix}: missing game`);
        check(Array.isArray(run.runners) && run.runners.every(isString), `${prefix}: invalid runners`);

        if (run.commentators !== undefined && run.commentators !== null) check(Array.isArray(run.commentators) && run.commentators.every(isString), `${prefix}: invalid commentators`);

        for (const key of ["category", "platform", "estimate", "final_time", "notes"]) check(nullableString(run[key]), `${prefix}: ${key} must be text or null`);

        check(run.estimate === null || (typeof run.estimate === "string" && /^\d{2,}:[0-5]\d:[0-5]\d$/.test(run.estimate)), `${prefix}: invalid estimate; expected HH:MM:SS`);

        check(run.final_time === null || (typeof run.final_time === "string" && /^\d{2,}:[0-5]\d:[0-5]\d(?:\.\d{1,3})?$/.test(run.final_time)), `${prefix}: invalid final_time; expected HH:MM:SS[.sss]`);
        check(statuses.has(run.status), `${prefix}: invalid status`);

        if (run.unlisted !== undefined) check(typeof run.unlisted === "boolean", `${prefix}: invalid unlisted flag`);
        check(run.vod === null || isUrl(run.vod), `${prefix}: invalid VOD URL`);
    }

    return errors;
}

function assertEdition(edition) {
    const errors = validateEdition(edition);
    if (errors.length) throw new Error(errors.join("\n"));
}

function duration(value) {
    if (value == null || value === "") return null;

    const match = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)(?:\.\d+)?S)?)?$/.exec(value);

    if (!match || !match.slice(1).some(v => v !== undefined)) throw new Error(`Unsupported duration: ${value}`);
    const seconds = Number(match[1] || 0) * 86400 + Number(match[2] || 0) * 3600 + Number(match[3] || 0) * 60 + Number(match[4] || 0);

    if (!Number.isSafeInteger(seconds)) throw new Error(`Invalid duration: ${value}`);
    return [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60].map(v => String(v).padStart(2, "0")).join(":");
}

function importSchedule(edition, schedule) {
    assertEdition(edition);
    if (!schedule || !Array.isArray(schedule.lines) || !schedule.lines.length) throw new Error("Expected non-empty Oengus v2 schedule lines");

    if (schedule.published === false) throw new Error("Refusing to import an unpublished schedule");
    const source = edition.sources.find(s => s.url.startsWith("https://oengus.io/marathon/"));

    if (source) {
        const [, , marathon, , slug] = new URL(source.url).pathname.split("/");
        if (schedule.marathonId !== marathon || schedule.slug !== slug) throw new Error("Schedule does not match the edition source URL");
    }

    const existing = new Map(edition.runs.map(run => [run.id, run]));
    const seen = new Set();
    const runs = [...edition.runs];
    const warnings = [];

    let added = 0, skipped = 0;

    for (const line of [...schedule.lines].sort((a, b) => (a.position ?? 0) - (b.position ?? 0))) {
        if (line.setupBlock === true) { skipped++; continue; }

        if (!Number.isSafeInteger(line.id) || line.id < 0) throw new Error("Schedule line missing valid ID");

        const id = `oengus-${line.id}`;
        if (seen.has(id)) throw new Error(`Duplicate Oengus line ${line.id}`);
        seen.add(id);

        if (!text(line.game)) throw new Error(`Missing game on ${id}; review the source export`);
        if (!Array.isArray(line.runners)) throw new Error(`Missing runners array on ${id}`);

        const runners = line.runners.map(r => text(r.runnerName) || text(r.profile?.displayName) || text(r.profile?.username));

        if (runners.some(r => !r)) throw new Error(`Unnamed runner on ${id}; review the source export`);
        const candidate = {
            id, unlisted: false, game: text(line.game), category: text(line.category) || null,
            runners: [...new Set(runners)], platform: text(line.console) || null,
            estimate: duration(line.estimate), final_time: null,
            status: "scheduled", vod: null, notes: null
        };

        if (existing.has(id)) {
            const previous = existing.get(id);
            if (["game", "category", "runners", "platform", "estimate"].some(k => JSON.stringify(previous[k]) !== JSON.stringify(candidate[k]))) warnings.push(`${id}: schedule metadata differs; retained existing entry`);
        } else {
            runs.push(candidate);
            added++;
        }
    }

    for (const id of existing.keys()) if (id.startsWith("oengus-") && !seen.has(id)) warnings.push(`${id}: no longer in source; retained existing entry`);

    const result = { ...edition, runs };

    assertEdition(result);
    return { edition: result, added, skipped, warnings };
}

function readEdition(id) {
    if (!idPattern.test(id ?? "")) throw new Error("Invalid edition id");
    const edition = readJson(path.join(archiveDir, `${id}.json`));
    assertEdition(edition);

    if (edition.id !== id) throw new Error(`Edition ID mismatch: ${id}`);
    return edition;
}

function validateArchive() {
    const contentDir = path.join(root, "content/archive");
    const files = fs.readdirSync(archiveDir).filter(file => file.endsWith(".json"));
    const editions = new Map();

    for (const file of files) {
        const id = file.slice(0, -5);
        editions.set(id, readEdition(id));
        const front = fs.readFileSync(path.join(contentDir, `${id}.md`), "utf8").split("+++")[1] || "";
        if (!new RegExp(`^archive_id\\s*=\\s*"${id}"\\s*$`, "m").test(front)) throw new Error(`Missing archive_id in ${id}.md`);
    }

    for (const file of fs.readdirSync(contentDir).filter(file => file.endsWith(".md") && file !== "_index.md")) {
        if (!files.includes(file.replace(/\.md$/, ".json"))) throw new Error(`No archive data for ${file}`);
    }

    validateExtras(editions, readJson(path.join(root, "data/incentive-recordings.json")), readJson(path.join(root, "data/archive-highlights.json")));
    return files.length;
}

function validateExtras(editions, inventory, highlights) {
    if (!Array.isArray(highlights)) throw new Error("Invalid archive highlights");
    const hasRun = (editionId, runId) => editions.get(editionId)?.runs.some(run => run.id === runId);
    const featured = new Set();

    for (const item of highlights) {
        if (!item || !hasRun(item.edition_id, item.run_id)) throw new Error("Invalid archive highlight reference");

        const key = `${item.edition_id}/${item.run_id}`;

        if (featured.has(key)) throw new Error(`Duplicate archive highlight: ${key}`);
        featured.add(key);
    }

    if (!Array.isArray(inventory?.playlists)) throw new Error("Invalid incentive inventory");

    for (const playlist of inventory.playlists) {
        if (!playlist || !isString(playlist.source?.label) || !isUrl(playlist.source?.url) || !Array.isArray(playlist.recordings)) throw new Error("Invalid incentive playlist");
        for (const item of playlist.recordings) {
            if (!item || !isString(item.title) || !isUrl(item.vod) || (item.edition_id !== null && !editions.has(item.edition_id))) throw new Error("Invalid incentive recording");

            if (item.threshold_pence !== null && (!Number.isSafeInteger(item.threshold_pence) || item.threshold_pence < 0)) throw new Error("Invalid incentive threshold");
        }
    }
}
function main(args) {
    const [command, id, filename] = args;

    if (command === "check" && args.length === 1) { console.log(`Validated ${validateArchive()} archive edition(s)`); return; }

    if (command !== "import-oengus" || args.length !== 3) throw new Error("Usage: node scripts/archive.cjs check | import-oengus <edition> <schedule.json>");

    const edition = readEdition(id);
    const input = readJson(filename);
    const result = importSchedule(edition, input);
    console.error(`Added ${result.added} runs; skipped ${result.skipped} setup blocks`);

    for (const warning of result.warnings) console.error(warning);
    console.log(JSON.stringify(result.edition, null, 2));
}

if (require.main === module) {
    try { main(process.argv.slice(2)); }
    catch (error) { console.error(error.message); process.exitCode = 1; }
}

module.exports = { validateEdition, duration, importSchedule };
