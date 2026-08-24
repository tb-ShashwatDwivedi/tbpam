import fs from 'fs';
import path from 'path';

const IST_TIME_ZONE = 'Asia/Kolkata';
const DEFAULT_LOG_FILE = '/var/log/tbpam.log';
const FALLBACK_LOG_FILE = path.join(process.cwd(), 'logs', 'tbpam.log');
const SENSITIVE_KEY_PATTERN = /^(password|passwd|token|access_token|refresh_token|secret|api[_-]?key|authorization|cookie|x-api-key|x-vault-token)$/i;
const SENSITIVE_QUERY_PATTERN = /([?&](?:token|password|secret|api[_-]?key|access_token)=)[^&]*/gi;

const nativeConsole = {
    log: console.log.bind(console),
    info: console.info.bind(console),
    warn: console.warn.bind(console),
    error: console.error.bind(console),
    debug: (console.debug || console.log).bind(console),
};

let activeLogPath = null;
let consoleIntercepted = false;
let initialized = false;

const isTestRuntime = () =>
    Boolean(process.env.JEST_WORKER_ID) || process.env.NODE_ENV === 'test';

export const formatIstTimestamp = (date = new Date()) => {
    const parts = {};
    for (const part of new Intl.DateTimeFormat('en-GB', {
        timeZone: IST_TIME_ZONE,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hourCycle: 'h23',
    }).formatToParts(date)) {
        if (part.type !== 'literal') {
            parts[part.type] = part.value;
        }
    }

    const milliseconds = String(date.getMilliseconds()).padStart(3, '0');
    return `${parts.year}-${parts.month}-${parts.day} ${parts.hour}:${parts.minute}:${parts.second}.${milliseconds} IST`;
};

const redactValue = (value, depth = 0) => {
    if (depth > 6 || value == null) {
        return value;
    }
    if (value instanceof Error) {
        return {
            name: value.name,
            message: value.message,
            stack: value.stack,
        };
    }
    if (Array.isArray(value)) {
        return value.map((item) => redactValue(item, depth + 1));
    }
    if (typeof value !== 'object') {
        return value;
    }

    const redacted = {};
    for (const [key, nested] of Object.entries(value)) {
        redacted[key] = SENSITIVE_KEY_PATTERN.test(key)
            ? '***'
            : redactValue(nested, depth + 1);
    }
    return redacted;
};

const formatArg = (arg) => {
    const redacted = redactValue(arg);
    if (typeof redacted === 'string') {
        return redacted;
    }
    if (typeof redacted === 'number' || typeof redacted === 'boolean') {
        return String(redacted);
    }
    try {
        return JSON.stringify(redacted);
    } catch {
        return String(redacted);
    }
};

export const sanitizeUrl = (url = '') =>
    String(url).replace(SENSITIVE_QUERY_PATTERN, '$1***');

export const classifyLogCategory = (...args) => {
    const text = args.map((arg) => (typeof arg === 'string' ? arg : formatArg(arg))).join(' ');
    if (/cybersio/i.test(text)) return 'CYBERSIO';
    if (/\[hostauth\]|host auth/i.test(text)) return 'HOSTAUTH';
    if (/\[vaultbroker\]|\[vault\]/i.test(text)) return 'VAULT';
    if (/\b(query error|slow query|pool error|database|migration|pg pool)\b/i.test(text)) return 'DB';
    if (/\b(PUT|POST|GET|PATCH|DELETE)\b.+\bstatus=/i.test(text)) return 'HTTP';
    return 'APP';
};

const writeLine = (level, category, args) => {
    if (!activeLogPath) {
        return;
    }

    const line = `[${formatIstTimestamp()}] [${String(level).toUpperCase()}] [${String(category).toUpperCase()}] ${args.map(formatArg).join(' ')}\n`;
    try {
        fs.appendFileSync(activeLogPath, line);
    } catch (error) {
        nativeConsole.error(`[TBPAM-LOG] write failed: ${error.message}`);
    }
};

