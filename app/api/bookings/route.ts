import { NextResponse } from "next/server";
import { authenticateApiRequest } from "@/lib/supabaseApi";

type BookingCreateBody = {
  professionalId?: string;
  serviceId?: string;
  requestedDate?: string;
  notes?: string;
};

type BookingUpdateBody = {
  bookingId?: string;
  status?: "confirmed" | "completed";
};

export async function POST(request: Request) {
  const auth = await authenticateApiRequest(request);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const body = (await request.json().catch(() => ({}))) as BookingCreateBody;
  const professionalId = body.professionalId?.trim();
  if (!professionalId) {
    return NextResponse.json(
      { error: "professionalId is required" },
      { status: 400 },
    );
  }
  const requestedDate = body.requestedDate?.trim() || null;
  if (
    requestedDate &&
    (!/^\d{4}-\d{2}-\d{2}$/.test(requestedDate) ||
      Number.isNaN(new Date(`${requestedDate}T00:00:00Z`).getTime()))
  ) {
    return NextResponse.json(
      { error: "requestedDate must be a valid YYYY-MM-DD date" },
      { status: 400 },
    );
  }
  if (requestedDate && requestedDate < new Date().toISOString().slice(0, 10)) {
    return NextResponse.json(
      { error: "Requested date cannot be in the past" },
      { status: 400 },
    );
  }
  const notes = body.notes?.trim().slice(0, 2000) || null;
  const serviceId = body.serviceId?.trim() || null;

  if (serviceId) {
    const { data: service } = await auth.supabaseAdmin
      .from("services")
      .select("id")
      .eq("id", serviceId)
      .eq("professional_id", professionalId)
      .maybeSingle();
    if (!service) {
      return NextResponse.json(
        { error: "Selected service is not available" },
        { status: 400 },
      );
    }
  }

  const { data: professional, error: professionalError } =
    await auth.supabaseAdmin
      .from("professionals")
      .select("id,user_id")
      .eq("id", professionalId)
      .maybeSingle();

  if (professionalError) {
    return NextResponse.json(
      { error: professionalError.message },
      { status: 500 },
    );
  }
  if (!professional) {
    return NextResponse.json(
      { error: "Professional not found" },
      { status: 404 },
    );
  }
  if (professional.user_id === auth.user.id) {
    return NextResponse.json(
      { error: "A professional cannot book their own profile" },
      { status: 400 },
    );
  }

  const { data: existing } = await auth.supabaseAdmin
    .from("bookings")
    .select("id,status")
    .eq("professional_id", professionalId)
    .eq("client_id", auth.user.id)
    .in("status", ["inquiry", "confirmed"])
    .limit(1)
    .maybeSingle();

  if (existing) {
    return NextResponse.json(
      { error: "You already have an active inquiry or booking with this professional" },
      { status: 409 },
    );
  }

  const { data, error } = await auth.supabaseAdmin
    .from("bookings")
    .insert({
      professional_id: professionalId,
      client_id: auth.user.id,
      status: "inquiry",
      service_id: serviceId,
      requested_date: requestedDate,
      notes,
    })
    .select("*")
    .maybeSingle();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ booking: data }, { status: 201 });
}

export async function PATCH(request: Request) {
  const auth = await authenticateApiRequest(request);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const body = (await request.json().catch(() => ({}))) as BookingUpdateBody;
  if (!body.bookingId || !body.status) {
    return NextResponse.json(
      { error: "bookingId and status are required" },
      { status: 400 },
    );
  }

  const { data: booking, error: lookupError } = await auth.supabaseAdmin
    .from("bookings")
    .select("id,professional_id,status")
    .eq("id", body.bookingId)
    .maybeSingle();

  if (lookupError) {
    return NextResponse.json(
      { error: lookupError.message },
      { status: 500 },
    );
  }
  if (!booking) {
    return NextResponse.json({ error: "Booking not found" }, { status: 404 });
  }

  const { data: professional } = await auth.supabaseAdmin
    .from("professionals")
    .select("user_id")
    .eq("id", booking.professional_id)
    .maybeSingle();

  if (!professional || professional.user_id !== auth.user.id) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const allowed =
    (booking.status === "inquiry" && body.status === "confirmed") ||
    (booking.status === "confirmed" && body.status === "completed");

  if (!allowed) {
    return NextResponse.json(
      { error: "Invalid booking status transition" },
      { status: 400 },
    );
  }

  const { data, error } = await auth.supabaseAdmin
    .from("bookings")
    .update({ status: body.status, updated_at: new Date().toISOString() })
    .eq("id", body.bookingId)
    .select("*")
    .maybeSingle();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ booking: data });
}

export async function DELETE(request: Request) {
  const auth = await authenticateApiRequest(request);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const bookingId = new URL(request.url).searchParams.get("bookingId")?.trim();
  if (!bookingId) {
    return NextResponse.json(
      { error: "bookingId is required" },
      { status: 400 },
    );
  }

  const { data: booking } = await auth.supabaseAdmin
    .from("bookings")
    .select("id,client_id,status")
    .eq("id", bookingId)
    .maybeSingle();

  if (!booking) {
    return NextResponse.json({ error: "Booking not found" }, { status: 404 });
  }
  if (booking.client_id !== auth.user.id || booking.status !== "inquiry") {
    return NextResponse.json(
      { error: "Only the client can cancel an inquiry" },
      { status: 403 },
    );
  }

  const { error } = await auth.supabaseAdmin
    .from("bookings")
    .delete()
    .eq("id", bookingId);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ ok: true });
}
