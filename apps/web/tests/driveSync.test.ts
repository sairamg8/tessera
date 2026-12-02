import test from "node:test";
import assert from "node:assert/strict";
import { createInitialSnapshot, type PersistedSyncState, type TesseraSnapshot } from "@tessera/core";
import { syncWithGoogleDrive } from "../src/services/driveSync.ts";

const okJson = (data: unknown, headers?: HeadersInit) =>
  new Response(JSON.stringify(data), { status: 200, headers });

function fixtures() {
  const base = createInitialSnapshot(1_700_000_000_000);
  const local: TesseraSnapshot = structuredClone(base);
  local.items[0] = { ...local.items[0], title: `${local.items[0].title} (local edit)`, updatedAt: local.updatedAt + 1 };
  const syncState: PersistedSyncState = {
    deviceId: "test-device",
    localSeq: 2,
    lastSyncedSeq: 1,
    lastSyncedFileId: "drive-file",
    lastSyncedRevId: "rev-1",
    baseSnapshot: base
  };
  return { base, local, syncState };
}

function withFetch(handler: (url: string, init?: RequestInit) => Response | Promise<Response>) {
  const original = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => handler(String(input), init)) as typeof fetch;
  return () => { globalThis.fetch = original; };
}

const listFiles = () => okJson({ files: [{ id: "drive-file", headRevisionId: "rev-1" }] });
const metadata = () => okJson({ headRevisionId: "rev-1" });

for (const status of [403, 500, 503]) {
  test(`failed Drive download (${status}) never uploads local data`, async () => {
    const { local, syncState } = fixtures();
    const calls: string[] = [];
    const restore = withFetch((url) => {
      calls.push(url);
      if (url.includes("/files?")) return listFiles();
      if (url.includes("alt=media")) return new Response("unavailable", { status });
      return metadata();
    });
    try {
      await assert.rejects(
        syncWithGoogleDrive({ local, syncState, accessToken: "token" }),
        (error: Error) => error.message === `Drive download failed (${status})`
      );
      assert.equal(calls.some((url) => url.includes("upload/drive")), false);
    } finally { restore(); }
  });
}

test("failed live revision check never uploads local data", async () => {
  const { base, local, syncState } = fixtures();
  let uploads = 0;
  let fileReads = 0;
  const restore = withFetch((url) => {
    if (url.includes("/files?")) return listFiles();
    if (url.includes("alt=media")) return okJson(base, { etag: "etag-1" });
    if (url.includes("upload/drive")) { uploads += 1; return okJson({ id: "drive-file" }); }
    fileReads += 1;
    return fileReads === 1 ? metadata() : new Response("unavailable", { status: 503 });
  });
  try {
    await assert.rejects(
      syncWithGoogleDrive({ local, syncState, accessToken: "token" }),
      /Drive revision check failed \(503\)/
    );
    assert.equal(uploads, 0);
  } finally { restore(); }
});

test("a file deleted during download requests a conflict retry without uploading", async () => {
  const { local, syncState } = fixtures();
  let uploads = 0;
  const restore = withFetch((url) => {
    if (url.includes("/files?")) return listFiles();
    if (url.includes("alt=media")) return new Response("missing", { status: 404 });
    if (url.includes("upload/drive")) uploads += 1;
    return metadata();
  });
  try {
    const result = await syncWithGoogleDrive({ local, syncState, accessToken: "token" });
    assert.equal(result.status, "retry_conflict");
    assert.equal(uploads, 0);
  } finally { restore(); }
});


test("failed Drive metadata read never uploads local data", async () => {
  const { local, syncState } = fixtures();
  let uploads = 0;
  const restore = withFetch((url) => {
    if (url.includes("/files?")) return listFiles();
    if (url.includes("upload/drive")) uploads += 1;
    return new Response("unavailable", { status: 500 });
  });
  try {
    await assert.rejects(
      syncWithGoogleDrive({ local, syncState, accessToken: "token" }),
      /Drive metadata read failed \(500\)/
    );
    assert.equal(uploads, 0);
  } finally { restore(); }
});

test("a file deleted during revision check requests a retry without uploading", async () => {
  const { base, local, syncState } = fixtures();
  let revisionReads = 0;
  let uploads = 0;
  const restore = withFetch((url) => {
    if (url.includes("/files?")) return listFiles();
    if (url.includes("alt=media")) return okJson(base, { etag: "etag-1" });
    if (url.includes("upload/drive")) { uploads += 1; return okJson({ id: "drive-file" }); }
    revisionReads += 1;
    return revisionReads === 1 ? metadata() : new Response("missing", { status: 404 });
  });
  try {
    const result = await syncWithGoogleDrive({ local, syncState, accessToken: "token" });
    assert.equal(result.status, "retry_conflict");
    assert.equal(uploads, 0);
  } finally { restore(); }
});
