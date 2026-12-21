// tests/storage.test.ts
// F1 regression tests: @vercel/blob v2 rewrite of src/lib/storage.ts.
//
// Guards the security-critical properties of the storage layer:
//   1. uploads are always created with `access: 'private'` (native v2 API —
//      no `as any` cast that could silently drift back to public);
//   2. signed download URLs are minted ONLY through head().downloadUrl /
//      getDownloadUrl (never the plain blob URL);
//   3. every helper fails safe (null/false) when Blob is unconfigured.
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const putMock = vi.hoisted(() => vi.fn());
const headMock = vi.hoisted(() => vi.fn());
const getDownloadUrlMock = vi.hoisted(() => vi.fn());
const delMock = vi.hoisted(() => vi.fn());

vi.mock("@vercel/blob", () => ({
  put: putMock,
  head: headMock,
  getDownloadUrl: getDownloadUrlMock,
  del: delMock,
}));

import {
  uploadDocument,
  getSignedDownloadUrl,
  deleteDocument,
  isStorageConfigured,
} from "@/lib/storage";

const TOKEN = "test-blob-token";
const origToken = process.env.BLOB_READ_WRITE_TOKEN;

beforeEach(() => {
  vi.clearAllMocks();
  process.env.BLOB_READ_WRITE_TOKEN = TOKEN;
});

afterEach(() => {
  if (origToken === undefined) delete process.env.BLOB_READ_WRITE_TOKEN;
  else process.env.BLOB_READ_WRITE_TOKEN = origToken;
});

describe("uploadDocument (F1: blob v2 native private access)", () => {
  it("passes access:'private' as a first-class option (no cast, no drift to public)", async () => {
    putMock.mockResolvedValue({
      pathname: "documents/u1/d1.pdf",
      url: "https://blob.example/documents/u1/d1.pdf",
    });
    const payload = new Blob([new Uint8Array([1, 2, 3])], { type: "application/pdf" });
    const res = await uploadDocument("u1", "d1", payload, "application/pdf");

    expect(putMock).toHaveBeenCalledTimes(1);
    const opts = putMock.mock.calls[0][2];
    // THE security-critical assertion: private access, typed natively.
    expect(opts.access).toBe("private");
    expect(opts.contentType).toBe("application/pdf");
    expect(opts.addRandomSuffix).toBe(false);
    expect(res).toEqual({
      pathname: "documents/u1/d1.pdf",
      url: "https://blob.example/documents/u1/d1.pdf",
    });
  });

  it("returns null without uploading when BLOB_READ_WRITE_TOKEN is missing", async () => {
    delete process.env.BLOB_READ_WRITE_TOKEN;
    const res = await uploadDocument("u1", "d1", new Blob([new Uint8Array(8)], { type: "application/pdf" }), "application/pdf");
    expect(res).toBeNull();
    expect(putMock).not.toHaveBeenCalled();
  });

  it("returns null (and logs) when the upload throws", async () => {
    putMock.mockRejectedValue(new Error("network down"));
    const res = await uploadDocument("u1", "d1", new Blob([new Uint8Array(8)], { type: "application/pdf" }), "application/pdf");
    expect(res).toBeNull();
  });
});

describe("getSignedDownloadUrl (F1: signed URL semantics)", () => {
  it("prefers head().downloadUrl — never exposes the plain blob URL", async () => {
    headMock.mockResolvedValue({
      url: "https://blob.example/documents/u1/d1.pdf",
      pathname: "documents/u1/d1.pdf",
      downloadUrl: "https://blob.example/documents/u1/d1.pdf?download=1&s=signed",
    });
    const url = await getSignedDownloadUrl("documents/u1/d1.pdf");
    expect(headMock).toHaveBeenCalledWith("documents/u1/d1.pdf");
    expect(url).toBe("https://blob.example/documents/u1/d1.pdf?download=1&s=signed");
  });

  it("falls back to getDownloadUrl(blob.url) when head lacks downloadUrl", async () => {
    headMock.mockResolvedValue({
      url: "https://blob.example/documents/u1/d1.pdf",
      pathname: "documents/u1/d1.pdf",
      downloadUrl: "",
    });
    getDownloadUrlMock.mockReturnValue("https://blob.example/documents/u1/d1.pdf?download=1");
    const url = await getSignedDownloadUrl("https://blob.example/documents/u1/d1.pdf");
    expect(getDownloadUrlMock).toHaveBeenCalledWith("https://blob.example/documents/u1/d1.pdf");
    expect(url).toBe("https://blob.example/documents/u1/d1.pdf?download=1");
  });

  it("returns null when Blob is unconfigured (fail safe)", async () => {
    delete process.env.BLOB_READ_WRITE_TOKEN;
    expect(await getSignedDownloadUrl("documents/u1/d1.pdf")).toBeNull();
    expect(headMock).not.toHaveBeenCalled();
  });

  it("returns null when head() throws (fail safe)", async () => {
    headMock.mockRejectedValue(new Error("not found"));
    expect(await getSignedDownloadUrl("documents/ghost/none.pdf")).toBeNull();
  });
});

describe("deleteDocument / isStorageConfigured", () => {
  it("deletes and reports true; false when unconfigured", async () => {
    delMock.mockResolvedValue(undefined);
    expect(await deleteDocument("documents/u1/d1.pdf")).toBe(true);

    delete process.env.BLOB_READ_WRITE_TOKEN;
    expect(await deleteDocument("documents/u1/d1.pdf")).toBe(false);
    expect(isStorageConfigured()).toBe(false);
  });
});
