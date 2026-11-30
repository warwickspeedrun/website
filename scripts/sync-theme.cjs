const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const theme = JSON.parse(fs.readFileSync(path.join(root, 'data/theme.json'), 'utf8'));
const check = process.argv.includes('--check');

function sync(file, content, { optional = false } = {}) {
    const target = path.join(root, file);

    if (check) {
        // generated sass not in vc
        if (optional && !fs.existsSync(target)) return;
        if (!fs.existsSync(target) || fs.readFileSync(target, 'utf8') !== content) {
            console.error(`${file} is out of date; run npm run theme`);
            process.exitCode = 1;
        }

    } else if (!fs.existsSync(target) || fs.readFileSync(target, 'utf8') !== content) {
        fs.writeFileSync(target, content);
    }
}

for (const [name, value] of Object.entries(theme)) {

    if (!/^[a-z][a-z0-9-]*$/.test(name) || !/^#(?:[0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(value)) {
        throw new Error(`Invalid colour token: ${name} = ${value}`);
    }
}

sync('sass/_palette.scss', '// Auto-generated from theme.json using npm run theme\n' +
    Object.entries(theme).map(([name, value]) => `$wasd-${name}: ${value};`).join('\n') + '\n', { optional: true });

const manifest = {
    name: 'Warwick Speedrun',
    short_name: 'WASD',
    icons: [192, 512].map(size => ({
        src: `/web-app-manifest-${size}x${size}.png`,
        sizes: `${size}x${size}`,
        type: 'image/png',
        purpose: 'maskable',
    })),
    theme_color: theme.primary,
    background_color: theme['manifest-background'],
    display: 'standalone',
};

sync('static/site.webmanifest', JSON.stringify(manifest, null, 2) + '\n');
