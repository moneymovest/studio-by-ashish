import { NextResponse } from "next/server";
import { authenticateApiRequest } from "@/lib/supabaseApi";

type ReviewCreateBody = {
  professionalId?: string;
  rating?: number;
  reviewText?: string;
};

export async function POST(request: Request) {
  const auth = await authenticateApiRequest(request);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const body = (await request.json().catch(() => ({}))) as ReviewCreateBody;
  const professionalId = body.professionalId?.trim();
  const rating = Number(body.rating);
  const reviewText = body.reviewText?.trim() || null;

  if (!professionalId) {
    return NextResponse.json(
      { error: "professionalId is required" },
      { status: 400 },
    );
  }
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    return NextResponse.json(
      { error: "Rating must be between 1 and 5" },
      { status: 400 },
    );
  }

  const { data: completedBooking } = await auth.supabaseAdmin
    .from("bookings")
    .select("id")
    .eq("professional_id", professionalId)
    .eq("client_id", auth.user.id)
    .eq("status", "completed")
    .limit(1)
    .maybeSingle();

  if (!completedBooking) {
    return NextResponse.json(
      { error: "Reviews are available only after a completed booking" },
      { status: 403 },
    );
  }

  const { data: existing } = await auth.supabaseAdmin
    .from("reviews")
    .select("id")
    .eq("professional_id", professionalId)
    .eq("client_id", auth.user.id)
    .limit(1)
    .maybeSingle();

  if (existing) {
    return NextResponse.json(
      { error: "You have already reviewed this professional" },
      { status: 409 },
    );
  }

  const { data, error } = await auth.supabaseAdmin
    .from("reviews")
    .insert({
      professional_id: professionalId,
      client_id: auth.user.id,
      rating,
      review_text: reviewText,
    })
    .select("*")
    .maybeSingle();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ review: data }, { status: 201 });
}

export async function PATCH(request: Request) {
  const auth = await authenticateApiRequest(request);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const body = (await request.json().catch(() => ({}))) as {
    reviewId?: string;
    rating?: number;
    reviewText?: string;
  };
  if (!body.reviewId) {
    return NextResponse.json(
      { error: "reviewId is required" },
      { status: 400 },
    );
  }
  const rating = Number(body.rating);
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    return NextResponse.json(
      { error: "Rating must be between 1 and 5" },
      { status: 400 },
    );
  }

  const { data: review } = await auth.supabaseAdmin
    .from("reviews")
    .select("id,client_id")
    .eq("id", body.reviewId)
    .maybeSingle();

  if (!review) {
    return NextResponse.json({ error: "Review not found" }, { status: 404 });
  }
  if (review.client_id !== auth.user.id) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { data, error } = await auth.supabaseAdmin
    .from("reviews")
    .update({ rating, review_text: body.reviewText?.trim() || null })
    .eq("id", body.reviewId)
    .select("*")
    .maybeSingle();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }
  return NextResponse.json({ review: data });
}

export async function DELETE(request: Request) {
  const auth = await authenticateApiRequest(request);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const reviewId = new URL(request.url).searchParams.get("reviewId")?.trim();
  if (!reviewId) {
    return NextResponse.json(
      { error: "reviewId is required" },
      { status: 400 },
    );
  }

  const { data: review } = await auth.supabaseAdmin
    .from("reviews")
    .select("id,client_id")
    .eq("id", reviewId)
    .maybeSingle();

  if (!review) {
    return NextResponse.json({ error: "Review not found" }, { status: 404 });
  }
  if (review.client_id !== auth.user.id) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { error } = await auth.supabaseAdmin
    .from("reviews")
    .delete()
    .eq("id", reviewId);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }
  return NextResponse.json({ ok: true });
}
