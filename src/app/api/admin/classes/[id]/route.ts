import { NextRequest, NextResponse } from "next/server";
import { query } from "@/lib/db";
import { getAuthUser } from "@/lib/auth";

export async function DELETE(
  _req: NextRequest,
  { params }: { params: { id: string } }
) {
  const user = getAuthUser();
  if (!user || user.role !== "admin") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  const id = parseInt(params.id);
  if (isNaN(id) || id <= 0) {
    return NextResponse.json({ error: "Invalid class ID" }, { status: 400 });
  }

  try {
    await query("DELETE FROM classes WHERE id = ?", [id]);
    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("[admin/classes DELETE]", err);
    return NextResponse.json({ error: "Failed to delete class" }, { status: 500 });
  }
}

export async function PUT(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const user = getAuthUser();
  if (!user || user.role !== "admin") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  const id = parseInt(params.id);
  if (isNaN(id) || id <= 0) {
    return NextResponse.json({ error: "Invalid class ID" }, { status: 400 });
  }

  let body: { max_capacity?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const capacity = parseInt(String(body.max_capacity));
  if (isNaN(capacity) || capacity < 1 || capacity > 200) {
    return NextResponse.json(
      { error: "Max capacity must be between 1 and 200" },
      { status: 400 }
    );
  }

  try {
    await query("UPDATE classes SET max_capacity = ? WHERE id = ?", [capacity, id]);
    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("[admin/classes PUT]", err);
    return NextResponse.json({ error: "Failed to update capacity" }, { status: 500 });
  }
}
