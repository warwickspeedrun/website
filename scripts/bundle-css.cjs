const fs = require("node:fs");
const path = require("node:path");
const { createHash } = require("node:crypto");
const { PurgeCSS } = require("purgecss");
const { transform } = require("lightningcss");
const config = require("../purgecss.config.js");

function extractHTML(html) {
    const result = { attributes: { names: [], values: [] }, classes: [], ids: [], tags: [], undetermined: [] };
    const markup = html.replace(/<!--[\s\S]*?-->|<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, "");
    for (const [, tag, attributes] of markup.matchAll(/<([a-z][\w:-]*)(?=[\s/>])((?:[^"'<>]|"[^"]*"|'[^']*')*)>/gi)) {
        result.tags.push(tag);
        for (const [, name, double, single, bare] of attributes.matchAll(/\s+([^\s"'<>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g)) {
            const value = double ?? single ?? bare ?? "";
            const words = value.split(/\s+/).filter(Boolean);
            result.attributes.names.push(name);
            result.attributes.values.push(value, ...words);
            if (name === "class") result.classes.push(...words);
            if (name === "id") result.ids.push(value);
        }
    }
    return result;
}

function extractJS(js) {
    const classes = [...js.matchAll(/\.classList\.(?:add|toggle)\(\s*["']([\w-]+)["']/g)].map(match => match[1]);
    const tags = [...js.matchAll(/\bcreateElement\(\s*["']([\w-]+)["']/g)].map(match => match[1]);
    return { attributes: { names: [], values: [] }, classes, ids: [], tags, undetermined: [] };
}

async function bundleCSS(root) {
    const source = path.join(root, "uwcs-bootstrap.css");
    const css = fs.readFileSync(source, "utf8");
    const stylesheet = /\/uwcs-bootstrap\.css\?h=[0-9a-f]{64}/g;
    const groups = { home: [], guides: [], archive: [] };

    for (const file of fs.globSync("**/*.html", { cwd: root })) {
        const html = fs.readFileSync(path.join(root, file), "utf8");
        if (!html.match(stylesheet)) continue;
        const group = file.startsWith("archive/") ? "archive" : file.startsWith("guides/") ? "guides" : "home";
        groups[group].push(file);
    }

    if (!Object.values(groups).some(pages => pages.length)) throw new Error("No pages reference uwcs-bootstrap.css");

    for (const [group, pages] of Object.entries(groups)) {
        if (!pages.length) continue;
        const content = [...pages.map(file => path.join(root, file)), path.join(root, "scripts/site.js")];
        if (group === "archive") content.push(path.join(root, "scripts/archive.js"));

        const [result] = await new PurgeCSS().purge({
            ...config,
            content,
            css: [{ raw: css }],
            extractors: [
                { extensions: ["html"], extractor: extractHTML },
                { extensions: ["js"], extractor: extractJS }
            ]
        });
        const before = Buffer.byteLength(css);
        const after = Buffer.byteLength(result.css);
        if (!after || after >= before) throw new Error(`PurgeCSS did not reduce the ${group} stylesheet`);

        const { code } = transform({ filename: source, code: Buffer.from(result.css), minify: true });
        const hash = createHash("sha256").update(code).digest("hex");
        const filename = `uwcs-bootstrap.${group}.${hash}.css`;
        fs.writeFileSync(path.join(root, filename), code);
        for (const file of pages) {
            const target = path.join(root, file);
            fs.writeFileSync(target, fs.readFileSync(target, "utf8").replace(stylesheet, `/${filename}`));
        }
        console.log(`CSS (${root}, ${group}): ${before} -> ${after} (purged) -> ${code.length} (minified) bytes`);
    }

    fs.unlinkSync(source);
}

bundleCSS(process.argv[2]).catch(error => {
    console.error(error);
    process.exitCode = 1;
});
