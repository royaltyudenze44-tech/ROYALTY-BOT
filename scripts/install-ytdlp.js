"use strict";

const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const { spawnSync } = require("node:child_process");

async function main() {
    const platform = process.platform;

    let asset;
    let outputName;

    if (platform === "win32") {
        asset = "yt-dlp.exe";
        outputName = "yt-dlp.exe";
    } else if (platform === "linux") {
        asset = "yt-dlp_linux";
        outputName = "yt-dlp";
    } else if (platform === "darwin") {
        asset = "yt-dlp_macos";
        outputName = "yt-dlp";
    } else {
        throw new Error(`Unsupported platform: ${platform}`);
    }

    const binDir = path.resolve(__dirname, "..", "bin");
    const output = path.join(binDir, outputName);
    const temporary = `${output}.download`;

    fs.mkdirSync(binDir, { recursive: true });

    console.log(`Installing official yt-dlp binary for ${platform}...`);

    const url =
        `https://github.com/yt-dlp/yt-dlp/releases/latest/download/${asset}`;

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 180000);

    try {
        const response = await fetch(url, {
            redirect: "follow",
            signal: controller.signal
        });

        if (!response.ok || !response.body) {
            throw new Error(`Download failed: HTTP ${response.status}`);
        }

        const file = fs.createWriteStream(temporary);

        await new Promise((resolve, reject) => {
            const reader = response.body.getReader();

            async function pump() {
                try {
                    while (true) {
                        const { done, value } = await reader.read();
                        if (done) break;

                        if (!file.write(Buffer.from(value))) {
                            await new Promise(resolveDrain =>
                                file.once("drain", resolveDrain)
                            );
                        }
                    }

                    file.end();
                    file.once("finish", resolve);
                    file.once("error", reject);
                } catch (error) {
                    file.destroy();
                    reject(error);
                }
            }

            file.on("error", reject);
            pump();
        });

        const stats = fs.statSync(temporary);

        if (stats.size < 1024 * 1024) {
            throw new Error(`Downloaded binary is unexpectedly small: ${stats.size} bytes`);
        }

        if (platform !== "win32") {
            fs.chmodSync(temporary, 0o755);
        }

        const check = spawnSync(temporary, ["--version"], {
            encoding: "utf8",
            timeout: 30000,
            windowsHide: true
        });

        if (check.error || check.status !== 0) {
            throw new Error(
                `Downloaded binary failed its version check: ${
                    check.error?.message || check.stderr || check.status
                }`
            );
        }

        if (fs.existsSync(output)) {
            fs.unlinkSync(output);
        }

        fs.renameSync(temporary, output);

        console.log(`yt-dlp installed successfully: ${check.stdout.trim()}`);
        console.log(`Binary: ${output}`);
    } finally {
        clearTimeout(timeout);

        if (fs.existsSync(temporary)) {
            fs.unlinkSync(temporary);
        }
    }
}

main().catch(error => {
    console.error("yt-dlp installation failed:", error.message);
    process.exitCode = 1;
});