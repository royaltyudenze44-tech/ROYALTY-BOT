
const pendingMusic = new Map();

const ITUNES_API = "https://itunes.apple.com/search";
const PINTEREST_SEARCH = "https://www.pinterest.com/search/pins/?q=";

const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const { spawn } = require("node:child_process");

const activeVideoDownloads = new Set();
const VIDEO_MAX_BYTES = 45 * 1024 * 1024;
const VIDEO_TIMEOUT_MS = 150000;

function validateVideoUrl(input, platform) {
    let url;

    try {
        url = new URL(String(input || "").trim());
    } catch {
        throw new Error("That does not look like a valid video link.");
    }

    if (url.protocol !== "https:" || url.username || url.password) {
        throw new Error("Please provide a normal HTTPS video link.");
    }

    const host = url.hostname.toLowerCase().replace(/^www\./, "");

    const allowedHosts = platform === "youtube"
        ? ["youtube.com", "m.youtube.com", "music.youtube.com", "youtu.be"]
        : ["tiktok.com", "vm.tiktok.com", "vt.tiktok.com"];

    if (!allowedHosts.includes(host)) {
        throw new Error(
            platform === "youtube"
                ? "Please provide a YouTube video link."
                : "Please provide a TikTok video link."
        );
    }

    return url.toString();
}

async function getYoutubePreview(videoUrl) {
    const endpoint = new URL("https://www.youtube.com/oembed");
    endpoint.searchParams.set("url", videoUrl);
    endpoint.searchParams.set("format", "json");

    const response = await fetch(endpoint, {
        headers: { Accept: "application/json" },
        signal: AbortSignal.timeout(15000)
    });

    if (!response.ok) {
        throw new Error(`YouTube preview unavailable: HTTP ${response.status}`);
    }

    const data = await response.json();

    if (!data.title || !data.author_name || !data.thumbnail_url) {
        throw new Error("YouTube returned incomplete preview information.");
    }

    return {
        title: String(data.title),
        channel: String(data.author_name),
        thumbnailUrl: String(data.thumbnail_url)
    };
}

function validateCreatorVideoUrl(input) {
    let url;

    try {
        url = new URL(String(input || "").trim());
    } catch {
        throw new Error("Please provide a valid direct MP4 video URL.");
    }

    if (url.protocol !== "https:" || url.username || url.password) {
        throw new Error("The video URL must use HTTPS.");
    }

    const allowedHosts = String(process.env.YT_DIRECT_HOSTS || "")
        .split(",")
        .map(host => host.trim().toLowerCase())
        .filter(Boolean);

    if (!allowedHosts.length) {
        throw new Error("Direct video hosting is not configured. Configure YT_DIRECT_HOSTS.");
    }

    if (!allowedHosts.includes(url.hostname.toLowerCase())) {
        throw new Error("This video host is not approved. Add its domain to YT_DIRECT_HOSTS.");
    }

    return url.toString();
}

