import sys
import os
from pdf2docx import Converter

def convert_pdf(pdf_path, docx_path):
    cv = None
    try:
        cv = Converter(pdf_path)
        # Convert all pages with full layout analysis (tables, multi-column, shapes)
        cv.convert(docx_path, start=0, end=None)
        print("CONVERSION_SUCCESS")
    except Exception as e:
        print(f"CONVERSION_ERROR: {str(e)}", file=sys.stderr)
        sys.exit(1)
    finally:
        if cv:
            cv.close()

if __name__ == "__main__":
    if len(sys.argv) < 3:
        print("Usage: python convert_pdf.py <input.pdf> <output.docx>", file=sys.stderr)
        sys.exit(1)
    
    input_pdf = sys.argv[1]
    output_docx = sys.argv[2]
    convert_pdf(input_pdf, output_docx)
