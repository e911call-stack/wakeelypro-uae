import { describe, it, expect, vi, beforeEach } from "vitest";

/**
 * Tenant-isolation regression: a valet document may only be attached to a
 * case that belongs to the caller's own workspace.
 */

const { valetCaseFindFirst, valetDocCreate } = vi.hoisted(() => ({
  valetCaseFindFirst: vi.fn(),
  valetDocCreate: vi.fn(),
}));

vi.mock("@/lib/valet-helpers", () => ({
  requireValetAccess: vi.fn(async () => ({
    workspaceId: "ws_mine",
    user: { id: "user_1" },
    lawyerName: "Test Lawyer",
  })),
}));

vi.mock("@/lib/db", () => ({
  db: {
    valetCase: { findFirst: valetCaseFindFirst },
    valetDocument: { create: valetDocCreate },
    valetAuditLog: { create: vi.fn(async () => ({})) },
    valetLegalTemplate: { findFirst: vi.fn(async () => null), update: vi.fn() },
  },
}));

import { POST } from "@/app/api/valet/documents/route";

function post(body: unknown) {
  return new Request("http://localhost/api/valet/documents", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  }) as unknown as Parameters<typeof POST>[0];
}

describe("valet documents: case tenant isolation", () => {
  beforeEach(() => {
    valetCaseFindFirst.mockReset();
    valetDocCreate.mockReset();
  });

  it("rejects a caseId that belongs to another workspace, without writing anything", async () => {
    // findFirst scoped to workspaceId returns null for a foreign case.
    valetCaseFindFirst.mockResolvedValue(null);

    const res = await POST(post({ caseId: "case_of_other_firm", title: "t", content: "c" }));

    expect(res.status).toBe(404);
    expect(valetCaseFindFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: "case_of_other_firm", workspaceId: "ws_mine" } }),
    );
    expect(valetDocCreate).not.toHaveBeenCalled();
  });
});
