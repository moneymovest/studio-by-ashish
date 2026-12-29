import getSupabaseAdmin from "@/lib/supabaseServer";

export type Professional = {
  id: string;
  user_id: string;
  categories?: string[];
  bio?: string;
  booking_rate?: number;
  booking_rate_label?: string;
  location?: string;
  handle?: string;
  jobs_done?: number;
  rating?: number;
  total_reviews?: number;
  // profile fields merged in
  full_name?: string;
  avatar_url?: string;
};

export async function getProfessionals(
  limit?: number,
): Promise<Professional[]> {
  const supabaseAdmin = getSupabaseAdmin();
  if (!supabaseAdmin) {
    // Supabase keys missing in the environment; avoid throwing during build.
    // Return an empty list so pages can render during local dev/build.
    // The user should set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.
    console.warn(
      "Supabase admin client unavailable; returning empty professionals list.",
    );
    return [];
  }

  let query = supabaseAdmin.from("professionals").select("*");

  if (limit != null) {
    query = query.limit(limit);
  }

  const { data: pros, error } = await query;

  if (error) {
    console.error("Error fetching professionals:", error);
    return [];
  }

  const prosList = Array.isArray(pros)
    ? (pros as Array<Record<string, unknown>>)
    : [];

  const userIds = prosList
    .map((p) => {
      const v = p["user_id"];
      return v === undefined || v === null ? "" : String(v);
    })
    .filter(Boolean);

  const { data: profiles } = await supabaseAdmin
    .from("profiles")
    .select("id, full_name, avatar_url")
    .in("id", userIds);

  const profileMap: Record<string, Record<string, unknown>> = {};
  if (profiles) {
    for (const pr of profiles as Array<Record<string, unknown>>) {
      const id = pr["id"] as string;
      profileMap[id] = pr;
    }
  }

  const allUserIds = Array.from(
    new Set(
      prosList
        .map((professional) => {
          const v = professional["user_id"];
          return v === undefined || v === null ? "" : String(v);
        })
        .filter(Boolean),
    ),
  );

  const { data: allProfiles } = await supabaseAdmin
    .from("profiles")
    .select("id, full_name, avatar_url")
    .in("id", allUserIds);

  const mergedProfileMap: Record<string, Record<string, unknown>> = {};
  if (allProfiles) {
    for (const pr of allProfiles as Array<Record<string, unknown>>) {
      const id = pr["id"] as string;
      mergedProfileMap[id] = pr;
    }
  }

  return prosList.map((p) => {
    const uid = String(p["user_id"] ?? "");
    const pr = mergedProfileMap[uid] || profileMap[uid] || {};
    const categories = Array.isArray(p["roles"])
      ? (p["roles"] as string[])
      : Array.isArray(p["categories"])
        ? (p["categories"] as string[])
        : [];
    const mergedFullName =
      (pr["full_name"] as string | undefined) ||
      (p["full_name"] as string | undefined) ||
      undefined;
    const mergedAvatarUrl =
      (pr["avatar_url"] as string | undefined) ||
      (p["avatar_url"] as string | undefined) ||
      undefined;

    return {
      id: String(p["id"] ?? ""),
      user_id: uid,
      categories,
      bio: (p["bio"] as string) || undefined,
      booking_rate:
        (p["booking_rate"] as number) || undefined,
      booking_rate_label:
        (p["booking_rate_label"] as string) || "per day",
      location: (p["location"] as string) || undefined,
      handle: (p["handle"] as string) || undefined,
      jobs_done: (p["jobs_done"] as number) || 0,
      rating: (p["rating"] as number) || undefined,
      total_reviews: (p["total_reviews"] as number) || undefined,
      full_name: mergedFullName,
      avatar_url: mergedAvatarUrl,
    };
  });
}

export async function getProfessionalById(
  id: string,
): Promise<Professional | null> {
  const supabaseAdmin = getSupabaseAdmin();
  if (!supabaseAdmin) return null;

  const { data: proById, error: proByIdError } = await supabaseAdmin
    .from("professionals")
    .select("*")
    .eq("id", id)
    .limit(1)
    .maybeSingle();

  let pro = proById;

  if (proByIdError) return null;

  if (!pro) {
    const { data: proByUserId, error: proByUserIdError } = await supabaseAdmin
      .from("professionals")
      .select("*")
      .eq("user_id", id)
      .limit(1)
      .maybeSingle();

    if (proByUserIdError) return null;
    pro = proByUserId;
  }

  if (pro) {
    const uid = String(pro["user_id"] ?? "");

    const { data: profile } = await supabaseAdmin
      .from("profiles")
      .select("id, full_name, avatar_url")
      .eq("id", uid)
      .limit(1)
      .maybeSingle();

    return {
      id: String(pro["id"] ?? ""),
      user_id: uid,
      categories: Array.isArray(pro["roles"])
        ? (pro["roles"] as string[])
        : Array.isArray(pro["categories"])
          ? (pro["categories"] as string[])
          : [],
      bio: (pro["bio"] as string) || undefined,
      booking_rate:
        (pro["booking_rate"] as number) || undefined,
      booking_rate_label:
        (pro["booking_rate_label"] as string) || "per day",
      location: (pro["location"] as string) || undefined,
      handle: (pro["handle"] as string) || undefined,
      jobs_done: (pro["jobs_done"] as number) || 0,
      rating: (pro["rating"] as number) || undefined,
      total_reviews: (pro["total_reviews"] as number) || undefined,
      full_name: (profile?.["full_name"] as string) || undefined,
      avatar_url: (profile?.["avatar_url"] as string) || undefined,
    };
  }

  return null;
}
