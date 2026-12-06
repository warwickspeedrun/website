const fs = require("node:fs");
const path = require("node:path");
const { validateEdition } = require("./archive.cjs");
const root = path.resolve(__dirname, "..");
const normalise = name => name.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().trim();
const money = pence => new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP" }).format(pence / 100);
function bars(rows, key) {
    const max = Math.max(0, ...rows.map(r => r[key] ?? 0));
    return rows.map(row => ({ ...row, percent: max && row[key] != null ? Math.round(row[key] / max * 10000) / 100 : 0 }));
}
function rankings(runs, field, query) {
    const counts = new Map();
    for (const { run, edition } of runs) {
        const names = new Map([run[field]].flat().filter(Boolean).map(name => [normalise(name), name]));
        for (const [key, name] of names) {
            if (field === "commentators" && key === "??") continue;
            if (!counts.has(key)) counts.set(key, { name, count: 0, editions: new Set(), query: `${query}=${encodeURIComponent(key)}` });
            const item = counts.get(key); item.count++; item.editions.add(edition);
        }
    }
    const rows = [...counts.values()].map(item => ({ ...item, editions: item.editions.size })).sort((a,b) => b.count - a.count || a.name.localeCompare(b.name, "en-GB"));
    // includes ties at 10th rather than excluding
    return bars(rows.filter((item, index) => index < 10 || item.count === rows[9]?.count), "count");
}

function summary(runs) {
    return {
        runs: runs.length,
        runners: new Set(runs.flatMap(run => run.runners.map(normalise))).size
    };
}

function calculate(editions) {
    const chronological = [...editions].sort((a,b) => (a.starts_on || `${a.id.slice(0,4)}-01-01`).localeCompare(b.starts_on || `${b.id.slice(0,4)}-01-01`) || a.id.localeCompare(b.id));
    const completed = chronological.flatMap(e => e.runs.filter(r => r.status === "completed").map(run => ({ run, edition: e.id })));
    const annual = chronological.map(e => {
        const count = e.runs.filter(r => r.status === "completed").length;
        return { title: e.title, count, raised_pence: e.raised_pence ?? null, raised: e.raised_pence == null ? null : money(e.raised_pence), fundraising_applicable: e.fundraising_applicable !== false };
    });
    const known = annual.filter(e => e.fundraising_applicable && e.raised_pence != null);
    const runs = chronological.flatMap(e => e.runs);
    return {
        summary: { ...summary(runs), games: new Set(runs.map(run => normalise(run.game))).size, categories: new Set(runs.map(run => run.category).filter(Boolean).map(normalise)).size, platforms: new Set(runs.map(run => run.platform).filter(Boolean).map(normalise)).size },
        edition_summaries: chronological.map(e => ({ id: e.id, ...summary(e.runs), timed: e.runs.filter(run => run.final_time).length })),
        fundraising_total: known.length ? money(known.reduce((sum,e) => sum + e.raised_pence,0)) : null,
        editions: annual.length,
        fundraising: bars(annual, "raised_pence").map(({ title, raised, fundraising_applicable, percent }) => ({ title, raised, fundraising_applicable, percent })),
        participation: bars(annual, "count").map(({ title, count, percent }) => ({ title, count, percent })),
        runners: rankings(completed, "runners", "runner"),
        games: rankings(completed, "game", "game"),
        categories: rankings(completed, "category", "category"),
        platforms: rankings(completed, "platform", "platform"),
        commentators: rankings(completed, "commentators", "commentator")
    };
}

function main() {
    const dir = path.join(root, "data/archive");
    const editions = fs.readdirSync(dir).filter(f => f.endsWith(".json")).sort().map(f => {
        const e = JSON.parse(fs.readFileSync(path.join(dir,f), "utf8"));
        const errors = validateEdition(e); if (errors.length) throw new Error(`${f}: ${errors.join("; ")}`);
        return e;
    });
    const output = JSON.stringify(calculate(editions), null, 2) + "\n";
    const file = path.join(root, "data/archive-statistics.json");
    if (!fs.existsSync(file) || fs.readFileSync(file, "utf8") !== output) fs.writeFileSync(file, output);
    console.log(`Generated archive statistics for ${editions.length} editions`);
}

if (require.main === module) {
    try { main(); } catch (e) { console.error(e.message); process.exitCode = 1; }
}
module.exports = { calculate };
