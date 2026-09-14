jest.mock("../database/db", () => ({
  query: jest.fn(),
  getStreamingClient: jest.fn(),
}));

jest.mock("pg-query-stream", () => jest.fn());

const { getEndpointLabel, buildSummary } = require("./auditlogs");

describe("auditlogs helpers", () => {
  describe("getEndpointLabel", () => {
    it("returns exact endpoint label when direct match exists", () => {
      const result = getEndpointLabel("POST", "/api/auth/login");
      expect(result).toBe("User Login");
    });

    it("normalizes report schedule id + action paths", () => {
      const result = getEndpointLabel(
        "PATCH",
        "/tbsiem/reportSchedule/8f05cf9f-b6ef-4e8c-aaf4-14911e65dc0a/resume",
      );
      expect(result).toBe("Resume SIEM Report Schedule");
    });

    it("falls back by trimming trailing path segments", () => {
      const result = getEndpointLabel("DELETE", "/api/auth/9f6a40d4-0fcc-42ca-a8f4-abc123");
      expect(result).toBe("Delete User");
    });

    it("returns null when route is not labeled", () => {
      const result = getEndpointLabel("POST", "/unknown/endpoint");
      expect(result).toBeNull();
    });
  });

  describe("buildSummary", () => {
    it("builds success summary from mapped label", () => {
      const summary = buildSummary("GET", "/api/auditlogs", 200);
      expect(summary).toBe("List Audit Logs - Success ");
    });

    it("builds failed summary from mapped label", () => {
      const summary = buildSummary("DELETE", "/api/auth/30", 500);
      expect(summary).toBe("Delete User - Failed ");
    });

    it("uses method/endpoint fallback when label is missing", () => {
      const summary = buildSummary("post", "/custom/action", 201);
      expect(summary).toBe("POST /custom/action - Success ");
    });
  });
});
