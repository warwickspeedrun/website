function initTheme() {
    const toggle = document.getElementById("dark-mode");
    const root = document.documentElement;
    const updateToggle = () => toggle?.setAttribute("aria-pressed", String(root.getAttribute("data-bs-theme") === "dark"));
    updateToggle();

    toggle?.addEventListener("click", () => {
        const theme = root.getAttribute("data-bs-theme") === "light" ? "dark" : "light";
        try { localStorage.setItem("dark_mode", theme); } catch { /* doesn't matter */ }
        root.setAttribute("data-bs-theme", theme);
        updateToggle();
    });
}

function initStopwatch() {
    const hand = document.getElementById("stopwatch-hand");
    if (!hand || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    let pending = false;
    function update() {
        pending = false;
        const bottom = hand.ownerSVGElement.getBoundingClientRect().bottom + window.scrollY;
        const progress = Math.max(0, Math.min(1, window.scrollY / Math.max(1, bottom)));
        const eased = progress < .5 ? 2 * progress * progress : -1 + (4 - 2 * progress) * progress;
        document.documentElement.style.setProperty("--stopwatch-rotation", `${360 * eased}deg`);
    }
    function requestUpdate() {
        if (!pending) {
            pending = true;
            requestAnimationFrame(update);
        }
    }
    window.addEventListener("scroll", requestUpdate, { passive: true });
    window.addEventListener("resize", requestUpdate);
    requestUpdate();
}

// button to jump back to top, after first 320px
function initBackToTop() {
    const button = document.querySelector("[data-back-to-top]");
    const target = document.getElementById("main");
    if (!button || !target) return;

    let pending = false;
    function update() {
        pending = false;
        // don't hide control whilst it has keyboard focus
        const active = document.activeElement;
        button.hidden = window.scrollY < 320 && active !== button;

        // floating control must not cover other link w/ kb-focus
        if (!button.hidden && active && active !== button && active !== target && active.matches(":focus-visible")) {
            const a = active.getBoundingClientRect();
            const b = button.getBoundingClientRect();
            if (a.left < b.right + 6 && a.right > b.left - 6 && a.top < b.bottom + 6 && a.bottom > b.top - 6) {
                button.hidden = true;
            }
        }
    }
    function requestUpdate() {
        if (pending) return;
        pending = true;
        requestAnimationFrame(update);
    }
    button.addEventListener("click", () => {
        // move kb start point back to page beginning. css scroll-behaviour handles reduced-motion pref
        target.focus({ preventScroll: true });
        window.scrollTo({ top: 0, left: 0 });
        requestUpdate();
    });
    document.addEventListener("focusin", requestUpdate);
    document.addEventListener("focusout", requestUpdate);
    window.addEventListener("scroll", requestUpdate, { passive: true });
    window.addEventListener("resize", requestUpdate);
    window.addEventListener("pageshow", requestUpdate);
    requestUpdate();
}

// scrolling strip for tasters
function initHighlightStrips() {
    for (const strip of document.querySelectorAll("[data-highlight-strip]")) {
        const viewport = strip.querySelector("[data-highlight-scroll]");
        const frame = strip.querySelector("[data-highlight-frame]");
        const controls = strip.querySelector("[data-highlight-controls]");
        const previous = strip.querySelector("[data-highlight-prev]");
        const next = strip.querySelector("[data-highlight-next]");

        if (!viewport || !frame || !controls || !previous || !next) continue;

        const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
        const tolerance = 2;

        function update() {
            const max = Math.max(0, viewport.scrollWidth - viewport.clientWidth);
            const left = viewport.scrollLeft > tolerance;
            const right = viewport.scrollLeft < max - tolerance;
            const scrollable = max > tolerance;

            frame.classList.toggle("can-scroll-left", scrollable && left);
            frame.classList.toggle("can-scroll-right", scrollable && right);

            previous.setAttribute("aria-disabled", String(!left));
            next.setAttribute("aria-disabled", String(!right));

            if (!scrollable && controls.contains(document.activeElement)) viewport.focus({ preventScroll: true });

            controls.hidden = !scrollable;
            viewport.tabIndex = scrollable ? 0 : -1;
        }

        function advance(direction) {
            const button = direction < 0 ? previous : next;

            if (button.getAttribute("aria-disabled") === "true") return;

            const cards = [...viewport.querySelectorAll(".archive-run")];

            if (!cards.length) return;

            const max = viewport.scrollWidth - viewport.clientWidth;
            const first = cards[0].getBoundingClientRect().left;
            const stops = [...new Set([0, ...cards.map(card => Math.min(max, Math.max(0, card.getBoundingClientRect().left - first))), max])].sort((a, b) => a - b);
            const current = viewport.scrollLeft;
            const target = direction > 0 ? stops.find(x => x > current + tolerance) : stops.reverse().find(x => x < current - tolerance);

            if (target !== undefined) viewport.scrollTo({ left: target, behavior: motion.matches ? "instant" : "smooth" });
        }

        previous.addEventListener("click", () => advance(-1));
        next.addEventListener("click", () => advance(1));
        viewport.addEventListener("scroll", update, { passive: true });
        window.addEventListener("resize", update);
        window.addEventListener("pageshow", update);

        if (typeof ResizeObserver !== "undefined") new ResizeObserver(update).observe(viewport);
        update();
    }
}

if (typeof document !== "undefined") {
    initTheme();
    initStopwatch();
    initBackToTop();
    initHighlightStrips();
}
