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

export const formatReportGeneratedOn = (date = new Date()) => date.toLocaleString('en-GB', {
    hour12: false,
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
});
