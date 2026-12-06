function normaliseSearch(value) {
    return value.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().trim();
}

const exactFilters = {
    edition: run => [run.edition],
    platform: run => [run.platform],
    game: run => [run.game],
    category: run => [run.category],
    runner: run => run.runners,
    commentator: run => run.commentators
};

const filterKeys = Object.keys(exactFilters);

function filterValue(key, value) {
    return key === "edition" ? value || "" : normaliseSearch(value || "");
}

function matchesFilters(run, filters, terms) {
    if (!filterKeys.every(key => !filters[key] || exactFilters[key](run).some(value => filterValue(key, value) === filters[key]))) return false;
    if (!terms.length) return true;
    run.searchText ??= normaliseSearch([run.editionTitle, run.game, run.category, run.runners.join(", "), run.platform, run.element.textContent].join(" "));
    return terms.every(term => run.searchText.includes(term));
}

// modify archive params
function filtersToUrl(href, filters) {
    const url = new URL(href);
    const fields = { q: filters.query, ...Object.fromEntries(filterKeys.map(key => [key, filters[key]])) };
    for (const [key, value] of Object.entries(fields)) {
        if (value) url.searchParams.set(key, value);
        else url.searchParams.delete(key);
    }
    return url;
}

function filtersFromUrl(href) {
    const params = new URL(href).searchParams;
    return {
        query: params.get("q") || "",
        ...Object.fromEntries(filterKeys.map(key => [key, filterValue(key, params.get(key))]))
    };
}

function initArchive(root) {
    const filters = root.querySelector("[data-archive-filters]");
    const search = root.querySelector("[data-archive-search]");
    const controls = filterKeys.flatMap(key => {
        const control = root.querySelector(`[data-archive-${key}]`);
        return control ? [[key, control]] : [];
    });

    const advanced = root.querySelector("[data-archive-advanced]");
    const count = root.querySelector("[data-archive-count]");
    const empty = root.querySelector("[data-archive-empty]");
    const catalogue = root.querySelector("[data-archive-catalogue]");

    const views = [...root.querySelectorAll("[data-archive-view]")];
    const reset = root.querySelector("[data-archive-reset]");
    const random = root.querySelector("[data-archive-random]");

    const jumps = new Map([...root.querySelectorAll("[data-archive-jump]")].map(link => [link.dataset.archiveJump, link]));
    const jumpNav = root.querySelector("[data-archive-jumps]");

    const groups = [...root.querySelectorAll("[data-archive-group]")].map(element => ({
        element,
        runs: [...element.querySelectorAll("[data-archive-run]")].map(run => ({
            element: run,
            edition: element.dataset.editionId,
            editionTitle: element.dataset.edition,
            game: run.dataset.game || "",
            category: run.querySelector(".archive-category")?.textContent || "",
            runners: [...run.querySelectorAll("[data-runner-name]")].map(name => name.textContent),
            commentators: [...run.querySelectorAll("[data-commentator-name]")].map(name => name.textContent),
            platform: run.dataset.platform || "",
            hasVod: run.dataset.vod === "true",
            permalink: run.querySelector(".archive-permalink")?.href
        }))
    }));
    const runs = groups.flatMap(group => group.runs);
    const total = root.dataset.archive;
    if (!runs.length || !filters || !catalogue) return;

    function populate(key, select) {
        const options = new Map();
        for (const run of runs) for (const name of exactFilters[key](run)) {
            const value = filterValue(key, name);
            if (value && !options.has(value)) options.set(value, name);
        }

        const fragment = document.createDocumentFragment();
        for (const [value, label] of [...options].sort((a, b) => a[1].localeCompare(b[1]))) {
            const option = document.createElement("option");
            option.value = value;
            option.textContent = label;
            fragment.append(option);
        }

        select.append(fragment);

        if (!options.size) select.parentElement.hidden = true;
    }
    for (const [key, control] of controls) if (key !== "edition") populate(key, control);

    function restoreFilters() {
        const initial = filtersFromUrl(window.location.href);
        search.value = initial.query;
        for (const [key, control] of controls) {
            control.value = [...control.options].some(option => option.value === initial[key]) ? initial[key] : "";
        }

        if (advanced && controls.some(([key, control]) => ["game", "category", "runner", "commentator"].includes(key) && control.value)) advanced.open = true;
    }

    let eligible = [];
    function update(writeUrl = true) {
        const active = { query: search.value, ...Object.fromEntries(controls.map(([key, control]) => [key, control.value])) };
        const filtering = active.query.trim() !== "" || controls.some(([, control]) => control.value);
        catalogue.toggleAttribute("data-filtered", filtering);
        const terms = normaliseSearch(active.query).split(/\s+/).filter(Boolean);

        let visible = 0;
        eligible = [];
        for (const group of groups) {
            let groupVisible = 0;

            for (const run of group.runs) {
                const matches = matchesFilters(run, active, terms);
                if (run.element.hidden === matches) run.element.hidden = !matches;

                if (matches) {
                    groupVisible++;
                    if (run.hasVod && run.permalink) eligible.push(run);
                }
            }

            const hidden = Boolean(filtering && !groupVisible);

            if (group.element.hidden !== hidden) group.element.hidden = hidden;

            const jump = jumps.get(group.element.dataset.editionId);

            if (jump && jump.hidden !== hidden) jump.hidden = hidden;

            visible += groupVisible;
        }

        if (jumpNav) jumpNav.hidden = ![...jumps.values()].some(jump => !jump.hidden);

        const message = total ? `${filtering ? visible : total} of ${total} runs` : `${visible} matching runs`;
        if (count.textContent !== message) count.textContent = message;

        empty.hidden = visible !== 0;
        random.disabled = !eligible.length;

        if (writeUrl) {
            try {
                const url = filtersToUrl(window.location.href, active);
                if (url.href !== window.location.href) window.history.replaceState(window.history.state, "", url.href);
            } catch { }
        }
    }

    function setView(view) {
        if (!["gallery", "compact"].includes(view)) return;
        catalogue.dataset.view = view;
        for (const button of views) button.setAttribute("aria-pressed", String(button.dataset.archiveView === view));

        try { localStorage.setItem("wasd-archive-view", view); } catch { }
    }
    try { setView(localStorage.getItem("wasd-archive-view")); } catch { }

    for (const button of views) button.addEventListener("click", () => setView(button.dataset.archiveView));

    reset.addEventListener("click", () => {
        search.value = "";
        for (const [, control] of controls) control.value = "";
        update();
    });

    random.addEventListener("click", () => {
        if (eligible.length) window.location.assign(eligible[Math.floor(Math.random() * eligible.length)].permalink);
    });

    restoreFilters();
    filters.hidden = false;
    search.addEventListener("input", () => update());

    for (const [, control] of controls) control.addEventListener("change", () => update());

    window.addEventListener("popstate", () => { restoreFilters(); update(false); });

    update(false);
}

if (typeof document !== "undefined") document.querySelectorAll("[data-archive]").forEach(initArchive);
