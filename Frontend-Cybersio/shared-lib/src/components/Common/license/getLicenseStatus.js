export const getLicenseStatus = (eps) => {
    if (!eps) return null;

    const licenseMaxEPS = parseFloat(eps.licenseMaxEPS || 0);
    const licenseMaxStorage = parseFloat(eps.licenseMaxStorageGB || eps.licenseMaxStorageMB || 0);

    const maxEPS = parseFloat(eps.maxEPS || 0);
    const maxStorage = parseFloat(eps.maxStorageGB || eps.maxStorageMB || 0);

    const epsPercent = licenseMaxEPS ? (maxEPS / licenseMaxEPS) * 100 : 0;
    const storagePercent = licenseMaxStorage ? (maxStorage / licenseMaxStorage) * 100 : 0;

    const highestPercent = Math.max(epsPercent, storagePercent);

    if (highestPercent > 100 || eps.isBreach) {
        return {
            level: "breach",
            percent: highestPercent.toFixed(1),
            message: "License limit exceeded. Data ingestion has been stopped.",
            textColor: "text-red-700 dark:text-red-400",
            bgColor: "bg-red-50 dark:bg-red-900/20 border-red-200 dark:border-red-800"
        };
    }

    if (highestPercent >= 90) {
        return {
            level: "critical",
            percent: highestPercent.toFixed(1),
            message: "Critical usage level reached (90%+). Immediate upgrade required.",
            textColor: "text-red-600 dark:text-red-400",
            bgColor: "bg-red-50 dark:bg-red-900/20 border-red-200 dark:border-red-800"
        };
    }

    if (highestPercent >= 75) {
        return {
            level: "warning",
            percent: highestPercent.toFixed(1),
            message: "Usage exceeded 75% of licensed capacity. Upgrade recommended.",
            textColor: "text-orange-600 dark:text-orange-400",
            bgColor: "bg-orange-50 dark:bg-orange-900/20 border-orange-200 dark:border-orange-800"
        };
    }

    return null;
};
