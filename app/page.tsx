"use client";

import React, { useState, useRef, useCallback } from "react";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { toast } from "sonner";
import {
  UploadCloud,
  FileText,
  Download,
  RotateCcw,
  CheckCircle2,
  AlertCircle,
  FileCode,
  ShieldCheck,
  Zap,
  Sparkles,
} from "lucide-react";

const MAX_FILE_SIZE_MB = 10;
const MAX_FILE_SIZE_BYTES = MAX_FILE_SIZE_MB * 1024 * 1024;

type ConversionState = "idle" | "converting" | "success" | "error";

interface ConvertedData {
  downloadUrl: string;
  originalFileName: string;
  originalFileSize: number;
  outputFileName: string;
  fileSize: number;
}

export default function Home() {
  const [state, setState] = useState<ConversionState>("idle");
  const [isDragOver, setIsDragOver] = useState(false);
  const [progress, setProgress] = useState(0);
  const [convertingFile, setConvertingFile] = useState<File | null>(null);
  const [convertedData, setConvertedData] = useState<ConvertedData | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const progressIntervalRef = useRef<NodeJS.Timeout | null>(null);

  const validateFile = (file: File): { isValid: boolean; error?: string } => {
    const isPdf =
      file.name.toLowerCase().endsWith(".pdf") ||
      file.type === "application/pdf" ||
      file.type === "application/x-pdf";

    if (!isPdf) {
      return {
        isValid: false,
        error: "Invalid file format. Please upload a valid .pdf file.",
      };
    }

    if (file.size > MAX_FILE_SIZE_BYTES) {
      return {
        isValid: false,
        error: `File is too large (${(file.size / (1024 * 1024)).toFixed(
          1
        )} MB). Maximum allowed size is ${MAX_FILE_SIZE_MB}MB.`,
      };
    }

    if (file.size === 0) {
      return {
        isValid: false,
        error: "The selected PDF file is empty.",
      };
    }

    return { isValid: true };
  };

  const handleConversion = async (file: File) => {
    const validation = validateFile(file);
    if (!validation.isValid) {
      toast.error("Upload failed", {
        description: validation.error,
        icon: <AlertCircle className="w-5 h-5 text-red-500" />,
      });
      return;
    }

    setConvertingFile(file);
    setState("converting");
    setProgress(15);
    setErrorMessage(null);

    if (progressIntervalRef.current) {
      clearInterval(progressIntervalRef.current);
    }
    progressIntervalRef.current = setInterval(() => {
      setProgress((prev) => {
        if (prev >= 88) {
          if (progressIntervalRef.current) clearInterval(progressIntervalRef.current);
          return prev;
        }
        const increment = Math.max(2, Math.floor((90 - prev) / 6));
        return Math.min(prev + increment, 88);
      });
    }, 120);

    try {
      const formData = new FormData();
      formData.append("file", file);

      const response = await fetch("/api/convert", {
        method: "POST",
        body: formData,
      });

      if (progressIntervalRef.current) {
        clearInterval(progressIntervalRef.current);
      }

      const json = await response.json();

      if (!response.ok || !json.success) {
        throw new Error(json.error || "Failed to convert the PDF file.");
      }

      setProgress(100);

      setTimeout(() => {
        setConvertedData({
          downloadUrl: json.downloadUrl,
          originalFileName: json.originalFilename || file.name,
          originalFileSize: json.originalFileSize || file.size,
          outputFileName: json.outputFilename || `${file.name.replace(/\.pdf$/i, "")}.docx`,
          fileSize: json.fileSize || 0,
        });
        setState("success");
        toast.success("Conversion Complete!", {
          description: `"${json.outputFilename}" is ready to download.`,
          icon: <CheckCircle2 className="w-5 h-5 text-emerald-500" />,
        });
      }, 350);
    } catch (err: any) {
      if (progressIntervalRef.current) {
        clearInterval(progressIntervalRef.current);
      }
      const message = err.message || "An unexpected error occurred.";
      setErrorMessage(message);
      setState("error");
      toast.error("Conversion Error", {
        description: message,
        icon: <AlertCircle className="w-5 h-5 text-red-500" />,
      });
    }
  };

  const handleDrop = useCallback((e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragOver(false);

    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      const droppedFile = e.dataTransfer.files[0];
      handleConversion(droppedFile);
    }
  }, []);

  const handleDragOver = useCallback((e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragOver(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragOver(false);
  }, []);

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      const selectedFile = e.target.files[0];
      handleConversion(selectedFile);
    }
  };

  const triggerFileInput = () => {
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
      fileInputRef.current.click();
    }
  };

  const handleReset = () => {
    setState("idle");
    setConvertingFile(null);
    setConvertedData(null);
    setProgress(0);
    setErrorMessage(null);
  };

  const formatFileSize = (bytes: number) => {
    if (!bytes || bytes === 0) return "0 B";
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  };

  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/80 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-tr from-blue-600 to-indigo-600 text-white shadow-md shadow-blue-500/20">
              <FileText className="h-5 w-5" />
            </div>
            <div className="flex flex-col">
              <span className="font-bold text-slate-900 leading-none text-lg tracking-tight">
                PDF<span className="text-blue-600">2</span>DOCX
              </span>
              <span className="text-[11px] text-slate-400 font-medium tracking-wide">
                Document Converter
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="hidden sm:inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700 border border-blue-100">
              <Sparkles className="h-3.5 w-3.5" /> High Precision DOCX
            </span>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 flex flex-col items-center justify-center px-4 py-12 sm:px-6 lg:px-8">
        <div className="w-full max-w-2xl space-y-8">
          {/* Header text */}
          <div className="text-center space-y-3">
            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-slate-900">
              Convert <span className="text-transparent bg-clip-text bg-gradient-to-r from-blue-600 to-indigo-600">PDF to DOCX</span> Online
            </h1>
            <p className="text-base sm:text-lg text-slate-600 max-w-lg mx-auto">
              Fast, reliable and free conversion from PDF to editable Word documents (.docx) without formatting loss.
            </p>
          </div>

          {/* Hidden File Input */}
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,application/pdf"
            className="hidden"
            onChange={handleFileInputChange}
            data-testid="file-input"
          />

          {/* Main Interactive Card */}
          <Card className="border border-slate-200 bg-white shadow-xl shadow-slate-200/60 overflow-hidden">
            <CardHeader className="text-center pb-2 pt-6 sm:pt-8 border-b border-slate-100/80 bg-slate-50/50">
              <CardTitle className="text-xl sm:text-2xl font-bold text-slate-800">
                {state === "idle" && "Upload your PDF"}
                {state === "converting" && "Processing Document"}
                {state === "success" && "Conversion Complete!"}
                {state === "error" && "Conversion Failed"}
              </CardTitle>
              <CardDescription>
                {state === "idle" && "Drag & drop your file below or browse from your device (Max 10MB)"}
                {state === "converting" && "Extracting text and generating Microsoft Word DOCX..."}
                {state === "success" && "Your Word document is ready for instant download"}
                {state === "error" && "We could not process this file. Please try again."}
              </CardDescription>
            </CardHeader>

            <CardContent className="p-6 sm:p-8">
              {/* STATE 1: IDLE / DROPZONE */}
              {state === "idle" && (
                <div
                  onDrop={handleDrop}
                  onDragOver={handleDragOver}
                  onDragLeave={handleDragLeave}
                  onClick={triggerFileInput}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      triggerFileInput();
                    }
                  }}
                  tabIndex={0}
                  role="button"
                  aria-label="Upload PDF file"
                  className={`border-2 border-dashed rounded-2xl p-8 sm:p-12 text-center flex flex-col items-center justify-center transition-all duration-200 cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:border-blue-500 group ${
                    isDragOver
                      ? "border-blue-500 bg-blue-50/60 scale-[1.01]"
                      : "border-slate-300 hover:border-blue-500 hover:bg-slate-50/80 bg-slate-50/30"
                  }`}
                >
                  <div
                    className={`h-16 w-16 mb-4 rounded-2xl flex items-center justify-center transition-all duration-200 ${
                      isDragOver
                        ? "bg-blue-600 text-white scale-110 shadow-lg shadow-blue-500/30"
                        : "bg-blue-50 text-blue-600 group-hover:bg-blue-600 group-hover:text-white group-hover:shadow-md group-hover:shadow-blue-500/20"
                    }`}
                  >
                    <UploadCloud className="h-8 w-8" />
                  </div>

                  <p className="text-base sm:text-lg font-semibold text-slate-800 mb-1">
                    Drag and drop your PDF here
                  </p>
                  <p className="text-sm text-slate-500 mb-6">
                    or click anywhere in the box to browse
                  </p>

                  <Button
                    type="button"
                    variant="default"
                    size="default"
                    className="pointer-events-none shadow-sm group-hover:shadow-md"
                  >
                    Select PDF File
                  </Button>

                  <div className="mt-6 flex items-center gap-4 text-xs font-medium text-slate-400">
                    <span className="flex items-center gap-1">
                      <FileText className="h-3.5 w-3.5 text-slate-400" /> Only .pdf files
                    </span>
                    <span>•</span>
                    <span>Max size: 10 MB</span>
                  </div>
                </div>
              )}

              {/* STATE 2: CONVERTING / PROGRESS */}
              {state === "converting" && (
                <div className="py-8 px-4 flex flex-col items-center justify-center text-center space-y-6">
                  <div className="relative flex items-center justify-center">
                    <div className="h-20 w-20 rounded-2xl bg-blue-50 flex items-center justify-center text-blue-600 animate-pulse">
                      <FileCode className="h-10 w-10" />
                    </div>
                  </div>

                  <div className="space-y-2 w-full max-w-md">
                    <div className="flex items-center justify-between text-sm font-semibold text-slate-700">
                      <span className="flex items-center gap-2 truncate max-w-[280px]">
                        <FileText className="h-4 w-4 text-blue-600 shrink-0" />
                        <span className="truncate">{convertingFile?.name}</span>
                      </span>
                      <span className="text-blue-600 font-mono">{progress}%</span>
                    </div>

                    <Progress value={progress} className="h-3 bg-slate-100" />

                    <div className="flex justify-between items-center text-xs text-slate-400 pt-1">
                      <span>
                        {convertingFile ? formatFileSize(convertingFile.size) : ""}
                      </span>
                      <span className="text-slate-500 font-medium animate-pulse">
                        Converting your file...
                      </span>
                    </div>
                  </div>
                </div>
              )}

              {/* STATE 3: SUCCESS STATE */}
              {state === "success" && convertedData && (
                <div className="py-6 px-2 flex flex-col items-center justify-center text-center space-y-6">
                  {/* Success Icon */}
                  <div className="h-16 w-16 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center shadow-md shadow-emerald-500/10">
                    <CheckCircle2 className="h-10 w-10" />
                  </div>

                  {/* File information pill */}
                  <div className="w-full max-w-md bg-slate-50 border border-slate-200/80 rounded-xl p-4 flex items-center justify-between gap-3 text-left">
                    <div className="flex items-center gap-3 overflow-hidden">
                      <div className="h-10 w-10 shrink-0 rounded-lg bg-blue-600 text-white flex items-center justify-center font-bold text-xs tracking-wider">
                        DOCX
                      </div>
                      <div className="overflow-hidden">
                        <p className="text-sm font-semibold text-slate-800 truncate" title={convertedData.outputFileName}>
                          {convertedData.outputFileName}
                        </p>
                        <p className="text-xs text-slate-500">
                          Original: {convertedData.originalFileName} ({formatFileSize(convertedData.originalFileSize)})
                        </p>
                      </div>
                    </div>
                    <span className="inline-flex items-center text-xs font-semibold text-emerald-600 bg-emerald-50 border border-emerald-200/60 px-2 py-0.5 rounded-md shrink-0">
                      Ready
                    </span>
                  </div>

                  {/* Action Buttons */}
                  <div className="flex flex-col sm:flex-row items-center gap-3 w-full max-w-md pt-2">
                    <a
                      href={convertedData.downloadUrl}
                      download={convertedData.outputFileName}
                      onClick={() => {
                        toast.info("Download started", {
                          description: `Saving ${convertedData.outputFileName}`,
                        });
                      }}
                      className="w-full sm:flex-1 inline-flex items-center justify-center gap-2 rounded-xl text-sm font-semibold h-12 px-8 bg-blue-600 hover:bg-blue-700 text-white shadow-md shadow-blue-500/20 active:scale-[0.98] transition-all cursor-pointer"
                    >
                      <Download className="h-5 w-5" /> Download DOCX
                    </a>
                    <Button
                      onClick={handleReset}
                      variant="outline"
                      size="lg"
                      className="w-full sm:w-auto text-slate-700 hover:text-slate-900 border-slate-300"
                    >
                      <RotateCcw className="h-4 w-4" /> Convert Another
                    </Button>
                  </div>
                </div>
              )}

              {/* STATE 4: ERROR STATE */}
              {state === "error" && (
                <div className="py-6 px-2 flex flex-col items-center justify-center text-center space-y-6">
                  <div className="h-16 w-16 rounded-full bg-red-100 text-red-600 flex items-center justify-center">
                    <AlertCircle className="h-10 w-10" />
                  </div>

                  <div className="space-y-2 max-w-md">
                    <h4 className="text-lg font-bold text-slate-800">
                      Unable to Convert File
                    </h4>
                    <p className="text-sm text-red-600 bg-red-50 border border-red-100 rounded-lg p-3">
                      {errorMessage || "An unexpected error occurred during processing."}
                    </p>
                  </div>

                  <Button
                    onClick={handleReset}
                    variant="default"
                    size="lg"
                    className="w-full max-w-xs"
                  >
                    <RotateCcw className="h-4 w-4" /> Try Again
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Feature Highlights Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4">
            <div className="flex items-start gap-3.5 p-4 rounded-xl bg-white border border-slate-200/80 shadow-sm">
              <div className="h-9 w-9 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                <Zap className="h-5 w-5" />
              </div>
              <div className="space-y-0.5">
                <h3 className="text-sm font-bold text-slate-800">Instant Speed</h3>
                <p className="text-xs text-slate-500 leading-relaxed">
                  Processes and converts documents in seconds.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3.5 p-4 rounded-xl bg-white border border-slate-200/80 shadow-sm">
              <div className="h-9 w-9 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <div className="space-y-0.5">
                <h3 className="text-sm font-bold text-slate-800">100% Private</h3>
                <p className="text-xs text-slate-500 leading-relaxed">
                  Files are processed securely in memory and never stored.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3.5 p-4 rounded-xl bg-white border border-slate-200/80 shadow-sm">
              <div className="h-9 w-9 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                <Sparkles className="h-5 w-5" />
              </div>
              <div className="space-y-0.5">
                <h3 className="text-sm font-bold text-slate-800">Editable DOCX</h3>
                <p className="text-xs text-slate-500 leading-relaxed">
                  Generates valid Microsoft Word .docx files.
                </p>
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-200 bg-white/60 py-6 text-center text-xs text-slate-500">
        <div className="mx-auto max-w-6xl px-4 flex flex-col sm:flex-row items-center justify-between gap-2">
          <p>© {new Date().getFullYear()} PDF2DOCX Converter. All rights reserved.</p>
          <p className="flex items-center gap-1">
            Built with Next.js App Router & Tailwind CSS
          </p>
        </div>
      </footer>
    </div>
  );
}
