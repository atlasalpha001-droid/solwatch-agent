import { analyzeWallet } from "@/lib/analyze";
import { AppError } from "@/lib/errors";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json(
      { error: "Send a JSON body with a wallet address or mint addresses." },
      { status: 400 },
    );
  }

  try {
    const result = await analyzeWallet(body);
    return Response.json(result);
  } catch (error) {
    if (error instanceof AppError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    console.error("analyze failed");
    return Response.json({ error: "Could not check this wallet. Try again." }, { status: 500 });
  }
}
