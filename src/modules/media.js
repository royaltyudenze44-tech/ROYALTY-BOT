
const pendingMusic = new Map();

const ITUNES_API = "https://itunes.apple.com/search";
const PINTEREST_SEARCH = "https://www.pinterest.com/search/pins/?q=";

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
    registry.register({
        name: "yt",
        description: "YouTube feature — under maintenance.",

        async execute({ reply }) {
            await reply(
                "🚧 RIMURU YOUTUBE\n\n" +
                "This feature is currently under maintenance.\n" +
                "Please check again later. 💧"
            );
        }
    });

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
