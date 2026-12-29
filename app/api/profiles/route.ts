import { NextResponse } from "next/server";
import getSupabaseAdmin from "@/lib/supabaseServer";
import { authenticateApiRequest } from "@/lib/supabaseApi";

type CreateProfileBody = {
  fullName?: string;
  avatarUrl?: string;
  bio?: string;
  displayName?: string;
  handle?: string;
  location?: string;
  bookingRate?: number;
  bookingRateLabel?: string;
  roles?: string[];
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
    const metadata =
      (authenticatedUser.user_metadata as Record<string, unknown> | null) ?? {};
    const accountType =
      metadata.account_type === "professional" ? "professional" : "customer";
    const serviceCategories = Array.isArray(metadata.service_categories)
      ? metadata.service_categories
          .filter((service): service is string => typeof service === "string")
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
        return NextResponse.json(
          {
            error:
              professionalError.message ||
              "Failed to create professional profile",
          },
          { status: 500 },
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

export async function PUT(request: Request) {
  const auth = await authenticateApiRequest(request);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const body = (await request.json().catch(() => ({}))) as CreateProfileBody;
  const fullName = (body.fullName || body.displayName)?.trim() || null;
  const avatarUrl = body.avatarUrl?.trim() || null;
  const bio = body.bio?.trim() || null;
  const handle =
    body.handle?.trim().replace(/^@+/, "").replace(/\s+/g, "").toLowerCase() ||
    null;
  const location = body.location?.trim() || null;
  const bookingRate =
    body.bookingRate != null && Number.isFinite(Number(body.bookingRate))
      ? Math.max(0, Math.round(Number(body.bookingRate)))
      : null;
  const bookingRateLabel = body.bookingRateLabel?.trim() || "per day";
  const roles = Array.isArray(body.roles)
    ? body.roles.map((role) => role.trim()).filter(Boolean)
    : [];

  const metadata =
    (auth.user.user_metadata as Record<string, unknown> | null) ?? {};
  if (metadata.account_type !== "professional") {
    return NextResponse.json(
      { error: "Only professional accounts can update a professional profile" },
      { status: 403 },
    );
  }

  const { error: profileError } = await auth.supabaseAdmin
    .from("profiles")
    .upsert(
      {
        id: auth.user.id,
        full_name: fullName,
        avatar_url: avatarUrl,
        user_type: "professional",
      },
      { onConflict: "id", defaultToNull: false },
    );

  if (profileError) {
    return NextResponse.json({ error: profileError.message }, { status: 500 });
  }

  const { data, error } = await auth.supabaseAdmin
    .from("professionals")
    .upsert(
      {
        id: auth.user.id,
        user_id: auth.user.id,
        display_name: fullName,
        handle,
        location,
        bio,
        avatar_url: avatarUrl,
        booking_rate: bookingRate,
        booking_rate_label: bookingRateLabel,
        roles: roles.length ? roles : ["Photographer"],
      },
      { onConflict: "id", defaultToNull: false },
    )
    .select("*")
    .maybeSingle();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true, professional: data });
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
    .select(
      "id,user_id,display_name,handle,location,bio,avatar_url,booking_rate,booking_rate_label,roles,jobs_done",
    )
    .eq("user_id", userId)
    .limit(1)
    .maybeSingle();

  const professional =
    professionalByUserId ??
    (
      await supabaseAdmin
        .from("professionals")
        .select(
          "id,user_id,display_name,handle,location,bio,avatar_url,booking_rate,booking_rate_label,roles,jobs_done",
        )
        .eq("id", userId)
        .limit(1)
        .maybeSingle()
    ).data;

  return NextResponse.json({
    profile: profile
      ? {
          id: profile.id,
          full_name: profile.full_name,
          avatar_url: profile.avatar_url,
        }
      : null,
    professional: professional
      ? {
          id: professional.id,
          user_id: professional.user_id,
          display_name: professional.display_name,
          handle: professional.handle,
          location: professional.location,
          bio: professional.bio,
          avatar_url: professional.avatar_url,
          booking_rate: professional.booking_rate,
          booking_rate_label: professional.booking_rate_label,
          roles: professional.roles,
          jobs_done: professional.jobs_done,
        }
      : null,
  });
}
