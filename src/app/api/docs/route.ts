import { readFile } from "node:fs/promises";
import path from "node:path";

/** Serve the OpenAPI document used by the /docs page. */
export async function GET() {
  try {
    const file = await readFile(path.join(process.cwd(), "openapi.yaml"), "utf8");
    return new Response(file, {
      headers: { "Content-Type": "application/yaml; charset=utf-8", "Cache-Control": "no-store" },
    });
  } catch {
    return Response.json({ error: "The OpenAPI document is missing." }, { status: 404 });
  }
}
