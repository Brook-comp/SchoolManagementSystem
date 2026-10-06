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
    return NextResponse.json({ error: "Invalid assignment ID" }, { status: 400 });
  }
  try {
    await query("DELETE FROM teacher_assignments WHERE id = ?", [id]);
    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("[admin/assignments DELETE]", err);
    return NextResponse.json({ error: "Failed to delete assignment" }, { status: 500 });
  }
}
