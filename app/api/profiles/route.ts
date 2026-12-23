import { NextResponse } from "next/server";
import getSupabaseAdmin from "@/lib/supabaseServer";

type CreateProfileBody = {
  fullName?: string;
  avatarUrl?: string;
  bio?: string;
  accountType?: string;
  serviceCategories?: string[];
};

export async function POST(request: Request) {
  try {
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

    const supabaseAdmin = getSupabaseAdmin();
    if (!supabaseAdmin) {
      return NextResponse.json(
        { error: "Supabase admin client unavailable" },
        { status: 500 },
      );
    }

    const { data: authData, error: authError } =
      await supabaseAdmin.auth.getUser(accessToken);
    const authenticatedUser = authData?.user;

    if (authError || !authenticatedUser) {
      return NextResponse.json(
        { error: "Invalid or expired session" },
        { status: 401 },
      );
    }

    const body = (await request.json().catch(() => ({}))) as CreateProfileBody;
    const fullName = body.fullName?.trim() || null;
    const avatarUrl = body.avatarUrl?.trim() || null;
    const bio = body.bio?.trim() || null;
    const accountType = body.accountType?.trim();
    const serviceCategories = Array.isArray(body.serviceCategories)
      ? body.serviceCategories
          .map((service) => service.trim())
          .filter(Boolean)
      : [];

    const resolvedUserId = authenticatedUser.id;

    const { error } = await supabaseAdmin.from("profiles").upsert(
      {
        id: resolvedUserId,
        full_name: fullName,
        avatar_url: avatarUrl,
        user_type: accountType || undefined,
      },
      {
        onConflict: "id",
        defaultToNull: false,
      },
    );

    if (error) {
      return NextResponse.json(
        { error: error.message || "Failed to create profile" },
        { status: 500 },
      );
    }

    if (accountType === "professional") {
      try {
        const { error: professionalError } = await supabaseAdmin
          .from("professionals")
          .upsert(
            {
              id: resolvedUserId,
              user_id: resolvedUserId,
              display_name: fullName,
              bio,
              roles: serviceCategories,
            },
            {
              onConflict: "id",
              defaultToNull: false,
            },
          );

        if (professionalError) {
          console.error(
            "Failed to upsert professional profile:",
            professionalError.message,
          );
        }
      } catch (professionalError: unknown) {
        console.warn(
          "Professionals upsert skipped:",
          professionalError instanceof Error
            ? professionalError.message
            : "Unexpected error",
        );
      }
    }

    return NextResponse.json({ ok: true });
  } catch (error: unknown) {
    console.error(
      "/api/profiles POST error:",
      error instanceof Error ? error.message : "Unexpected error",
    );
    return NextResponse.json(
      { error: "Unable to update profile" },
      { status: 500 },
    );
  }
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const userId = url.searchParams.get("userId")?.trim();

  if (!userId) {
    return NextResponse.json({ error: "userId is required" }, { status: 400 });
  }

  const supabaseAdmin = getSupabaseAdmin();
  if (!supabaseAdmin) {
    return NextResponse.json(
      { error: "Supabase admin client unavailable" },
      { status: 500 },
    );
  }

  const { data: profile } = await supabaseAdmin
    .from("profiles")
    .select("id, full_name, avatar_url")
    .eq("id", userId)
    .maybeSingle();

  const { data: professionalByUserId } = await supabaseAdmin
    .from("professionals")
    .select("*")
    .eq("user_id", userId)
    .limit(1)
    .maybeSingle();

  const professional =
    professionalByUserId ??
    (
      await supabaseAdmin
        .from("professionals")
        .select("*")
        .eq("id", userId)
        .limit(1)
        .maybeSingle()
    ).data;

  return NextResponse.json({ profile, professional });
}
