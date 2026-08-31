import fs from "fs/promises";
import path from "path";
import os from "os";
import { spawn } from "child_process";
import { randomUUID } from "crypto";
import { getDocumentProxy } from "unpdf";
import {
  Document,
  Paragraph,
  TextRun,
  Table,
  Packer,
  HeadingLevel,
  AlignmentType,
} from "docx";

interface TextItem {
  str: string;
  x: number;
  y: number;
  width: number;
  height: number;
  fontSize: number;
  fontName: string;
}

interface VisualLine {
  items: TextItem[];
  text: string;
  x: number;
  y: number;
  maxX: number;
  maxFontSize: number;
  isAllUpper: boolean;
  isBullet: boolean;
  bulletPrefix?: string;
  cleanText: string;
}

enum BlockType {
  HEADING_1,
  HEADING_2,
  BULLET_ITEM,
  PARAGRAPH,
}

interface ContentBlock {
  type: BlockType;
  lines: VisualLine[];
  text: string;
  fontSize: number;
  bulletPrefix?: string;
}

/**
 * Primary Layout Engine:
 * Uses Python pdf2docx with OpenCV layout analysis to perfectly preserve
 * 2-column resume layouts, multi-column tables, borders, and typography.
 */
async function convertWithPythonEngine(
  fileBuffer: ArrayBuffer,
  originalFilename: string
): Promise<Buffer> {
  const tempDir = os.tmpdir();
  const fileId = randomUUID();
  const tempInputPdf = path.join(tempDir, `input_${fileId}.pdf`);
  const tempOutputDocx = path.join(tempDir, `output_${fileId}.docx`);
  const scriptPath = path.resolve(process.cwd(), "scripts", "convert_pdf.py");

  await fs.writeFile(tempInputPdf, Buffer.from(fileBuffer));

  return new Promise<Buffer>((resolve, reject) => {
    const pythonProc = spawn("python", [scriptPath, tempInputPdf, tempOutputDocx], {
      windowsHide: true,
    });

    let stderr = "";
    pythonProc.stderr.on("data", (data) => {
      stderr += data.toString();
    });

    pythonProc.on("close", async (code) => {
      try {
        if (code === 0) {
          const docxBuffer = await fs.readFile(tempOutputDocx);
          resolve(docxBuffer);
        } else {
          reject(new Error(`Python conversion failed (code ${code}): ${stderr}`));
        }
      } catch (err) {
        reject(err);
      } finally {
        // Clean up temp files
        await fs.unlink(tempInputPdf).catch(() => {});
        await fs.unlink(tempOutputDocx).catch(() => {});
      }
    });

    pythonProc.on("error", async (err) => {
      await fs.unlink(tempInputPdf).catch(() => {});
      await fs.unlink(tempOutputDocx).catch(() => {});
      reject(err);
    });
  });
}

/**
 * Fallback TypeScript Parser:
 * Coordinates-aware parser for environments without Python.
 */
