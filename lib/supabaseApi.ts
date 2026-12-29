import getSupabaseAdmin from "@/lib/supabaseServer";

export async function authenticateApiRequest(request: Request) {
  const authorization = request.headers.get("authorization");
  const accessToken = authorization?.startsWith("Bearer ")
    ? authorization.slice("Bearer ".length).trim()
    : "";

  if (!accessToken) {
    return { error: "Authentication required", status: 401 as const };
  }

  const supabaseAdmin = getSupabaseAdmin();
  if (!supabaseAdmin) {
    return {
      error: "Supabase admin client unavailable",
      status: 500 as const,
    };
  }

  const { data, error } = await supabaseAdmin.auth.getUser(accessToken);
  if (error || !data.user) {
    return { error: "Invalid or expired session", status: 401 as const };
  }

  return { supabaseAdmin, user: data.user };
}
