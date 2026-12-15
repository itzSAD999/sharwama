import "server-only";
import { gunzipSync, gzipSync } from "node:zlib";

/**
 * Shared storage for hosted demos (Vercel): Upstash Redis over its REST API.
 * Vercel runs pages on several servers, each with its own memory and /tmp, so
 * the demo store lives here instead and every server reads the same data.
 * Off unless the connection settings exist (added by Vercel's Upstash integration).
 * Supabase replaces this for the real trial.
 */
const URL = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || "";
const TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || "";
export const remoteOn = Boolean(URL && TOKEN);

const K_STATE = "sharwa:state";
const K_REV = "sharwa:rev";

async function pipeline(cmds: (string | number)[][]): Promise<unknown[]> {
  const res = await fetch(`${URL}/pipeline`, {
    method: "POST",
    headers: { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify(cmds),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Redis ${res.status}`);
  const out = (await res.json()) as { result?: unknown; error?: string }[];
  const bad = out.find((r) => r.error);
  if (bad) throw new Error(`Redis: ${bad.error}`);
  return out.map((r) => r.result);
}

/** The data's version number: changes on every save. 0 = nothing saved yet. */
export async function remoteRev(): Promise<number> {
  const [rev] = await pipeline([["GET", K_REV]]);
  return Number(rev ?? 0);
}

export async function remoteLoad(): Promise<{ rev: number; json: string } | null> {
  const [rev, blob] = await pipeline([["GET", K_REV], ["GET", K_STATE]]);
  if (typeof blob !== "string") return null;
  return { rev: Number(rev ?? 0), json: gunzipSync(Buffer.from(blob, "base64")).toString("utf8") };
}

/** Saves the whole store (gzipped) and returns the new version number. */
export async function remoteSave(json: string): Promise<number> {
  const blob = gzipSync(Buffer.from(json, "utf8")).toString("base64");
  const [, rev] = await pipeline([["SET", K_STATE, blob], ["INCR", K_REV]]);
  return Number(rev);
}

export async function remotePutFile(name: string, bytes: Uint8Array): Promise<void> {
  await pipeline([["SET", `sharwa:upload:${name}`, Buffer.from(bytes).toString("base64")]]);
}

export async function remoteGetFile(name: string): Promise<Buffer | null> {
  const [b64] = await pipeline([["GET", `sharwa:upload:${name}`]]);
  return typeof b64 === "string" ? Buffer.from(b64, "base64") : null;
}