async function convertWithTypeScriptFallback(
  fileBuffer: ArrayBuffer,
  originalFilename: string
): Promise<Buffer> {
  const docProxy = await getDocumentProxy(new Uint8Array(fileBuffer));
  const numPages = docProxy.numPages;
  const docChildren: (Paragraph | Table)[] = [];
  const allFontSizes: number[] = [];

  for (let pageNum = 1; pageNum <= numPages; pageNum++) {
    const page = await docProxy.getPage(pageNum);
    const textContent = await page.getTextContent();
    const pageItems: TextItem[] = [];

    for (const rawItem of textContent.items) {
      if ("str" in rawItem && rawItem.str.trim().length > 0) {
        const [scaleX, , , scaleY, x, y] = rawItem.transform;
        const fontSize = Math.abs(scaleY || scaleX || 12);
        allFontSizes.push(fontSize);

        pageItems.push({
          str: rawItem.str,
          x: Math.round(x * 10) / 10,
          y: Math.round(y * 10) / 10,
          width: Math.round(rawItem.width * 10) / 10,
          height: Math.round((rawItem.height || fontSize) * 10) / 10,
          fontSize: Math.round(fontSize * 10) / 10,
          fontName: rawItem.fontName || "",
        });
      }
    }

    if (pageItems.length === 0) continue;

    allFontSizes.sort((a, b) => a - b);
    const medianFontSize =
      allFontSizes.length > 0
        ? allFontSizes[Math.floor(allFontSizes.length / 2)]
        : 11;

    const lines: VisualLine[] = [];
    pageItems.sort((a, b) => b.y - a.y || a.x - b.x);

    for (const item of pageItems) {
      const matchingLine = lines.find(
        (l) => Math.abs(l.y - item.y) <= Math.max(3.5, item.fontSize * 0.35)
      );

      if (matchingLine) {
        matchingLine.items.push(item);
        matchingLine.x = Math.min(matchingLine.x, item.x);
        matchingLine.maxX = Math.max(matchingLine.maxX, item.x + item.width);
        matchingLine.maxFontSize = Math.max(
          matchingLine.maxFontSize,
          item.fontSize
        );
      } else {
        lines.push({
          items: [item],
          text: "",
          x: item.x,
          y: item.y,
          maxX: item.x + item.width,
          maxFontSize: item.fontSize,
          isAllUpper: false,
          isBullet: false,
          cleanText: "",
        });
      }
    }

    lines.sort((a, b) => b.y - a.y);

    for (const line of lines) {
      line.items.sort((a, b) => a.x - b.x);
      let lineStr = "";
      for (let i = 0; i < line.items.length; i++) {
        const cur = line.items[i];
        if (i > 0) {
          const prev = line.items[i - 1];
          const gap = cur.x - (prev.x + prev.width);
          if (gap > 2.5 && !lineStr.endsWith(" ") && !cur.str.startsWith(" ")) {
            lineStr += " ";
          }
        }
        lineStr += cur.str;
      }

      line.text = lineStr.trim();
      const upperOnly = line.text.replace(/[^A-Za-z]/g, "");
      line.isAllUpper =
        upperOnly.length > 3 && upperOnly === upperOnly.toUpperCase();

      const bulletMatch = line.text.match(
        /^([•●▪\-\*\u2022\u2023\u25E6\u2043\u2219]|(?:\d+|[a-zA-Z]|\([0-9a-zA-Z]+\))[\.\)])\s+(.*)$/
      );

      if (bulletMatch) {
        line.isBullet = true;
        line.bulletPrefix = bulletMatch[1];
        line.cleanText = bulletMatch[2].trim();
      } else {
        line.cleanText = line.text;
      }
    }

    const validLines = lines.filter((l) => l.text.length > 0);
    const blocks: ContentBlock[] = [];
    let currentBlock: ContentBlock | null = null;

    for (let i = 0; i < validLines.length; i++) {
      const line = validLines[i];
      const prevLine = i > 0 ? validLines[i - 1] : null;

      const isHeading1 =
        line.maxFontSize >= medianFontSize * 1.45 ||
        (line.maxFontSize >= medianFontSize * 1.25 && line.isAllUpper);
      const isHeading2 =
        line.maxFontSize >= medianFontSize * 1.18 ||
        (line.isAllUpper && line.text.length < 80 && !line.text.endsWith("."));

      const verticalGap = prevLine ? prevLine.y - line.y : 0;
      const normalLineHeight = line.maxFontSize * 1.4;
      const isLargeGap = verticalGap > normalLineHeight * 1.6;

      if (isHeading1) {
        if (currentBlock) blocks.push(currentBlock);
        currentBlock = {
          type: BlockType.HEADING_1,
          lines: [line],
          text: line.text,
          fontSize: line.maxFontSize,
        };
        blocks.push(currentBlock);
        currentBlock = null;
      } else if (isHeading2) {
        if (currentBlock) blocks.push(currentBlock);
        currentBlock = {
          type: BlockType.HEADING_2,
          lines: [line],
          text: line.text,
          fontSize: line.maxFontSize,
        };
        blocks.push(currentBlock);
        currentBlock = null;
      } else if (line.isBullet) {
        if (currentBlock) blocks.push(currentBlock);
        currentBlock = {
          type: BlockType.BULLET_ITEM,
          lines: [line],
          text: line.cleanText,
          fontSize: line.maxFontSize,
          bulletPrefix: line.bulletPrefix,
        };
        blocks.push(currentBlock);
        currentBlock = null;
      } else {
        const shouldStartNewParagraph =
          !currentBlock ||
          currentBlock.type !== BlockType.PARAGRAPH ||
          isLargeGap ||
          (prevLine &&
            (prevLine.text.endsWith(":") ||
              prevLine.text.endsWith("?") ||
              prevLine.isBullet));

        if (shouldStartNewParagraph || !currentBlock) {
          if (currentBlock) blocks.push(currentBlock);
          currentBlock = {
            type: BlockType.PARAGRAPH,
            lines: [line],
            text: line.text,
            fontSize: line.maxFontSize,
          };
        } else {
          currentBlock.lines.push(line);
          if (currentBlock.text.endsWith("-")) {
            currentBlock.text =
              currentBlock.text.slice(0, -1) + line.text;
          } else {
            currentBlock.text += " " + line.text;
          }
        }
      }
    }

    if (currentBlock) blocks.push(currentBlock);

    for (const block of blocks) {
      if (block.type === BlockType.HEADING_1) {
        docChildren.push(
          new Paragraph({
            heading: HeadingLevel.HEADING_1,
            spacing: { before: 280, after: 140 },
            children: [
              new TextRun({
                text: block.text,
                bold: true,
                size: 32,
                font: "Calibri",
                color: "1F497D",
              }),
            ],
          })
        );
      } else if (block.type === BlockType.HEADING_2) {
        docChildren.push(
          new Paragraph({
            heading: HeadingLevel.HEADING_2,
            spacing: { before: 220, after: 100 },
            children: [
              new TextRun({
                text: block.text,
                bold: true,
                size: 26,
                font: "Calibri",
                color: "2E75B6",
              }),
            ],
          })
        );
      } else if (block.type === BlockType.BULLET_ITEM) {
        docChildren.push(
          new Paragraph({
            bullet: { level: 0 },
            spacing: { after: 100, line: 276 },
            children: [
              new TextRun({
                text: block.text,
                size: 22,
                font: "Calibri",
                color: "222222",
              }),
            ],
          })
        );
      } else {
        docChildren.push(
          new Paragraph({
            spacing: { after: 140, line: 276 },
            children: [
              new TextRun({
                text: block.text,
                size: 22,
                font: "Calibri",
                color: "222222",
              }),
            ],
          })
        );
      }
    }

    if (pageNum < numPages) {
      docChildren.push(
        new Paragraph({
          spacing: { before: 200, after: 200 },
          alignment: AlignmentType.CENTER,
          children: [
            new TextRun({
              text: `--- Page ${pageNum} End ---`,
              italics: true,
              size: 18,
              font: "Calibri",
              color: "AAAAAA",
            }),
          ],
        })
      );
    }
  }

  const doc = new Document({
    creator: "PDF2DOCX Converter",
    title: originalFilename.replace(/\.pdf$/i, ""),
    sections: [
      {
        properties: {
          page: {
            margin: { top: 1440, right: 1440, bottom: 1440, left: 1440 },
          },
        },
        children:
          docChildren.length > 0
            ? docChildren
            : [
                new Paragraph({
                  children: [new TextRun({ text: "Empty document", font: "Calibri" })],
                }),
              ],
      },
    ],
  });

  return await Packer.toBuffer(doc);
}

/**
 * Main Conversion Function:
 * First attempts high-fidelity OpenCV & layout-aware Python engine (for perfect 2-column layouts & tables).
 * Gracefully falls back to TypeScript parser if needed.
 */
export async function reconstructDocumentFromPdf(
  fileBuffer: ArrayBuffer,
  originalFilename: string
): Promise<{ docxBuffer: Buffer; outputFilename: string }> {
  const baseName = originalFilename.replace(/\.pdf$/i, "");
  const outputFilename = `${baseName}.docx`;

  try {
    const docxBuffer = await convertWithPythonEngine(fileBuffer, originalFilename);
    return { docxBuffer, outputFilename };
  } catch (pythonErr) {
    console.warn("Python layout engine encountered an issue, using fallback:", pythonErr);
    const docxBuffer = await convertWithTypeScriptFallback(fileBuffer, originalFilename);
    return { docxBuffer, outputFilename };
  }
}
