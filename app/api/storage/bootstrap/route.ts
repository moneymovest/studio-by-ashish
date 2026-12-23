import { NextResponse } from "next/server";
import getSupabaseAdmin from "@/lib/supabaseServer";

async function ensureBucketExists(
  supabaseAdmin: ReturnType<typeof getSupabaseAdmin>,
  bucketId: string,
) {
  if (!supabaseAdmin) return;

  const { error } = await supabaseAdmin.storage.createBucket(bucketId, {
    public: true,
  });

  if (!error) return;

  const message = error.message || "";
  if (
    message.includes("already exists") ||
    message.includes("duplicate") ||
    message.includes("409")
  ) {
    return;
  }

  throw error;
}

export async function POST(request: Request) {
  const supabaseAdmin = getSupabaseAdmin();

  if (!supabaseAdmin) {
    return NextResponse.json(
      { error: "Supabase admin client unavailable" },
      { status: 500 },
    );
  }

  const authorization = request.headers.get("authorization");
  const accessToken = authorization?.startsWith("Bearer ")
    ? authorization.slice("Bearer ".length).trim()
    : "";

  if (!accessToken) {
    return NextResponse.json(
      { error: "Authentication required" },
      { status: 401 },
    );
  }

  try {
    const { data: authData, error: authError } =
      await supabaseAdmin.auth.getUser(accessToken);
    if (authError || !authData.user) {
      return NextResponse.json(
        { error: "Invalid or expired session" },
        { status: 401 },
      );
    }

    await ensureBucketExists(supabaseAdmin, "avatars");
    await ensureBucketExists(supabaseAdmin, "portfolio-media");

    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error ? error.message : "Failed to bootstrap storage",
      },
      { status: 500 },
    );
  }
}
