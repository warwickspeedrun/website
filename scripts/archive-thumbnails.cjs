const fs = require("node:fs/promises");
const path = require("node:path");
const root = path.resolve(__dirname, "..");
const archive = path.join(root, "data/archive");
const directory = path.join(root, "assets/thumbnails");
const readJson = async file => JSON.parse(await fs.readFile(file, "utf8"));

function videoId(vod) {
    if (!vod) return null;
    const url = new URL(vod);
    const id = url.origin === "https://www.youtube.com" && url.pathname === "/watch"
        ? url.searchParams.get("v") : url.origin === "https://youtu.be" ? url.pathname.slice(1) : null;
    if (id !== null && !/^[\w-]{11}$/.test(id)) throw new Error(`Invalid YouTube ID: ${vod}`);
    return id;
}

async function main() {
    const editions = await Promise.all((await fs.readdir(archive)).filter(file => file.endsWith(".json")).map(file => readJson(path.join(archive, file))));
    const incentives = await readJson(path.join(root, "data/incentive-recordings.json"));
    const recordings = [...editions.flatMap(edition => edition.runs), ...incentives.playlists.flatMap(playlist => playlist.recordings)];
    const ids = [...new Set(recordings.map(run => videoId(run.vod)).filter(Boolean))];

    await fs.mkdir(directory, { recursive: true });
    const existing = new Set(await fs.readdir(directory));
    const missing = ids.filter(id => !existing.has(`${id}.jpg`));
    console.log(`Archive thumbnails: ${ids.length - missing.length} cached, ${missing.length} to download`);

    for (let offset = 0; offset < missing.length; offset += 6) {
        await Promise.all(missing.slice(offset, offset + 6).map(async id => {
            const file = path.join(directory, `${id}.jpg`);
            let bytes;
            for (let attempt = 0; ; attempt++) {
                try {
                    let response;
                    for (const variant of ["sddefault", "hqdefault", "mqdefault"]) {
                        response = await fetch(`https://i.ytimg.com/vi/${id}/${variant}.jpg`, { signal: AbortSignal.timeout(15000) });
                        if (response.status !== 404) break;
                    }

                    if (response.status === 404) {
                        console.warn(`Thumbnail ${id}: HTTP 404, falling back to edition bg art if available`);
                        return; // don't make multiple attempts on 404, drop straight to fallback
                    }

                    if (!response.ok) throw new Error(`HTTP ${response.status}`);

                    bytes = Buffer.from(await response.arrayBuffer());

                    if (bytes.length < 4 || bytes.readUInt16BE(0) !== 0xffd8 || bytes.readUInt16BE(bytes.length - 2) !== 0xffd9) throw new Error("Not a complete JPEG");
                    break;
                } catch (error) {
                    if (attempt === 1) {
                        console.warn(`Thumbnail ${id}: ${error.message}; using edition artwork where available`);
                        return;
                    }
                    await new Promise(resolve => setTimeout(resolve, 1000));
                }
            }
            await fs.writeFile(`${file}.tmp`, bytes);
            await fs.rename(`${file}.tmp`, file);
        }));
    }

    // remove cached thumbnails if vod not in archive
    const wanted = new Set(ids.map(id => `${id}.jpg`));
    for (const file of existing) if (/^[\w-]{11}\.jpg$/.test(file) && !wanted.has(file)) await fs.unlink(path.join(directory, file));
}

main().catch(error => { console.error(error.message); process.exitCode = 1; });
