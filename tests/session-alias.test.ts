import { describe, it, expect, vi, beforeEach } from "vitest";

/**
 * Regression: routes that import `getServerSession` must get the strict check.
 * A valid-signature token is not enough to read another user's data.
 */

const m = vi.hoisted(() => ({
  verifySession: vi.fn(),
  userFindUnique: vi.fn(),
  documentFindUnique: vi.fn(),
  getAnalysisById: vi.fn(),
  signedUrl: vi.fn(async () => "https://signed.example/file"),
}));

vi.mock("@/lib/auth", () => ({ verifySession: m.verifySession }));
vi.mock("@/lib/db", () => ({
  prisma: {
    user: { findUnique: m.userFindUnique },
    document: { findUnique: m.documentFindUnique },
  },
}));
vi.mock("@/lib/storage", () => ({ getSignedDownloadUrl: m.signedUrl }));
vi.mock("@/lib/data", () => ({ getAnalysisById: m.getAnalysisById }));
vi.mock("@/lib/analysis-access", () => ({
  canAccessAnalysis: vi.fn(async (_id: string, role: string) => role === "ADMIN"),
}));

import { GET as download } from "@/app/api/documents/[id]/download/route";
import { GET as readAnalysis } from "@/app/api/analyses/[id]/route";

const TOKEN = { id: "admin_1", role: "ADMIN", sessionVersion: 1, twoFaDone: true };
const LIVE = { role: "ADMIN", sessionVersion: 1, revokedAt: null, twoFactorEnabled: true };
const params = { params: Promise.resolve({ id: "x" }) };

const callDownload = () => download({} as never, params);
const callAnalysis = () => readAnalysis(new Request("http://localhost"), params);

describe.each([
  ["document download", callDownload, 302],
  ["analysis read", callAnalysis, 200],
])("%s uses the strict session check", (_name, call, okStatus) => {
  beforeEach(() => {
    vi.clearAllMocks();
    m.verifySession.mockResolvedValue(TOKEN);
    m.userFindUnique.mockResolvedValue(LIVE);
    m.documentFindUnique.mockResolvedValue({ id: "x", userId: "someone_else", fileUrl: "p", title: "t" });
    m.getAnalysisById.mockResolvedValue({ id: "x" });
  });

  it("allows a current, 2FA-complete admin", async () => {
    expect((await call()).status).toBe(okStatus);
  });

  it("refuses a revoked user", async () => {
    m.userFindUnique.mockResolvedValue({ ...LIVE, revokedAt: new Date() });
    expect((await call()).status).toBe(401);
  });

  it("refuses a stale session version", async () => {
    m.userFindUnique.mockResolvedValue({ ...LIVE, sessionVersion: 2 });
    expect((await call()).status).toBe(401);
  });

  it("refuses an admin who has not completed 2FA", async () => {
    m.verifySession.mockResolvedValue({ ...TOKEN, twoFaDone: false });
    expect((await call()).status).toBe(401);
  });

  it("uses the live role, not the role in the token", async () => {
    m.userFindUnique.mockResolvedValue({ ...LIVE, role: "CITIZEN" });
    expect((await call()).status).toBe(404);
  });
});
