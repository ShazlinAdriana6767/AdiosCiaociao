import {
  authorize,
  configured,
  getGoogleToken,
  errorResponse,
} from "@/lib/drive-server";
export const dynamic = "force-dynamic";
export async function GET(req: Request) {
  try {
    await authorize(req);
    if (!configured())
      return Response.json(
        { connected: false },
        { headers: { "Cache-Control": "no-store" } },
      );
    await getGoogleToken();
    return Response.json(
      { connected: true },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (e) {
    return errorResponse(e);
  }
}
