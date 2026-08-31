import { NextRequest, NextResponse } from "next/server";
import { reconstructDocumentFromPdf } from "@/lib/converter";
import { saveConvertedDocument } from "@/lib/store";
import { randomUUID } from "crypto";

const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024;

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const file = formData.get("file");

    if (!file || !(file instanceof File)) {
      return NextResponse.json(
        { error: "No PDF file provided. Please upload a file." },
        { status: 400 }
      );
    }

    const isPdfExtension = file.name.toLowerCase().endsWith(".pdf");
    const isPdfMime =
      file.type === "application/pdf" ||
      file.type === "application/x-pdf" ||
      file.type === "";

    if (!isPdfExtension && !isPdfMime) {
      return NextResponse.json(
        { error: "Invalid file type. Only PDF files are supported." },
        { status: 400 }
      );
    }

    if (file.size > MAX_FILE_SIZE_BYTES) {
      return NextResponse.json(
        { error: "File size exceeds the 10MB limit. Please upload a smaller file." },
        { status: 400 }
      );
    }

    if (file.size === 0) {
      return NextResponse.json(
        { error: "The uploaded file is empty." },
        { status: 400 }
      );
    }

    const fileBuffer = await file.arrayBuffer();

    // Perform smart block & layout reconstruction conversion to DOCX
    const { docxBuffer, outputFilename } = await reconstructDocumentFromPdf(
      fileBuffer,
      file.name
    );

    // Save document to store
    const fileId = randomUUID();
    saveConvertedDocument(fileId, docxBuffer, outputFilename);

    const downloadUrl = `/api/download/${fileId}/${encodeURIComponent(outputFilename)}`;

    return NextResponse.json({
      success: true,
      fileId,
      outputFilename,
      downloadUrl,
      fileSize: docxBuffer.length,
      originalFilename: file.name,
      originalFileSize: file.size,
    });
  } catch (error) {
    console.error("Error during PDF to DOCX conversion:", error);
    return NextResponse.json(
      {
        error:
          "An unexpected error occurred while converting your PDF. Please try again.",
      },
      { status: 500 }
    );
  }
}
