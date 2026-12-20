const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");

async function main() {
    const platform = process.platform;

    if (!["win32", "linux"].includes(platform)) {
        throw new Error(`Unsupported downloader platform: ${platform}`);
    }

    const YTDlpWrap = require("yt-dlp-wrap-plus").default;

    if (!YTDlpWrap || typeof YTDlpWrap.downloadFromGithub !== "function") {
        throw new Error("The yt-dlp installer package API is unavailable.");
    }

    const binDir = path.resolve(__dirname, "..", "bin");
    fs.mkdirSync(binDir, { recursive: true });

    const binaryPath = path.join(
        binDir,
        platform === "win32" ? "yt-dlp.exe" : "yt-dlp"
    );

    console.log(`Installing standalone yt-dlp for ${platform}...`);

    await YTDlpWrap.downloadFromGithub(
        binaryPath,
        "",
        platform,
        platform === "linux"
    );

    if (!fs.existsSync(binaryPath)) {
        throw new Error("yt-dlp download finished without creating the binary.");
    }

    if (platform === "linux") {
        fs.chmodSync(binaryPath, 0o755);
    }

    const version = execFileSync(binaryPath, ["--version"], {
        encoding: "utf8",
        stdio: ["ignore", "pipe", "pipe"]
    }).trim();

    console.log(`Standalone yt-dlp installed successfully: ${version}`);
}

main().catch(error => {
    console.error("yt-dlp installation failed:", error.message);
    process.exitCode = 1;
});