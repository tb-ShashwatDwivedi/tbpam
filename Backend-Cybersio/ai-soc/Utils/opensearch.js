const { Client } = require('@opensearch-project/opensearch');
const parseOpenSearchNodes = (rawValue) => {
    if (!rawValue || typeof rawValue !== 'string') {
        throw new Error('SERVER_IP is required and must be a string');
    }

    const cleaned = rawValue.trim();

    // Preferred format: JSON array string, e.g. ["https://host:9200"]
    try {
        const parsed = JSON.parse(cleaned);
        if (Array.isArray(parsed) && parsed.length > 0) {
            return parsed;
        }
    } catch (_) {
        // Fall through to comma-separated fallback
    }

    // Fallback format: https://host1:9200,https://host2:9200
    const fallbackNodes = cleaned
        .replace(/^\[|\]$/g, '')
        .split(',')
        .map((node) => node.trim().replace(/^["']|["']$/g, ''))
        .filter(Boolean);

    if (fallbackNodes.length === 0) {
        throw new Error(`Unable to parse SERVER_IP value: ${rawValue}`);
    }

    return fallbackNodes;
};
const x = parseOpenSearchNodes(process.env.OPENSEARCH_URL);
const aiSocOpenSearchClient = new Client({
    // Multiple nodes for load balancing and high availability
    // OpenSearch client automatically handles:
    // - Round-robin request distribution
    // - Automatic failover on node failure
    // - Connection pooling
    // - Health monitoring
    nodes: x,

    
    // Authentication credentials from environment variables
    // These should be set in your .env file
    auth: {
        username: process.env.OPENSEARCH_USERNAME,
        password: process.env.OPENSEARCH_PASSWORD
    },
    
    // SSL Configuration
    // rejectUnauthorized: false allows self-signed certificates
    // In production, you should use proper SSL certificates
    ssl: {
        rejectUnauthorized: false  // Accept self-signed certs (development only)
    }
});

module.exports = aiSocOpenSearchClient;