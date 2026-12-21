// tests/valet-access.test.ts
// F8/F21 regression tests: Valet (lawyer workspace) is restricted to
// LAWYER|ADMIN with a FRESH DB role check, CITIZEN gets 403 on every
// /api/valet/* entry point, and workspace creation is race-safe under the
// WorkspaceMember.userId unique constraint (P2002 → reuse the winner).
import { describe, it, expect, vi, beforeEach } from "vitest";

const dbMock = vi.hoisted(() => ({
  workspaceMember: {
    findFirst: vi.fn(),
    upsert: vi.fn(),
  },
  workspace: {
    create: vi.fn(),
    findFirst: vi.fn(),
  },
  user: {
    findUnique: vi.fn(),
  },
  $transaction: vi.fn(),
}));
vi.mock("@/lib/db", () => ({ db: dbMock }));

const sessionMocks = vi.hoisted(() => ({
  requireFreshRole: vi.fn(),
  getServerSession: vi.fn(),
}));
vi.mock("@/lib/session-server", () => sessionMocks);

import { requireValetAccess, ensureWorkspace } from "@/lib/valet-helpers";

function lawyerSession() {
  return {
    session: {
      id: "u-lawyer",
      name: "أبو محمد",
      role: "LAWYER",
      phone: "+971590000001",
      email: undefined,
      lawyerId: undefined,
    },
    liveRole: "LAWYER",
  };
}

function adminSession() {
  return {
    session: { id: "u-admin", name: "Admin", role: "ADMIN", phone: "", email: undefined, lawyerId: undefined },
    liveRole: "ADMIN",
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  dbMock.workspaceMember.upsert.mockResolvedValue({});
});

describe("requireValetAccess role gate (F8)", () => {
  it("CITIZEN gets 403 (fresh DB role check, not just the JWT claim)", async () => {
    // Fresh-role check rejects CITIZEN (redirect throw inside route context).
    sessionMocks.requireFreshRole.mockRejectedValue(new Error("NEXT_REDIRECT"));
    sessionMocks.getServerSession.mockResolvedValue({
      id: "u-citizen",
      name: "Citizen",
      role: "CITIZEN",
      phone: "",
    });
    const res = await requireValetAccess();
    expect(res).toBeInstanceOf(Object);
    expect((res as { status?: number }).status).toBe(403);
  });

  it("unauthenticated caller gets 401", async () => {
    sessionMocks.requireFreshRole.mockRejectedValue(new Error("NEXT_REDIRECT"));
    sessionMocks.getServerSession.mockResolvedValue(null);
    const res = await requireValetAccess();
    expect((res as { status?: number }).status).toBe(401);
  });

  it("LAWYER passes and resolves a workspace", async () => {
    sessionMocks.requireFreshRole.mockResolvedValue(lawyerSession());
    dbMock.workspaceMember.findFirst.mockResolvedValue({ workspaceId: "ws-1" });
    const access = await requireValetAccess();
    expect(access).toMatchObject({ workspaceId: "ws-1", lawyerName: "أبو محمد" });
  });

  it("ADMIN passes (platform admins may inspect workspaces)", async () => {
    sessionMocks.requireFreshRole.mockResolvedValue(adminSession());
    dbMock.workspaceMember.findFirst.mockResolvedValue({ workspaceId: "ws-admin" });
    const access = await requireValetAccess();
    expect(access).toMatchObject({ workspaceId: "ws-admin" });
  });
});

describe("ensureWorkspace race safety (F8/F21)", () => {
  it("reuses the existing membership without creating anything", async () => {
    dbMock.workspaceMember.findFirst.mockResolvedValue({ workspaceId: "ws-existing" });
    const wsId = await ensureWorkspace("u-1");
    expect(wsId).toBe("ws-existing");
    expect(dbMock.$transaction).not.toHaveBeenCalled();
  });

  it("on P2002 (concurrent loser), re-reads and returns the winner's workspace", async () => {
    dbMock.workspaceMember.findFirst
      .mockResolvedValueOnce(null) // pre-check: no membership
      .mockResolvedValueOnce({ workspaceId: "ws-winner" }); // post-conflict re-read
    dbMock.user.findUnique.mockResolvedValue({ name: "محامي" });
    dbMock.$transaction.mockRejectedValue(
      Object.assign(new Error("Unique constraint failed"), { code: "P2002" }),
    );
    const wsId = await ensureWorkspace("u-race");
    expect(wsId).toBe("ws-winner");
    expect(dbMock.$transaction).toHaveBeenCalledTimes(1);
  });

  it("creates a personal workspace inside a transaction when none exists", async () => {
    dbMock.workspaceMember.findFirst.mockResolvedValue(null);
    dbMock.user.findUnique.mockResolvedValue({ name: "محامٍ جديد" });
    dbMock.$transaction.mockImplementation(async (fn: (tx: unknown) => Promise<unknown>) =>
      fn({
        workspace: {
          create: dbMock.workspace.create,
        },
      }),
    );
    dbMock.workspace.create.mockResolvedValue({ id: "ws-new" });
    const wsId = await ensureWorkspace("u-new");
    expect(wsId).toBe("ws-new");
    // The workspace AND its LAWYER membership are created together.
    const createArg = dbMock.workspace.create.mock.calls[0][0];
    expect(createArg.data.members.create).toEqual({ userId: "u-new", role: "LAWYER" });
  });

  it("non-P2002 errors propagate", async () => {
    dbMock.workspaceMember.findFirst.mockResolvedValue(null);
    dbMock.user.findUnique.mockResolvedValue({ name: null });
    dbMock.$transaction.mockRejectedValue(new Error("db offline"));
    await expect(ensureWorkspace("u-x")).rejects.toThrow("db offline");
  });
});