const restoreConsole = () => {
    if (!consoleIntercepted) {
        return;
    }
    console.log = nativeConsole.log;
    console.info = nativeConsole.info;
    console.warn = nativeConsole.warn;
    console.error = nativeConsole.error;
    console.debug = nativeConsole.debug;
    consoleIntercepted = false;
};

const interceptConsole = () => {
    if (consoleIntercepted) {
        return;
    }

    const wrap = (level, original) => (...args) => {
        writeLine(level, classifyLogCategory(...args), args);
        original(...args);
    };

    console.log = wrap('INFO', nativeConsole.log);
    console.info = wrap('INFO', nativeConsole.info);
    console.warn = wrap('WARN', nativeConsole.warn);
    console.error = wrap('ERROR', nativeConsole.error);
    console.debug = wrap('DEBUG', nativeConsole.debug);
    consoleIntercepted = true;
};

const resolveWritablePath = (filePath, allowFallback) => {
    const candidates = allowFallback
        ? [...new Set([filePath, DEFAULT_LOG_FILE, FALLBACK_LOG_FILE])]
        : [filePath];

    let lastError = null;
    for (const candidate of candidates) {
        try {
            fs.mkdirSync(path.dirname(candidate), { recursive: true });
            fs.appendFileSync(candidate, '');
            return candidate;
        } catch (error) {
            lastError = error;
        }
    }

    throw lastError || new Error('Unable to open TBPAM log file');
};

export const initFileLogger = ({
    filePath = process.env.TBPAM_LOG_FILE || DEFAULT_LOG_FILE,
    interceptConsole: shouldIntercept = process.env.TBPAM_LOG_INTERCEPT_CONSOLE !== 'false',
    allowFallback = !filePath || filePath === DEFAULT_LOG_FILE,
} = {}) => {
    if (initialized) {
        closeFileLogger();
    }

    if (process.env.TBPAM_LOG_ENABLED === 'false') {
        initialized = true;
        return null;
    }

    activeLogPath = resolveWritablePath(filePath, allowFallback);
    initialized = true;

    if (shouldIntercept) {
        interceptConsole();
    }

    writeLine('INFO', 'APP', [`TBPAM file logger started path=${activeLogPath}`]);
    return activeLogPath;
};

export const closeFileLogger = () => {
    restoreConsole();
    activeLogPath = null;
    initialized = false;
};

export const getLogFilePath = () => activeLogPath;

const emit = (level, category, args) => {
    if (!initialized && !isTestRuntime() && process.env.TBPAM_LOG_ENABLED !== 'false') {
        initFileLogger();
    }
    writeLine(level, category, args);
};

export const logger = {
    info: (...args) => emit('INFO', 'APP', args),
    warn: (...args) => emit('WARN', 'APP', args),
    error: (...args) => emit('ERROR', 'APP', args),
    debug: (...args) => emit('DEBUG', 'APP', args),
    activity: (...args) => emit('INFO', 'ACTIVITY', args),
    cybersio: (...args) => emit('INFO', 'CYBERSIO', args),
    db: (...args) => emit('INFO', 'DB', args),
    http: (...args) => emit('INFO', 'HTTP', args),
    vault: (...args) => emit('INFO', 'VAULT', args),
};

export const requestLoggingMiddleware = (req, res, next) => {
    const startedAt = process.hrtime.bigint();
    res.on('finish', () => {
        const durationMs = Number(process.hrtime.bigint() - startedAt) / 1e6;
        const ip = req.headers['x-forwarded-for'] || req.ip || req.socket?.remoteAddress || 'unknown';
        const url = sanitizeUrl(req.originalUrl || req.url || '');
        logger.http(`${req.method} ${url} status=${res.statusCode} duration=${durationMs.toFixed(1)}ms ip=${ip}`);
    });
    next();
};

if (!isTestRuntime() && process.env.TBPAM_LOG_ENABLED !== 'false') {
    initFileLogger();
}

export default logger;
