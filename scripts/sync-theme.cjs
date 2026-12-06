const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const theme = JSON.parse(fs.readFileSync(path.join(root, "data/theme.json"), "utf8"));
const check = process.argv.includes("--check");
const assets = JSON.parse(fs.readFileSync(path.join(root, "data/assets.json"), "utf8"));

function validateAsset(value, label, extension) {
    if (typeof value !== "string" || !/^images\/(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_-]+\.(?:svg|png|webp)$/.test(value) || !fs.existsSync(path.join(root, "static", value))) throw new Error(`Missing or invalid asset: ${label}`);

    if (extension && !value.endsWith(extension)) throw new Error(`Unexpected format for ${label}`);
}

validateAsset(assets.brand.header, "brand.header", ".svg");
validateAsset(assets.brand.icon_png, "brand.icon_png", ".png");
for (const key of ["page", "footer"]) validateAsset(assets[key], key, ".svg");

function sync(file, content, { optional = false } = {}) {
    const target = path.join(root, file);

    if (check) {
        // generated sass not in vc
        if (optional && !fs.existsSync(target)) return;

        if (!fs.existsSync(target) || fs.readFileSync(target, "utf8") !== content) {
            console.error(`${file} is out of date; run npm run theme`);
            process.exitCode = 1;
        }

    } else if (!fs.existsSync(target) || fs.readFileSync(target, "utf8") !== content) {
        fs.writeFileSync(target, content);
    }
}

for (const [name, value] of Object.entries(theme)) {

    if (!/^[a-z][a-z0-9-]*$/.test(name) || !/^#(?:[0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(value)) {
        throw new Error(`Invalid colour token: ${name} = ${value}`);
    }
}

sync("sass/_palette.scss", "// Auto-generated from theme.json using npm run theme\n" +
    Object.entries(theme).map(([name, value]) => `$wasd-${name}: ${value};`).join("\n") + "\n", { optional: true });

const manifest = {
    name: "Warwick Speedrun",
    short_name: "WASD",
    icons: [
        { src: `/${assets.brand.icon_png}`, sizes: "512x512", type: "image/png", purpose: "any" },
    ],
    theme_color: theme["page-dark"],
    background_color: theme["page-dark"],
    display: "standalone",
};

sync("static/site.webmanifest", JSON.stringify(manifest, null, 2) + "\n");