async function downloadCreatorVideo(videoUrl) {
    const tempDir = await fs.promises.mkdtemp(
        path.join(os.tmpdir(), "royalty-creator-video-")
    );

    try {
        const response = await fetch(videoUrl, {
            redirect: "error",
            headers: { Accept: "video/mp4" },
            signal: AbortSignal.timeout(VIDEO_TIMEOUT_MS)
        });

        if (!response.ok) {
            throw new Error(`Video host returned HTTP ${response.status}.`);
        }

        const contentType = String(
            response.headers.get("content-type") || ""
        ).split(";")[0].trim().toLowerCase();

        if (contentType !== "video/mp4") {
            throw new Error("The supplied URL did not return an MP4 video.");
        }

        const declaredSize = Number(response.headers.get("content-length") || 0);

        if (declaredSize > VIDEO_MAX_BYTES) {
            throw new Error("The video exceeds the 45 MB sending limit.");
        }

        if (!response.body) {
            throw new Error("The video host returned an empty response.");
        }

        const reader = response.body.getReader();
        const chunks = [];
        let totalBytes = 0;

        try {
            while (true) {
                const { done, value } = await reader.read();
                if (done) break;

                totalBytes += value.byteLength;

                if (totalBytes > VIDEO_MAX_BYTES) {
                    await reader.cancel();
                    throw new Error("The video exceeds the 45 MB sending limit.");
                }

                chunks.push(Buffer.from(value));
            }
        } finally {
            reader.releaseLock();
        }

        const videoBuffer = Buffer.concat(chunks);

        if (
            videoBuffer.length < 12 ||
            videoBuffer.toString("ascii", 4, 8) !== "ftyp"
        ) {
            throw new Error("The downloaded file is not a valid MP4 video.");
        }

        const videoPath = path.join(tempDir, "video.mp4");
        await fs.promises.writeFile(videoPath, videoBuffer);

        return { tempDir, videoPath };
    } catch (error) {
        await fs.promises.rm(tempDir, { recursive: true, force: true });
        throw error;
    }
}
function runVideoDownloader(binary, args) {
    return new Promise((resolve, reject) => {
        const child = spawn(binary, args, {
            shell: false,
            windowsHide: true,
            stdio: ["ignore", "pipe", "pipe"]
        });

        let stdout = "";
        let stderr = "";
        let settled = false;

        const finish = (error) => {
            if (settled) return;
            settled = true;
            clearTimeout(timer);

            if (error) reject(error);
            else resolve(stdout);
        };

        const timer = setTimeout(() => {
            child.kill();
            finish(new Error("The download took too long and was stopped."));
        }, VIDEO_TIMEOUT_MS);

        child.stdout.on("data", chunk => {
            if (stdout.length < 12000) stdout += chunk.toString();
        });

        child.stderr.on("data", chunk => {
            if (stderr.length < 20000) stderr += chunk.toString();
        });

        child.once("error", error => {
            finish(new Error(`Downloader could not start: ${error.message}`));
        });

        child.once("close", code => {
            if (code === 0) {
                finish(null);
                return;
            }

            const details = stderr.trim().slice(-1200);
            finish(new Error(
                details || `Downloader exited with code ${code}.`
            ));
        });
    });
}

async function downloadVideoFile(platform, videoUrl) {
    const binaryName = process.platform === "win32"
        ? "yt-dlp.exe"
        : "yt-dlp";

    const binaryPath = path.resolve(
        __dirname,
        "..",
        "..",
        "bin",
        binaryName
    );

    if (!fs.existsSync(binaryPath)) {
        throw new Error(
            "The video downloader is not installed. Please contact the bot owner."
        );
    }

    const ffmpegPath = require("ffmpeg-static");

    if (!ffmpegPath || !fs.existsSync(ffmpegPath)) {
        throw new Error("FFmpeg is unavailable on this server.");
    }

    const tempDir = await fs.promises.mkdtemp(
        path.join(os.tmpdir(), "royalty-video-")
    );

    try {
        const outputTemplate = path.join(tempDir, "video.%(ext)s");

        const args = [
            "--no-playlist",
            "--no-warnings",
            "--no-progress",
            "--no-part",
            "--socket-timeout", "20",
            "--retries", "2",
            "--fragment-retries", "2",
            "--max-filesize", "45M",
            "--match-filter", "duration <= 480",
            "--format", "bv*[height<=720]+ba/b[height<=720]/b",
            "--merge-output-format", "mp4",
            "--remux-video", "mp4",
            "--ffmpeg-location", ffmpegPath,
            "--output", outputTemplate
        ];

        if (platform === "youtube") {
            args.push(
                "--js-runtimes",
                `node:${process.execPath}`
            );
        }

        args.push(videoUrl);

        await runVideoDownloader(binaryPath, args);

        const files = await fs.promises.readdir(tempDir);
        const videoName = files.find(name =>
            name.toLowerCase().endsWith(".mp4")
        );

        if (!videoName) {
            throw new Error("The downloader did not produce an MP4 video.");
        }

        const videoPath = path.join(tempDir, videoName);
        const stats = await fs.promises.stat(videoPath);

        if (!stats.isFile() || stats.size === 0) {
            throw new Error("The downloaded video file is empty.");
        }

        if (stats.size > VIDEO_MAX_BYTES) {
            throw new Error("The video is too large to send through this bot.");
        }

        return { tempDir, videoPath };
    } catch (error) {
        await fs.promises.rm(tempDir, {
            recursive: true,
            force: true
        });

        throw error;
    }
}

