const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");

const ffmpeg = require("ffmpeg-static");
const root = path.resolve(__dirname, "../media/reactions");

if (!ffmpeg || !fs.existsSync(ffmpeg)) {
    throw new Error("FFmpeg executable was not found.");
}

const gifs = [];

function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (entry.isFile() && /\.gif$/i.test(entry.name)) gifs.push(full);
    }
}

walk(root);

if (gifs.length !== 11) {
    throw new Error(`Expected 11 GIF files, found ${gifs.length}.`);
}

let converted = 0;

for (const input of gifs) {
    const output = input.replace(/\.gif$/i, ".mp4");

    console.log(`Converting: ${path.basename(input)}`);

    const result = spawnSync(ffmpeg, [
        "-hide_banner",
        "-loglevel", "error",
        "-y",
        "-i", input,
        "-an",
        "-vf", "fps=15,scale=trunc(iw/2)*2:trunc(ih/2)*2",
        "-c:v", "libx264",
        "-preset", "veryfast",
        "-pix_fmt", "yuv420p",
        "-movflags", "+faststart",
        output
    ], { stdio: "inherit" });

    if (result.error) throw result.error;
    if (result.status !== 0 || !fs.existsSync(output) ||
        fs.statSync(output).size === 0) {
        throw new Error(`Conversion failed: ${input}`);
    }

    const header = Buffer.alloc(12);
    const fd = fs.openSync(output, "r");
    fs.readSync(fd, header, 0, 12, 0);
    fs.closeSync(fd);

    if (header.toString("ascii", 4, 8) !== "ftyp") {
        throw new Error(`Invalid MP4 output: ${output}`);
    }

    converted++;
}

console.log(`SUCCESS: ${converted}/${gifs.length} GIFs converted and verified.`);