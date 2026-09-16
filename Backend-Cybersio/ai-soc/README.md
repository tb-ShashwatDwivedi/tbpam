# AI-SOC Service

OpenSearch analytics microservice for CyberSIO AI-SOC. Exposes rarity, anomaly, risk, detector, baseline, and login analytics over configurable date ranges.

## Features

- Rarity scoring and rare-entity analytics (users, hosts, processes, IPs)
- Host / IP / process baseline queries
- Anomaly detection metrics and top anomalous entities
- Risk distribution and top-risk entities
- Detector performance, coverage, AI confidence, and detection efficiency
- After-hours / login attempt analytics
- Optional HTTPS via TLS cert paths
- Swagger UI at `/api/docs`
- Webpack production bundle (`dist/bundle.js`)

## Requirements

- Node.js >= 18
- Reachable OpenSearch cluster with AI-SOC indices

## Quick Start

```bash
cd Backend/ai-soc
npm install
cp .env.example .env
# Edit .env — set OPENSEARCH_URL, credentials, and index names

npm run dev          # nodemon on PORT (default 9010)
# or
npm start            # node index.js
```

If the port is already in use:

```bash
npm run dev:clean    # frees 9010, then starts nodemon
```

### Production build

```bash
npm run build
npm run start:dist   # node dist/bundle.js
```

### Docker

```bash
docker build -t ai-soc-service .
docker run -p 9010:9010 --env-file .env ai-soc-service
```

The image runs `node dist/bundle.js` and exposes port **9010**.

## API

Base path: `/ai-soc`

| Method | Path | Description |
|--------|------|-------------|
| GET | `/ai-soc/health` | Health check |
| GET | `/ai-soc/AverageRarityScore` | Average rarity score |
| GET | `/ai-soc/RareEventsCount` | Count of rare events |
| GET | `/ai-soc/ExtremelyRareEvents` | Extremely rare events |
| GET | `/ai-soc/RareUsers` | Rare users |
| GET | `/ai-soc/RareProcesses` | Rare processes |
| GET | `/ai-soc/RareHosts` | Rare hosts |
| GET | `/ai-soc/RareIPs` | Rare IPs |
| GET | `/ai-soc/HostBaselines` | Host baselines |
| GET | `/ai-soc/IPBaselines` | IP baselines |
| GET | `/ai-soc/ProcessBaselines` | Process baselines |
| GET | `/ai-soc/TotalAnomaliesDetected` | Total anomalies |
| GET | `/ai-soc/AverageAnomalyScore` | Average anomaly score |
| GET | `/ai-soc/HighConfidenceAnomalies` | High-confidence anomalies |
| GET | `/ai-soc/TopAnomalousUsers` | Top anomalous users |
| GET | `/ai-soc/TopAnomalousHosts` | Top anomalous hosts |
| GET | `/ai-soc/TopAnomalousProcesses` | Top anomalous processes |
| GET | `/ai-soc/RiskDistribution` | Risk distribution |
| GET | `/ai-soc/TopRiskUsers` | Top risk users |
| GET | `/ai-soc/TopRiskHosts` | Top risk hosts |
| GET | `/ai-soc/TopRiskProcesses` | Top risk processes |
| GET | `/ai-soc/TopRiskEntities` | Top risk entities |
| GET | `/ai-soc/DetectorPerformance` | Detector performance |
| GET | `/ai-soc/DetectorCoverage` | Detector coverage |
| GET | `/ai-soc/AICconfidenceScore` | AI confidence score |
| GET | `/ai-soc/DetectionEfficiency` | Detection efficiency |
| GET | `/ai-soc/LoginAttempts` | Login attempts (paginated) |
| GET | `/ai-soc/LoginAttemptsCount` | Login attempts count |

### Common query parameters

| Param | Description |
|-------|-------------|
| `date_from` | Inclusive start (`YYYY-MM-DD` or ISO 8601). Date-only values expand to start of day UTC. |
| `date_to` | Inclusive end. Date-only values expand to end of day UTC. |
| `page` | Page number (default `1`) |
| `limit` | Page size (default `15`, max `100`) |

Example:

```bash
curl "http://localhost:9010/ai-soc/TopRiskHosts?date_from=2026-07-01&date_to=2026-07-31&page=1&limit=15"
```

### Documentation

- Swagger UI: `http://localhost:9010/api/docs`
- OpenAPI reference also in `ai-soc-apis.json`

## Gateway proxy

When routed through the CyberSIO API Gateway, the same paths are available under:

```text
{GATEWAY}/ai-soc/...
```

Configure `AISOC_SERVICE_URL` on the gateway to point at this service (for example `https://<host>:9010`).

## Configuration

Copy `.env.example` to `.env`. Key variables:

| Variable | Description | Default / notes |
|----------|-------------|-----------------|
| `PORT` | Listen port | `9010` |
| `OPENSEARCH_URL` | OpenSearch node URL(s), JSON array string | required |
| `OPENSEARCH_USERNAME` | OpenSearch username | required |
| `OPENSEARCH_PASSWORD` | OpenSearch password | required |
| `*_INDEX_NAME` | Index names (activity, anomalies, risk, baselines, etc.) | see `.env.example` |
| `DETECTOR_CATALOG_INDEX_NAME` | Preferred detector catalog (names/IDs) | falls back to `DETECTORS_INDEX_NAME` |
| `SSL_KEY_PATH` / `SSL_CERT_PATH` | Enable HTTPS when both exist | optional |
| `HTTPS_ENABLED` | Force HTTPS when `true` | `false` |
| `SWAGGER_SERVER_URL` | Swagger server URL | optional |

## Project layout

```text
ai-soc/
├── index.js              # Express app entry
├── Controllers/aisoc.js  # Request handlers
├── Service/aisoc.js      # OpenSearch query logic
├── Routes/aisoc.js       # /ai-soc routes
├── Routes/swagger.js     # /api/docs
├── Utils/
│   ├── opensearch.js     # OpenSearch client
│   ├── pagination.js
│   └── tlsOptions.js
├── docs/swagger/
├── Dockerfile
└── webpack.config.js
```

## License

ISC
