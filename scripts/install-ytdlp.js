"use strict";

const fs = require("fs");
const path = require("path");
const os = require("os");
const { spawnSync } = require("child_process");

async function main() {
    const platform = process.platform;

    let asset;
    let executable;

    if (platform === "win32") {
        asset = "yt-dlp.exe";
        executable = "yt-dlp.exe";
    } else if (platform === "linux") {
        asset = "yt-dlp_linux";
        executable = "yt-dlp";
    } else if (platform === "darwin") {
        asset = "yt-dlp_macos";
        executable = "yt-dlp";
    } else {
        throw new Error(`Unsupported platform: ${platform}`);
    }

    const binDir = path.resolve(__dirname, "..", "bin");
    const target = path.join(binDir, executable);
    const temporary = path.join(
        binDir,
        `yt-dlp-${process.pid}-${Date.now()}.download`
    );

    fs.mkdirSync(binDir, { recursive: true });

    const url = `https://github.com/yt-dlp/yt-dlp/releases/latest/download/${asset}`;

    console.log(`Installing official yt-dlp binary for ${platform}...`);

    let response;

    try {
        response = await fetch(url, {
            redirect: "follow",
            signal: AbortSignal.timeout(120000)
        });

        if (!response.ok) {
            throw new Error(`Download failed: HTTP ${response.status}`);
        }

        const buffer = Buffer.from(await response.arrayBuffer());

        if (buffer.length < 1024 * 1024) {
            throw new Error(`Downloaded binary is unexpectedly small: ${buffer.length} bytes`);
        }

        // writeFileSync closes the file before any execution is attempted.
        fs.writeFileSync(temporary, buffer);

        if (platform !== "win32") {
            fs.chmodSync(temporary, 0o755);
        }

        // Install the completed file at its final path before checking it.
        if (platform === "win32" && fs.existsSync(target)) {
            fs.rmSync(target, { force: true });
        }

        fs.renameSync(temporary, target);

        if (platform !== "win32") {
            fs.chmodSync(target, 0o755);
        }

        // Only execute the final installed binary, never the download file.
        const check = spawnSync(target, ["--version"], {
            encoding: "utf8",
            timeout: 30000,
            windowsHide: true
        });

        if (check.error) {
            throw check.error;
        }

        if (check.status !== 0 || !String(check.stdout || "").trim()) {
            throw new Error(
                `Installed binary version check failed: ${
                    check.stderr || check.stdout || `exit code ${check.status}`
                }`
            );
        }

        console.log(`yt-dlp installed successfully: ${check.stdout.trim()}`);
    } finally {
        if (fs.existsSync(temporary)) {
            fs.rmSync(temporary, { force: true });
        }
    }
}

main().catch(error => {
    console.error("yt-dlp installation failed:", error.message);
    process.exitCode = 1;
});