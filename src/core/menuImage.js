
const fs = require("fs");
const path = require("path");
const sharp = require("sharp");

function escapeXml(value) {
    return String(value).replace(/[<>&"']/g, char => ({
        "<": "&lt;",
        ">": "&gt;",
        "&": "&amp;",
        '"': "&quot;",
        "'": "&apos;"
    })[char]);
}

function wrapText(value, maxLength = 48) {
    const words = String(value || "No description available.").split(/\s+/);
    const lines = [];
    let line = "";

    for (const word of words) {
        const next = line ? `${line} ${word}` : word;

        if (next.length > maxLength && line) {
            lines.push(line);
            line = word;
        } else {
            line = next;
        }
    }

    if (line) lines.push(line);
    return lines;
}

async function generateMenuImage({
    commands,
    prefix,
    sections,
    bannerPath,
    outputPath
}) {
    if (!fs.existsSync(bannerPath)) {
        throw new Error(`Menu artwork not found: ${bannerPath}`);
    }

    const banner = fs.readFileSync(bannerPath);
    const bannerData = banner.toString("base64");

    const commandMap = new Map(
        commands.map(command => [command.name, command])
    );

    const columns = [[], []];
    const columnHeights = [0, 0];

    for (const section of sections) {
        const available = section.commands
            .map(name => commandMap.get(name))
            .filter(Boolean);

        if (!available.length) continue;

        const entries = available.map(command => {
            const aliases = command.aliases?.length
                ? `  (${command.aliases.map(a => prefix + a).join(", ")})`
                : "";

            const lock = command.adminOnly || command.ownerOnly
                ? "  LOCKED"
                : "";

            const descriptionLines = wrapText(command.description);

            return {
                name: `${prefix}${command.name}${aliases}${lock}`,
                descriptionLines
            };
        });

        const height = 65 + entries.reduce(
            (total, entry) =>
                total + 55 + entry.descriptionLines.length * 27,
            0
        );

        const target = columnHeights[0] <= columnHeights[1] ? 0 : 1;

        columns[target].push({
            title: section.title,
            entries,
            height
        });

        columnHeights[target] += height + 22;
    }

    const width = 1400;
    const bannerHeight = 470;
    const topContent = 180;
    const columnWidth = 650;
    const gap = 30;
    const startY = bannerHeight + topContent;
    const contentHeight = Math.max(...columnHeights);
    const footerHeight = 150;
    const height = startY + contentHeight + footerHeight;

    const elements = [];

    elements.push(`
        <defs>
            <linearGradient id="background" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stop-color="#10172c"/>
                <stop offset="100%" stop-color="#050914"/>
            </linearGradient>
            <linearGradient id="bannerShade" x1="0" y1="0" x2="0" y2="1">
                <stop offset="40%" stop-color="#000000" stop-opacity="0.05"/>
                <stop offset="100%" stop-color="#050914" stop-opacity="0.95"/>
            </linearGradient>
        </defs>

        <rect width="${width}" height="${height}" fill="url(#background)"/>

        <image
            href="data:image/jpeg;base64,${bannerData}"
            x="0" y="0"
            width="${width}" height="${bannerHeight}"
            preserveAspectRatio="xMidYMid slice"
        />

        <rect width="${width}" height="${bannerHeight}"
            fill="url(#bannerShade)"/>

        <text x="700" y="400"
            text-anchor="middle"
            fill="#ffffff"
            font-family="Segoe UI, Arial"
            font-size="58"
            font-weight="bold">
            RIMURU TEMPEST
        </text>

        <text x="700" y="445"
            text-anchor="middle"
            fill="#a8dfff"
            font-family="Segoe UI, Arial"
            font-size="25">
            CREATOR: ROYALTY  •  PREFIX: ${escapeXml(prefix)}
        </text>

        <text x="700" y="${bannerHeight + 90}"
            text-anchor="middle"
            fill="#ffffff"
            font-family="Segoe UI, Arial"
            font-size="38"
            font-weight="bold">
            COMMAND MENU
        </text>

        <text x="700" y="${bannerHeight + 135}"
            text-anchor="middle"
            fill="#9fb5d8"
            font-family="Segoe UI, Arial"
            font-size="21">
            Explore the abilities of the Great Sage
        </text>
    `);

    for (let column = 0; column < 2; column++) {
        let y = startY;
        const x = 30 + column * (columnWidth + gap);

        for (const section of columns[column]) {
            elements.push(`
                <rect x="${x}" y="${y}"
                    width="${columnWidth}" height="${section.height}"
                    rx="20" fill="#111e36"
                    stroke="#29466c" stroke-width="2"/>

                <text x="${x + 22}" y="${y + 43}"
                    fill="#83d9ff"
                    font-family="Segoe UI, Arial"
                    font-size="24"
                    font-weight="bold">
                    ${escapeXml(section.title)}
                </text>

                <line x1="${x + 20}" y1="${y + 57}"
                    x2="${x + columnWidth - 20}" y2="${y + 57}"
                    stroke="#365779" stroke-width="2"/>
            `);

            let entryY = y + 92;

            for (const entry of section.entries) {
                elements.push(`
                    <text x="${x + 23}" y="${entryY}"
                        fill="#ffffff"
                        font-family="Segoe UI, Arial"
                        font-size="21"
                        font-weight="bold">
                        ${escapeXml(entry.name)}
                    </text>
                `);

                entryY += 30;

                for (const line of entry.descriptionLines) {
                    elements.push(`
                        <text x="${x + 35}" y="${entryY}"
                            fill="#b9c9df"
                            font-family="Segoe UI, Arial"
                            font-size="18">
                            ${escapeXml(line)}
                        </text>
                    `);

                    entryY += 25;
                }

                entryY += 20;
            }

            y += section.height + 22;
        }
    }

    elements.push(`
        <text x="700" y="${height - 85}"
            text-anchor="middle"
            fill="#83d9ff"
            font-family="Segoe UI, Arial"
            font-size="27"
            font-weight="bold">
            RIMURU TEMPEST • VERSION 1.0.0
        </text>

        <text x="700" y="${height - 45}"
            text-anchor="middle"
            fill="#9fb5d8"
            font-family="Segoe UI, Arial"
            font-size="19">
            An unofficial fan-made anime bot • Creator: ROYALTY
        </text>
    `);

    const svg = `
        <svg xmlns="http://www.w3.org/2000/svg"
            xmlns:xlink="http://www.w3.org/1999/xlink"
            width="${width}" height="${height}"
            viewBox="0 0 ${width} ${height}">
            ${elements.join("\n")}
        </svg>
    `;

    await sharp(Buffer.from(svg))
        .png()
        .toFile(outputPath);

    return outputPath;
}

module.exports = { generateMenuImage };
