import { NextRequest, NextResponse } from "next/server";
import { getConvertedDocument } from "@/lib/store";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string; filename: string }> }
) {
  const { id, filename } = await context.params;

  const stored = getConvertedDocument(id);
  if (!stored) {
    return new NextResponse(
      "Download link has expired or file was not found. Please convert the file again.",
      { status: 404, headers: { "Content-Type": "text/plain" } }
    );
  }

  let targetFilename = stored.filename || decodeURIComponent(filename) || "document.docx";
  if (!targetFilename.toLowerCase().endsWith(".docx")) {
    targetFilename += ".docx";
  }

  // Remove any quotes, slashes or illegal Windows characters
  const cleanFilename = targetFilename.replace(/[/\\?%*:|"<>]/g, "_");
  const safeAsciiFilename = cleanFilename.replace(/[^\x20-\x7E]/g, "_");

  const uint8 = new Uint8Array(stored.buffer);

  return new Response(uint8, {
    status: 200,
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "Content-Disposition": `attachment; filename="${safeAsciiFilename}"; filename*=UTF-8''${encodeURIComponent(
        cleanFilename
      )}`,
      "Content-Length": uint8.byteLength.toString(),
      "Cache-Control": "no-store, no-cache, must-revalidate",
    },
  });
}
