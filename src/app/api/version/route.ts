import { connection } from "next/server";

// The running build's id: open tabs compare it with their own to detect a deploy.
export async function GET() {
  await connection();
  return Response.json(
    { buildId: process.env.NEXT_PUBLIC_BUILD_ID },
    { headers: { "Cache-Control": "no-store" } },
  );
}
