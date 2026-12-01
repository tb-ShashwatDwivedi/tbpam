import "dotenv/config";
import { requestLoggingMiddleware } from "./src/utils/fileLogger.js";
import express from "express";
import cors from "cors"
import https from "https";
import fs from "fs";
import "./src/helpers/apiHelperFunction.js";


const app = express();
const PORT = process.env.PORT || 8000;
const ALLOWED_ORIGIN = JSON.parse(process.env.ALLOWED_END_POINTS);
const ALLOWED_METHODS = JSON.parse(process.env.ALLOWED_METHODS);
const SERVER_TYPE = process.env.SERVER_TYPE || "http";
const KEY_PATH = process.env.KEY_PATH;
const CERT_PATH = process.env.CERT_PATH;

// Disable X-Powered-By header
app.disable("x-powered-by");



app.use(cors({
  origin: true,
  methods: ALLOWED_METHODS,
  credentials: true
}));
app.use(requestLoggingMiddleware);

// Internal service-to-service routes (gateway → tbpam). Mounted BEFORE the
// global JSON parser because internalAuth needs the raw body bytes for HMAC
// verification and the internal router supplies its own JSON parser with a
// `verify` hook that captures them.
import internal_routes from "./src/routes/internal.route.js"
app.use("/internal", internal_routes);

import { apiKeyAuth } from "./src/middlewares/apiKeyAuth.js";
import { scannerController } from "./src/controllers/scannerController.js";

// Guacamole core → scan file bytes before SFTP transfer (raw body, API-key auth)
app.post(
  "/v1/tbpam/scanners/scan",
  apiKeyAuth,
  express.raw({ type: () => true, limit: process.env.SCANNER_MAX_UPLOAD_MB || "1024mb" }),
  scannerController.scanFileForTransfer,
);

// Do not parse JSON bodies for GET/HEAD — clients often send Content-Type: application/json
// with an empty or invalid body on GET (e.g. curl --data), which breaks body-parser.
const jsonBodyParser = express.json();
app.use((req, res, next) => {
  if (req.method === 'GET' || req.method === 'HEAD') {
    return next();
  }
  jsonBodyParser(req, res, next);
});

import pam_routes from "./src/routes/index.route.js"
import { createRouter as createVaultBrokerRouter } from "./src/vault/vaultBroker.js"
import { seedPermissionCatalogOnStartup } from "./src/services/permissionCatalogService.js"
import { seedIamBootstrapOnStartup } from "./src/services/iamBootstrapSeedService.js"
import { ensureCoreBootstrapAdminOnStartup } from "./src/services/coreBootstrapAdminService.js"
import { startVaultSessionRotateWatcher } from "./src/services/vaultSessionRotateService.js"

app.get("/v1/tbpam/health", (req, res) => {
  res.status(200).send("OK");
});

app.get("/health", (req, res) => {
  res.status(200).send("OK");
});

// Linux vault broker (KV + Transit). Same process and port as the PAM API.
app.use(createVaultBrokerRouter());

app.use("/v1/tbpam", pam_routes);

// Guacamole guacadmin + TBPAM_CORE_API_ADMIN_* — then IAM catalog seed.
ensureCoreBootstrapAdminOnStartup({ trigger: 'backend-restart' });

// Seed the tbPAM permission catalog from the CyberSIO identity service on every
// backend restart. Non-fatal: a CyberSIO outage keeps the last good catalog.
seedPermissionCatalogOnStartup({ trigger: 'backend-restart' });
seedIamBootstrapOnStartup({ trigger: 'backend-restart' });
startVaultSessionRotateWatcher();

if (SERVER_TYPE === "https") {
  https.createServer({
    key: fs.readFileSync(KEY_PATH),
    cert: fs.readFileSync(CERT_PATH)
  }, app).listen(PORT, () => {
    console.log(`Server is running on https://192.168.0.54:${PORT}`);
   
  });
} else {
  app.listen(PORT, () => {
    console.log(`Server is running on http://192.168.0.54:${PORT}`);
    
  });
}