function registerVideoCommand(registry, commandName) {
    const platform = commandName === "yt" ? "youtube" : "tiktok";

    registry.register({
        name: commandName,
        description: platform === "youtube" ? "Send a creator-hosted MP4 video into the group." : "Download an eligible public TikTok video into the chat.",
        groupOnly: true,

        async execute({ message, rawArgs, reply }) {
            const input = String(rawArgs || "").trim();

            if (!input) {
                await reply(
                    `Usage: .${commandName} video-link`
                );
                return;
            }

            if (input.split(/\s+/).length !== 1) {
                await reply("Please send one video link at a time.");
                return;
            }

            let videoUrl;

            try {
                videoUrl = platform === "youtube" ? validateCreatorVideoUrl(input) : validateVideoUrl(input, platform);
            } catch (error) {
                await reply(error.message);
                return;
            }

            const sender = String(
                message.senderId ||
                message.senderPhoneNumber ||
                "unknown"
            );

            const chat = String(
                message.groupId ||
                message.chatId ||
                "group"
            );

            const requestKey = `${chat}:${sender}`;

            if (activeVideoDownloads.has(requestKey)) {
                await reply("You already have a video downloading. Please wait.");
                return;
            }

            if (activeVideoDownloads.size >= 2) {
                await reply("The video downloader is busy. Please try again shortly.");
                return;
            }

            activeVideoDownloads.add(requestKey);

            let result = null;

            try {
                await reply(
                    `Downloading your ${platform === "youtube" ? "YouTube" : "TikTok"} video...`
                );

                result = platform === "youtube" ? await downloadCreatorVideo(videoUrl) : await downloadVideoFile(platform, videoUrl);

                await reply({
                    videoPath: result.videoPath,
                    caption: `🎬 ${platform === "youtube" ? "YouTube" : "TikTok"} video`
                });
            } catch (error) {
                const errorMessage = String(error?.message || error);

                const youtubeVerificationBlocked =
                    platform === "youtube" &&
                    /sign in to confirm|not a bot|confirm you(?:'|’)re not a bot/i.test(errorMessage);

                console.error(
                    `[.${commandName}] Video download failed:`,
                    errorMessage.slice(0, 1500)
                );

                if (youtubeVerificationBlocked) {
                    await reply(
                        "YouTube is currently refusing download requests from the bot's server " +
                        "because of its automated-request verification. " +
                        "This is not a problem with your video link. Please try again later."
                    );
                } else {
                    await reply(
                        "I couldn't download that video. It may be unavailable, " +
                        "too large, too long, or restricted by its source. " +
                        "Please try a publicly accessible video you have permission to share."
                    );
                }
            } finally {
                if (result?.tempDir) {
                    await fs.promises.rm(result.tempDir, {
                        recursive: true,
                        force: true
                    }).catch(error => {
                        console.error("Video temporary-file cleanup failed:", error);
                    });
                }

                activeVideoDownloads.delete(requestKey);
            }
        }
    });
}

async function searchSong(query) {
    const url = new URL("https://api.openverse.org/v1/audio/");

    url.searchParams.set("q", query);
    url.searchParams.set("license", "cc0,pdm");
    url.searchParams.set("page_size", "50");

    const response = await fetch(url, {
        headers: {
            Accept: "application/json",
            "User-Agent": "ROYALTY-BOT/1.0"
        },
        signal: AbortSignal.timeout(20000)
    });

    if (!response.ok) {
        throw new Error(`Openverse search failed: HTTP ${response.status}`);
    }

    const data = await response.json();
    const results = Array.isArray(data.results) ? data.results : [];

    const normalize = value =>
        String(value || "")
            .normalize("NFKD")
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, " ")
            .trim();

    const queryTokens = normalize(query)
        .split(/\s+/)
        .filter(token => token.length > 1);

    // Reject clips and alternate versions when searching for the actual song.
    const rejectedTerms =
        /\b(sample|drum fill|pre drop|sound effect|sound effects|loop|stem|snippet|preview|intro only|outro only|remix|cover version|karaoke|tribute version|recreated version)\b/i;

    const eligible = results
        .filter(item => {
            const title = String(item.title || "");
            const license = String(item.license || "").toLowerCase();
            const filetype = String(item.filetype || "").toLowerCase();
            const duration = Number(item.duration);
            const fileUrl = String(item.url || "");

            if (!["cc0", "pdm"].includes(license)) return false;

            if (!["mp3", "wav", "ogg", "oga", "flac"].includes(filetype)) {
                return false;
            }

            // Openverse duration is in milliseconds: 1 to 15 minutes.
            if (
                !Number.isFinite(duration) ||
                duration < 60000 ||
                duration > 900000
            ) {
                return false;
            }

            if (rejectedTerms.test(title)) return false;

            try {
                const parsed = new URL(fileUrl);
                if (parsed.protocol !== "https:") return false;
            } catch {
                return false;
            }

            // Every search term must appear in the title.
            // Creator names alone cannot make an unrelated clip a match.
            const searchableTitle = normalize(title);

            return queryTokens.length > 0 &&
                queryTokens.every(token => searchableTitle.includes(token));
        })
        .map(item => {
            const title = String(item.title || "");
            const creator = String(item.creator || "");
            const searchableTitle = normalize(title);
            const normalizedQuery = normalize(query);

            let score = 0;

            if (searchableTitle === normalizedQuery) {
                score += 100;
            }

            for (const token of queryTokens) {
                if (searchableTitle.includes(token)) {
                    score += 10;
                }
            }

            return {
                trackName: title,
                artistName: creator || "Unknown creator",
                collectionName: "Openverse",
                audioRedistributionAllowed: true,
                audioDownloadUrl: item.url,
                audioMimeType: item.mimetype ||
                    (String(item.filetype).toLowerCase() === "mp3"
                        ? "audio/mpeg"
                        : `audio/${String(item.filetype).toLowerCase()}`),
                licenseShortName: item.license,
                licenseUrl: item.license_url || "",
                artworkUrl100: item.thumbnail || "",
                duration: Number(item.duration),
                score
            };
        })
        .sort((a, b) => b.score - a.score);

    return eligible;
}
// Search Pinterest and extract actual image URLs.
async function searchPinterestImage(query) {
    const url = PINTEREST_SEARCH + encodeURIComponent(query);

    const response = await fetch(url, {
        headers: {
            "User-Agent":
                "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0.0.0 Safari/537.36",
            "Accept":
                "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
            "Accept-Language": "en-US,en;q=0.9"
        },
        signal: AbortSignal.timeout(15000)
    });

    if (!response.ok) {
        throw new Error("Pinterest search is currently unavailable.");
    }

    let html = await response.text();

    // Convert escaped URLs into normal URLs.
    html = html
        .replace(/\\u002F/g, "/")
        .replace(/\\\//g, "/")
        .replace(/&amp;/g, "&")
        .replace(/\\u003A/g, ":");

    // Extract direct Pinterest image URLs.
    const matches = html.match(
        /https?:\/\/i\.pinimg\.com\/[^"'\\\s<>]+?\.(?:jpg|jpeg|png|webp)(?:\?[^"'\\\s<>]*)?/gi
    ) || [];

    const images = [...new Set(matches)]
        .map(image => image.replace(/&amp;/g, "&"))
        .filter(image =>
            /^https:\/\/i\.pinimg\.com\//i.test(image)
        );

    if (!images.length) {
        throw new Error("No Pinterest images were found.");
    }

    // Prefer larger image versions when available.
    images.sort((a, b) => {
        const score = image => {
            if (image.includes("/originals/")) return 3;
            if (image.includes("/736x/")) return 2;
            if (image.includes("/564x/")) return 1;
            return 0;
        };

        return score(b) - score(a);
    });

    return images[0];
}

function registerMediaCommands(registry) {

    // PINTEREST IMAGE SEARCH
    registry.register({
        name: "pint",
        description: "Search Pinterest and send an image.",

        async execute({ rawArgs, reply }) {
            const query = rawArgs.trim();

            if (!query) {
                await reply(
                    "💧 RIMURU PINTEREST SEARCH\n\n" +
                    "Usage: .pint search topic\n\n" +
                    "Example: .pint Rimuru Tempest"
                );
                return;
            }

            try {
                await reply("📌 RIMURU is searching Pinterest...");

                const imageUrl = await searchPinterestImage(query);

                await reply({
                    imageUrl,
                    text:
                        "📌 RIMURU PINTEREST SEARCH\n\n" +
                        `🔎 Search: ${query}\n\n` +
                        "💧 Image retrieved from Pinterest!"
                });

            } catch (error) {
                console.error("Pinterest search error:", error);

                await reply(
                    "📌 RIMURU PINTEREST SEARCH\n\n" +
                    "I couldn't retrieve an image for that search.\n" +
                    "Pinterest may be temporarily blocking image searches. Please try again later."
                );
            }
        }
    });

    // YOUTUBE — UNDER MAINTENANCE
    registerVideoCommand(registry, "yt");
    registerVideoCommand(registry, "ttk");

    // PLAY COMMAND
    registry.register({
        name: "play",
        description: "Search for a song and preview its artwork.",

        async execute({ message, rawArgs, reply }) {
            const query = rawArgs.trim();

            if (!query) {
                await reply(
                    "RIMURU MUSIC SEARCH\n\n" +
                    "Usage: .play song name or artist\n\n" +
                    "Example: .play Faded Alan Walker"
                );
                return;
            }

            try {
                await reply("Searching for your song...");

                const results = await searchSong(query);

                if (!results.length) {
                    await reply("No matching songs were found.");
                    return;
                }

                const song = results[0];

                const key =
                    `${message.groupId || "private"}:${message.senderId}`;

                pendingMusic.set(key, {
                    song,
                    requestedAt: Date.now()
                });

                await reply({
                    text:
                        "🎵 RIMURU MUSIC PREVIEW\n\n" +
                        `Title: ${song.trackName}\n` +
                        `Artist: ${song.artistName}\n` +
                        `Album: ${song.collectionName || "Unknown"}\n\n` +
                        "Is this the correct song?\n\n" +
                        "Type .confirm to check for an available audio preview.\n" +
                        "Type .cancel to cancel.",
                });

            } catch (error) {
                console.error("Music search error:", error);

                await reply(
                    "RIMURU could not search for music right now. Please try again."
                );
            }
        }
    });

    // CONFIRM COMMAND
    registry.register({
        name: "confirm",
        description: "Send the selected licensed audio track.",

        async execute({ message, reply }) {
            const key =
                `${message.groupId || "private"}:${message.senderId}`;

            const request = pendingMusic.get(key);

            if (!request) {
                await reply(
                    "You don't have a pending music request. Use .play first."
                );
                return;
            }

            if (Date.now() - request.requestedAt > 5 * 60 * 1000) {
                pendingMusic.delete(key);
                await reply(
                    "Your music request expired. Search again with .play."
                );
                return;
            }

            pendingMusic.delete(key);

            const song = request.song;

            if (
                song.audioRedistributionAllowed !== true ||
                !song.audioDownloadUrl
            ) {
                await reply("No eligible downloadable audio was found.");
                return;
            }

            await reply({
                audioUrl: song.audioDownloadUrl,
                mimetype: song.audioMimeType || "audio/mpeg"
            });
        }
    });
    // CANCEL COMMAND
    registry.register({
        name: "cancel",
        description: "Cancel your pending music request.",

        async execute({ message, reply }) {
            const key =
                `${message.groupId || "private"}:${message.senderId}`;

            if (!pendingMusic.has(key)) {
                await reply(
                    "You don't have a pending music request."
                );
                return;
            }

            pendingMusic.delete(key);

            await reply(
                "Your music request has been cancelled."
            );
        }
    });
}

module.exports = registerMediaCommands;
