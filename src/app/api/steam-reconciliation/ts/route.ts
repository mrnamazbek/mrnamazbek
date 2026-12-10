import type { NextRequest } from "next/server";
import {
  DEFAULT_SCENARIO,
  getSteamSnapshotPair,
  isScenarioKey,
  LARGE_SNAPSHOT_SIZE,
  SMALL_SNAPSHOT_SIZE,
  summarizeReconciliation,
  type ScenarioKey,
  type SnapshotSize,
} from "@/features/engineering/steam-reconciliation";

export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store",
} as const;

function jsonResponse(payload: unknown, status: number): Response {
  return Response.json(payload, {
    status,
    headers: NO_STORE_HEADERS,
  });
}

function parseScenario(searchParams: URLSearchParams): ScenarioKey | null {
  const values = searchParams.getAll("scenario");
  if (values.length === 0) {
    return DEFAULT_SCENARIO;
  }
  if (values.length > 1) {
    return null;
  }
  const value = values[0];
  return isScenarioKey(value) ? value : null;
}

type SizeParseResult =
  | { readonly ok: true; readonly size: SnapshotSize }
  | { readonly ok: false; readonly error: string };

function parseSize(searchParams: URLSearchParams): SizeParseResult {
  const values = searchParams.getAll("size");
  if (values.length === 0) {
    return { ok: true, size: SMALL_SNAPSHOT_SIZE };
  }
  if (values.length > 1) {
    return { ok: false, error: "Invalid size parameter. Expected 4 or 10000." };
  }
  const value = values[0];
  if (value === "4") {
    return { ok: true, size: SMALL_SNAPSHOT_SIZE };
  }
  if (value === "10000") {
    if (process.env.STEAM_BENCHMARK !== "1") {
      return {
        ok: false,
        error: "size=10000 is disabled unless STEAM_BENCHMARK=1.",
      };
    }
    return { ok: true, size: LARGE_SNAPSHOT_SIZE };
  }
  return { ok: false, error: "Invalid size parameter. Expected 4 or 10000." };
}

export async function GET(request: NextRequest): Promise<Response> {
  const searchParams = request.nextUrl.searchParams;

  const scenario = parseScenario(searchParams);
  if (scenario === null) {
    return jsonResponse(
      {
        error:
          "Invalid scenario parameter. Expected one of: initial, replay, duplicates.",
      },
      400,
    );
  }

  const parsedSize = parseSize(searchParams);
  if (!parsedSize.ok) {
    return jsonResponse({ error: parsedSize.error }, 400);
  }

  const { source, target } = getSteamSnapshotPair(scenario, parsedSize.size);
  const result = summarizeReconciliation(source, target);
  const status = result.status === "blocked" ? 409 : 200;

  return jsonResponse(result, status);
}
