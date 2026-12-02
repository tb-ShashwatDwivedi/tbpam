import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const brandingDir = path.join(
    path.dirname(fileURLToPath(import.meta.url)),
    '../../assets/branding',
);

const loadImageBuffer = (filename) => {
    try {
        const filePath = path.join(brandingDir, filename);
        if (!fs.existsSync(filePath)) return null;
        return fs.readFileSync(filePath);
    } catch {
        return null;
    }
};

let cachedBuffers = null;

/** PNG buffers for PDFKit `document.image()`. */
export const getReportBrandImageBuffers = () => {
    if (!cachedBuffers) {
        cachedBuffers = {
            techBridgeLogo: loadImageBuffer('techbridge-logo.png'),
            cyberSioLogo: loadImageBuffer('cybersio-logo.png'),
        };
    }
    return cachedBuffers;
};

const REPORT_TZ = "Asia/Kolkata";

const pad2 = (n) => String(n).padStart(2, "0");

// "02 Dec 2026, 12:09:17" (always IST, regardless of server timezone)
export const formatReportGeneratedOn = (date = new Date()) => {
    const parts = new Intl.DateTimeFormat("en-GB", {
        timeZone: REPORT_TZ,
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hour12: false,
    }).formatToParts(date);
    const get = (t) => parts.find((p) => p.type === t)?.value || "";
    return `${get("day")} ${get("month")} ${get("year")}, ${get("hour")}:${get("minute")}:${get("second")}`;
};