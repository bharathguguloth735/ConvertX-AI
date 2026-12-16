import React, { useState, useCallback, useEffect } from "react";
import { useDropzone } from "react-dropzone";
import { motion, AnimatePresence } from "framer-motion";
import {
  ArrowLeft, Camera, PenTool, UploadCloud, CheckCircle2,
  Download, RotateCcw, Zap, ChevronRight, Info,
  Building2, Landmark, Shield, Scale, Settings2, GraduationCap,
  Calendar, AlertCircle
} from "lucide-react";
import BackToToolsButton from "@/components/BackToToolsButton";
import { GuestModeBanner } from '../common/GuestModeBanner';
import apiClient, { getUserFriendlyErrorMessage } from "@/api/client";
import { getDownloadUrlWithToken, getOpenUrlWithToken } from "@/utils/downloadHelper";
import toast from "react-hot-toast";
import { SubscriptionDownloadGate } from "@/components/SubscriptionDownloadGate";
import { useToolSubscriptionGate } from "@/hooks/useToolSubscriptionGate";
import { useToolKeyboardAndPaste } from "@/hooks/useToolKeyboardAndPaste";

// ─── Types ────────────────────────────────────────────────────────────────────
interface ExamSpec {
  name: string;
  photo: { minKb: number; maxKb: number; width: number; height: number; format: string; ink?: string };
  signature: { minKb: number; maxKb: number; width: number; height: number; format: string; ink?: string };
}
interface ExamCategory {
  id: string; label: string; subtitle: string;
  Icon: React.ElementType; iconBg: string; iconColor: string;
  exams: ExamSpec[];
}
interface ProcessResult {
  downloadUrl: string; filename: string;
  width: number; height: number; sizeKb: number; dpi: number; format: string;
}
type Screen = "categories" | "exams" | "resizer";

// ─── Data ─────────────────────────────────────────────────────────────────────
const CATEGORIES: ExamCategory[] = [
  {
    id: "central", label: "Central Exams", subtitle: "UPSC, SSC, Railways, UGC NET",
    Icon: Landmark, iconBg: "bg-indigo-50", iconColor: "text-indigo-600",
    exams: [
      { name: "UPSC CSE/NDA/CDS", photo: { minKb: 20, maxKb: 300, width: 350, height: 450, format: "JPG", ink: "Black/Blue" }, signature: { minKb: 4, maxKb: 20, width: 140, height: 60, format: "JPG", ink: "Black/Blue" } },
      { name: "SSC CGL/MTS/CHSL", photo: { minKb: 20, maxKb: 50, width: 350, height: 450, format: "JPG", ink: "Black" }, signature: { minKb: 10, maxKb: 20, width: 140, height: 60, format: "JPG", ink: "Black" } },
      { name: "SSC GD Constable", photo: { minKb: 20, maxKb: 50, width: 350, height: 450, format: "JPG", ink: "Black" }, signature: { minKb: 10, maxKb: 20, width: 280, height: 90, format: "JPG", ink: "Black" } },
      { name: "NDA / NA Exam", photo: { minKb: 20, maxKb: 300, width: 350, height: 350, format: "JPG", ink: "Black" }, signature: { minKb: 20, maxKb: 300, width: 350, height: 350, format: "JPG", ink: "Black" } },
      { name: "UGC NET", photo: { minKb: 10, maxKb: 200, width: 200, height: 230, format: "JPG", ink: "Black" }, signature: { minKb: 4, maxKb: 30, width: 140, height: 60, format: "JPG", ink: "Black" } },
      { name: "Railways RRB NTPC", photo: { minKb: 20, maxKb: 50, width: 350, height: 450, format: "JPG", ink: "Black/Blue" }, signature: { minKb: 10, maxKb: 40, width: 500, height: 200, format: "JPG", ink: "Black/Blue" } },
      { name: "RRB Group D", photo: { minKb: 20, maxKb: 50, width: 350, height: 450, format: "JPG", ink: "Black/Blue" }, signature: { minKb: 10, maxKb: 20, width: 140, height: 60, format: "JPG", ink: "Black/Blue" } },
    ],
  },
  {
    id: "state", label: "State Exams", subtitle: "State PSCs, DSSSB, RSMSSB",
    Icon: Building2, iconBg: "bg-emerald-50", iconColor: "text-emerald-600",
    exams: [
      { name: "DSSSB (Delhi)", photo: { minKb: 10, maxKb: 100, width: 200, height: 230, format: "JPG", ink: "Black" }, signature: { minKb: 4, maxKb: 20, width: 140, height: 60, format: "JPG", ink: "Black" } },
      { name: "RSMSSB (Rajasthan)", photo: { minKb: 10, maxKb: 100, width: 200, height: 230, format: "JPG", ink: "Black/Blue" }, signature: { minKb: 4, maxKb: 30, width: 140, height: 60, format: "JPG", ink: "Black/Blue" } },
      { name: "MPPSC (MP PSC)", photo: { minKb: 20, maxKb: 150, width: 350, height: 450, format: "JPG", ink: "Black" }, signature: { minKb: 10, maxKb: 50, width: 140, height: 60, format: "JPG", ink: "Black" } },
      { name: "KPSC (Karnataka)", photo: { minKb: 10, maxKb: 150, width: 200, height: 250, format: "JPG", ink: "Black" }, signature: { minKb: 4, maxKb: 30, width: 140, height: 60, format: "JPG", ink: "Black" } },
      { name: "UPPSC (UP PSC)", photo: { minKb: 20, maxKb: 100, width: 200, height: 230, format: "JPG", ink: "Black/Blue" }, signature: { minKb: 10, maxKb: 30, width: 200, height: 100, format: "JPG", ink: "Black/Blue" } },
      { name: "TNPSC (Tamil Nadu)", photo: { minKb: 20, maxKb: 100, width: 240, height: 320, format: "JPG", ink: "Black" }, signature: { minKb: 10, maxKb: 40, width: 160, height: 80, format: "JPG", ink: "Black" } },
    ],
  },
  {
    id: "banking", label: "Banking Exams", subtitle: "IBPS, SBI, RBI, Insurance",
    Icon: Building2, iconBg: "bg-amber-50", iconColor: "text-amber-600",
    exams: [
      { name: "IBPS PO/Clerk/SO", photo: { minKb: 20, maxKb: 50, width: 200, height: 230, format: "JPG", ink: "Black" }, signature: { minKb: 10, maxKb: 20, width: 140, height: 60, format: "JPG", ink: "Black" } },
      { name: "SBI PO/Clerk", photo: { minKb: 20, maxKb: 50, width: 200, height: 230, format: "JPG", ink: "Black" }, signature: { minKb: 10, maxKb: 20, width: 140, height: 60, format: "JPG", ink: "Black" } },
      { name: "RBI Grade B/Asst", photo: { minKb: 20, maxKb: 100, width: 200, height: 230, format: "JPG", ink: "Black" }, signature: { minKb: 10, maxKb: 20, width: 140, height: 60, format: "JPG", ink: "Black" } },
      { name: "LIC AAO/ADO", photo: { minKb: 10, maxKb: 50, width: 200, height: 230, format: "JPG", ink: "Black" }, signature: { minKb: 4, maxKb: 30, width: 140, height: 60, format: "JPG", ink: "Black" } },
      { name: "NABARD Grade A", photo: { minKb: 20, maxKb: 100, width: 200, height: 230, format: "JPG", ink: "Black" }, signature: { minKb: 10, maxKb: 20, width: 140, height: 60, format: "JPG", ink: "Black" } },
      { name: "Insurance (NIACL/GIC)", photo: { minKb: 10, maxKb: 50, width: 200, height: 230, format: "JPG", ink: "Black" }, signature: { minKb: 4, maxKb: 20, width: 140, height: 60, format: "JPG", ink: "Black" } },
    ],
  },
  {
    id: "police", label: "Police Exams", subtitle: "Police Constable, SI, ASI",
    Icon: Shield, iconBg: "bg-rose-50", iconColor: "text-rose-600",
    exams: [
      { name: "CRPF/BSF/CISF Constable", photo: { minKb: 20, maxKb: 100, width: 350, height: 450, format: "JPG", ink: "Black" }, signature: { minKb: 10, maxKb: 30, width: 200, height: 80, format: "JPG", ink: "Black" } },
      { name: "Delhi Police SI/Constable", photo: { minKb: 20, maxKb: 50, width: 350, height: 450, format: "JPG", ink: "Black" }, signature: { minKb: 10, maxKb: 20, width: 140, height: 60, format: "JPG", ink: "Black" } },
      { name: "UP Police Constable/SI", photo: { minKb: 20, maxKb: 40, width: 350, height: 450, format: "JPG", ink: "Black" }, signature: { minKb: 10, maxKb: 30, width: 140, height: 60, format: "JPG", ink: "Black" } },
      { name: "MP Police Constable", photo: { minKb: 10, maxKb: 50, width: 200, height: 230, format: "JPG", ink: "Black" }, signature: { minKb: 5, maxKb: 20, width: 140, height: 60, format: "JPG", ink: "Black" } },
      { name: "Rajasthan Police", photo: { minKb: 20, maxKb: 100, width: 350, height: 450, format: "JPG", ink: "Black/Blue" }, signature: { minKb: 4, maxKb: 20, width: 140, height: 60, format: "JPG", ink: "Black/Blue" } },
      { name: "GDS (India Post)", photo: { minKb: 20, maxKb: 100, width: 300, height: 120, format: "JPG", ink: "Black/Blue" }, signature: { minKb: 20, maxKb: 100, width: 300, height: 120, format: "JPG", ink: "Black/Blue" } },
    ],
  },
  {
    id: "judiciary", label: "Judiciary Exams", subtitle: "High Court, District Court",
    Icon: Scale, iconBg: "bg-purple-50", iconColor: "text-purple-600",
    exams: [
      { name: "HC Civil Judge/Munsiff", photo: { minKb: 10, maxKb: 100, width: 200, height: 250, format: "JPG", ink: "Black" }, signature: { minKb: 4, maxKb: 20, width: 140, height: 60, format: "JPG", ink: "Black" } },
      { name: "District Court Clerk", photo: { minKb: 10, maxKb: 50, width: 200, height: 230, format: "JPG", ink: "Black" }, signature: { minKb: 4, maxKb: 20, width: 140, height: 60, format: "JPG", ink: "Black" } },
      { name: "Rajasthan HC Clerk", photo: { minKb: 10, maxKb: 50, width: 200, height: 250, format: "JPG", ink: "Black/Blue" }, signature: { minKb: 4, maxKb: 15, width: 140, height: 60, format: "JPG", ink: "Black/Blue" } },
      { name: "UP Judicial Services", photo: { minKb: 10, maxKb: 100, width: 200, height: 230, format: "JPG", ink: "Black" }, signature: { minKb: 4, maxKb: 20, width: 140, height: 60, format: "JPG", ink: "Black" } },
    ],
  },
  {
    id: "admission", label: "Admission & Others", subtitle: "ITI, Polytechnic, CTET, TET, Agniveer & more",
    Icon: GraduationCap, iconBg: "bg-teal-50", iconColor: "text-teal-600",
    exams: [
      { name: "GATE 2026", photo: { minKb: 4, maxKb: 300, width: 480, height: 640, format: "JPG", ink: "Black" }, signature: { minKb: 4, maxKb: 30, width: 230, height: 60, format: "JPG", ink: "Black" } },
      { name: "JEE Main/Advanced", photo: { minKb: 10, maxKb: 200, width: 350, height: 450, format: "JPG", ink: "Black" }, signature: { minKb: 10, maxKb: 100, width: 230, height: 60, format: "JPG", ink: "Black" } },
      { name: "NEET UG 2026", photo: { minKb: 4, maxKb: 200, width: 350, height: 450, format: "JPG", ink: "Black" }, signature: { minKb: 4, maxKb: 30, width: 140, height: 60, format: "JPG", ink: "Black" } },
      { name: "CTET / TET", photo: { minKb: 10, maxKb: 100, width: 200, height: 230, format: "JPG", ink: "Black" }, signature: { minKb: 4, maxKb: 30, width: 140, height: 60, format: "JPG", ink: "Black" } },
      { name: "Agniveer (Army)", photo: { minKb: 20, maxKb: 80, width: 350, height: 450, format: "JPG", ink: "Black" }, signature: { minKb: 10, maxKb: 30, width: 140, height: 60, format: "JPG", ink: "Black" } },
      { name: "UTI PAN Card", photo: { minKb: 2, maxKb: 30, width: 200, height: 230, format: "JPG", ink: "Black" }, signature: { minKb: 2, maxKb: 30, width: 140, height: 60, format: "JPG", ink: "Black" } },
      { name: "Passport (India)", photo: { minKb: 10, maxKb: 240, width: 354, height: 472, format: "JPG", ink: "Black" }, signature: { minKb: 10, maxKb: 50, width: 350, height: 150, format: "JPG", ink: "Black" } },
      { name: "ITI / Polytechnic", photo: { minKb: 10, maxKb: 100, width: 200, height: 230, format: "JPG", ink: "Black/Blue" }, signature: { minKb: 4, maxKb: 20, width: 140, height: 60, format: "JPG", ink: "Black/Blue" } },
    ],
  },
  {
    id: "custom", label: "Custom Resizer", subtitle: "Resize to any custom dimensions",
    Icon: Settings2, iconBg: "bg-slate-100", iconColor: "text-slate-600",
    exams: [],
  },
];

// ─── Main Component ───────────────────────────────────────────────────────────
const ExamPhotoSignatureTool: React.FC = () => {
  const gate = useToolSubscriptionGate('exam-photo-signature', 'Exam Photo & Signature');
  const [screen, setScreen] = useState<Screen>("categories");
  const [selectedCategory, setSelectedCategory] = useState<ExamCategory | null>(null);
  const [selectedExam, setSelectedExam] = useState<ExamSpec | null>(null);
  const [docType, setDocType] = useState<"photo" | "signature">("photo");
  const [activeTab, setActiveTab] = useState<"resizer" | "namedate">("resizer");
  const [customWidth, setCustomWidth] = useState(350);
  const [customHeight, setCustomHeight] = useState(450);
  const [customMinKb, setCustomMinKb] = useState(20);
  const [customMaxKb, setCustomMaxKb] = useState(50);
  const [candidateName, setCandidateName] = useState("");
  const [photoDate, setPhotoDate] = useState(() => new Date().toLocaleDateString("en-GB"));
  const [enhanceSignature, setEnhanceSignature] = useState(true);
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [processError, setProcessError] = useState<string | null>(null);
  const [result, setResult] = useState<ProcessResult | null>(null);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const activeSpec = selectedExam ? (docType === "photo" ? selectedExam.photo : selectedExam.signature) : null;
  const targetWidth = selectedCategory?.id === "custom" ? Math.max(20, Math.min(4000, customWidth || 350)) : (activeSpec?.width ?? 350);
  const targetHeight = selectedCategory?.id === "custom" ? Math.max(20, Math.min(4000, customHeight || 450)) : (activeSpec?.height ?? 450);
  const minKb = selectedCategory?.id === "custom" ? Math.max(1, customMinKb || 1) : (activeSpec?.minKb ?? 20);
  const maxKb = selectedCategory?.id === "custom" ? Math.max(1, customMaxKb || 50) : (activeSpec?.maxKb ?? 50);

  const onDrop = useCallback((acceptedFiles: File[]) => {
    if (acceptedFiles.length > 0) {
      const f = acceptedFiles[0];
      setFile(f);
      setResult(null);
      setProcessError(null);
      setPreviewUrl(URL.createObjectURL(f));
    }
  }, []);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: { "image/jpeg": [".jpg", ".jpeg"], "image/png": [".png"], "image/webp": [".webp"], "image/bmp": [".bmp"] },
    maxFiles: 1, multiple: false, maxSize: 15 * 1024 * 1024,
  });

  const resetFile = () => { setFile(null); setPreviewUrl(null); setResult(null); setProcessError(null); setProgress(0); };

  // Global Ctrl+V image paste, Enter to generate compliant photo/signature & Esc to clear
  useToolKeyboardAndPaste({
    acceptExtensions: ['image/*', 'jpg', 'jpeg', 'png', 'webp', 'bmp'],
    multiple: false,
    onPasteFiles: (pasted) => {
      if (screen !== 'resizer') {
        const customCat = CATEGORIES.find((c) => c.id === 'custom') || null;
        if (customCat) {
          setSelectedCategory(customCat);
          setSelectedExam(null);
          setScreen('resizer');
        }
      }
      onDrop(pasted);
    },
    pasteToastLabel: docType === 'photo' ? 'Exam Photo' : 'Exam Signature',
    unsupportedPasteMessage: 'Please paste an image file (JPG, PNG, WebP, BMP).',
    onSubmit: () => handleProcess(),
    canSubmit: Boolean(file && !isProcessing && !result && screen === 'resizer'),
    onEscape: () => resetFile(),
    canEscape: Boolean(file && !isProcessing),
  });

  const openCategory = (cat: ExamCategory) => {
    setSelectedCategory(cat);
    if (cat.id === "custom") {
      setDocType("photo");
      setSelectedExam(null);
      setScreen("resizer");
    } else {
      setScreen("exams");
    }
    resetFile();
  };

  const openExam = (exam: ExamSpec) => { setSelectedExam(exam); setScreen("resizer"); resetFile(); };

  const goBack = () => {
    if (screen === "resizer" && selectedCategory?.id !== "custom") { setScreen("exams"); resetFile(); }
    else { setScreen("categories"); setSelectedCategory(null); setSelectedExam(null); resetFile(); }
  };

  const handleProcess = async () => {
    if (!file) { toast.error("Please upload an image first"); return; }
    if (minKb > maxKb) {
      const errMsg = "Minimum file size (KB) cannot exceed Maximum file size (KB).";
      setProcessError(errMsg);
      toast.error(errMsg);
      return;
    }
    if (docType === "photo" && activeTab === "namedate" && !candidateName.trim() && !photoDate.trim()) {
      const errMsg = "Please enter Candidate Full Name or Photo Date for the Name & Date Stamp.";
      setProcessError(errMsg);
      toast.error(errMsg);
      return;
    }

    setProcessError(null);
    setIsProcessing(true);
    setProgress(15);

    const resolvedFormat = (activeSpec?.format || "JPG").toUpperCase() === "PNG" ? "png" : "jpeg";
    const fd = new FormData();
    fd.append("file", file);
    fd.append("mode", docType);
    fd.append("width", String(targetWidth));
    fd.append("height", String(targetHeight));
    fd.append("target_min_kb", String(minKb));
    fd.append("target_max_kb", String(maxKb));
    fd.append("dpi", "300");
    fd.append("output_format", resolvedFormat);
    if (docType === "signature") fd.append("enhance_signature", String(enhanceSignature));
    if (docType === "photo" && activeTab === "namedate") {
      fd.append("add_name_date", "true");
      if (candidateName.trim()) fd.append("candidate_name", candidateName.trim());
      if (photoDate.trim()) fd.append("photo_date", photoDate.trim());
    }

    const progressTimer = window.setInterval(() => {
      setProgress((prev) => (prev < 90 ? Math.min(90, prev + 8) : prev));
    }, 250);

    try {
      setProgress(35);
      const res = await apiClient.post("/image/exam-resize", fd, {
        headers: { "Content-Type": "multipart/form-data" },
        onUploadProgress: (evt) => {
          if (evt.total && evt.total > 0) {
            const pct = Math.round((evt.loaded / evt.total) * 45) + 20;
            setProgress((prev) => Math.max(prev, Math.min(82, pct)));
          }
        },
      });
      setProgress(100);
      const d = res.data;
      const sizeKb = d.size_kb ?? d.file_size_kb ?? 0;
      setResult({
        downloadUrl: d.download_url,
        filename: d.filename,
        width: d.width ?? targetWidth,
        height: d.height ?? targetHeight,
        sizeKb,
        dpi: d.dpi ?? 300,
        format: d.format ?? resolvedFormat.toUpperCase(),
      });
      toast.success(`Processed: ${d.width ?? targetWidth}x${d.height ?? targetHeight}px — ${sizeKb} KB`);
    } catch (err: unknown) {
      const msg = getUserFriendlyErrorMessage(err);
      setProcessError(msg);
      toast.error(msg);
    } finally {
      window.clearInterval(progressTimer);
      setIsProcessing(false);
    }
  };
  // ── Shared Helpers ──────────────────────────────────────────────────────────
  const RequirementsCard = () => (
    <div className="bg-white border border-slate-200/90 rounded-2xl p-3 sm:p-4 shadow-xs">
      <div className="flex items-center gap-2 mb-2.5">
        <Info className="w-4 h-4 text-indigo-600 shrink-0" />
        <span className="text-sm font-bold text-slate-800">Required Portal Specifications</span>
      </div>
      {selectedCategory?.id === "custom" ? (
        <div className="space-y-2.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="text-xs font-semibold text-slate-600 mb-1.5 block">Target Width (px)</label>
              <input
                type="number"
                min={20}
                max={4000}
                value={customWidth}
                onChange={e => setCustomWidth(Math.min(4000, Number(e.target.value) || 0))}
                onBlur={() => setCustomWidth(w => Math.max(20, Math.min(4000, w || 350)))}
                className="w-full bg-slate-50 border border-slate-300 rounded-xl py-2 px-3 text-sm text-slate-900 font-mono font-medium focus:border-indigo-600 focus:bg-white focus:outline-none"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-600 mb-1.5 block">Target Height (px)</label>
              <input
                type="number"
                min={20}
                max={4000}
                value={customHeight}
                onChange={e => setCustomHeight(Math.min(4000, Number(e.target.value) || 0))}
                onBlur={() => setCustomHeight(h => Math.max(20, Math.min(4000, h || 450)))}
                className="w-full bg-slate-50 border border-slate-300 rounded-xl py-2 px-3 text-sm text-slate-900 font-mono font-medium focus:border-indigo-600 focus:bg-white focus:outline-none"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="text-xs font-semibold text-slate-600 mb-1.5 block">Min File Size (KB)</label>
              <input
                type="number"
                min={1}
                value={customMinKb}
                onChange={e => setCustomMinKb(Math.max(0, Number(e.target.value) || 0))}
                onBlur={() => setCustomMinKb(k => Math.max(1, k || 1))}
                className="w-full bg-slate-50 border border-slate-300 rounded-xl py-2 px-3 text-sm text-slate-900 font-mono font-medium focus:border-indigo-600 focus:bg-white focus:outline-none"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-600 mb-1.5 block">Max File Size (KB)</label>
              <input
                type="number"
                min={1}
                value={customMaxKb}
                onChange={e => setCustomMaxKb(Math.max(0, Number(e.target.value) || 0))}
                onBlur={() => setCustomMaxKb(k => Math.max(Math.max(1, customMinKb), k || 50))}
                className="w-full bg-slate-50 border border-slate-300 rounded-xl py-2 px-3 text-sm text-slate-900 font-mono font-medium focus:border-indigo-600 focus:bg-white focus:outline-none"
              />
            </div>
          </div>
        </div>
      ) : (
        <div
          data-testid="exam-specs-grid"
          className="grid grid-cols-3 gap-1.5 sm:gap-3"
        >
          {[
            { label: "Dimensions", value: `${targetWidth} × ${targetHeight} px` },
            { label: "Allowed Size", value: `${minKb} - ${maxKb} KB` },
            { label: "Format", value: activeSpec?.format || "JPG" },
          ].map(({ label, value }) => (
            <div
              key={label}
              className="bg-slate-50 border border-slate-200/80 rounded-xl px-1.5 py-2.5 sm:p-3 flex flex-col items-center justify-center text-center min-w-0"
            >
              <p className="text-[9px] min-[375px]:text-[10px] sm:text-[11px] font-bold uppercase tracking-tight sm:tracking-wide text-slate-500 mb-0.5 whitespace-nowrap">
                {label}
              </p>
              <p className="text-[10.5px] min-[375px]:text-[11px] sm:text-sm font-black text-slate-900 font-mono whitespace-nowrap">
                {value}
              </p>
            </div>
          ))}
        </div>
      )}
    </div>
  );

  // UploadAndProcess is rendered inline (not as a sub-component) to keep
  // the dropzone <input> stable across re-renders and avoid unmount bugs.

  return (
    <div className="pt-[64px] sm:pt-[70px] pb-5 md:pb-8 px-3 sm:px-6 relative z-10">
      <div className="max-w-5xl mx-auto space-y-2.5 sm:space-y-3">

        {/* Top Navigation — shown on the main categories view only */}
        {screen === "categories" && (
          <div className="flex items-center justify-between gap-2.5 sm:gap-3">
            <BackToToolsButton defaultCategory="image" label="Back to Image Tools" />
          </div>
        )}

        <GuestModeBanner />

        {/* Hero Header — shown on the main categories view only */}
        {screen === "categories" && (
          <div className="text-center space-y-1 sm:space-y-2">
            <div
              data-testid="exam-boards-pill"
              className="inline-flex items-center justify-center gap-1.5 sm:gap-2 px-2.5 sm:px-3.5 py-0.5 sm:py-1.5 rounded-full bg-brand-50 dark:bg-brand-950/60 border border-brand-200/80 dark:border-brand-800/70 text-brand-700 dark:text-brand-300 text-[10px] min-[375px]:text-[11px] sm:text-xs font-bold tracking-wide shadow-2xs max-w-full whitespace-nowrap"
            >
              <GraduationCap className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-brand-600 dark:text-brand-400 shrink-0" />
              <span>UPSC • SSC • IBPS • GATE • Passport</span>
            </div>
            <h1 className="-mx-1 sm:mx-0 text-[clamp(1.1875rem,5.75vw,3rem)] font-black text-slate-900 dark:text-white tracking-tight leading-tight whitespace-nowrap">
              <span>Exam Photo &amp; </span>
              <span className="text-brand-600">
                Signature Studio
              </span>
            </h1>
            <p
              data-testid="exam-hero-subtitle"
              className="-mx-1 sm:mx-0 text-slate-600 dark:text-slate-300 text-[clamp(0.6125rem,2.75vw,1rem)] font-normal leading-relaxed whitespace-nowrap"
            >
              Resize photos and signatures to exact pixel, DPI, and KB limits.
            </p>
          </div>
        )}

        {/* Screens */}
        <AnimatePresence mode="wait">

          {/* ── SCREEN 1: CATEGORIES ────────────────────────────────────────── */}
          {screen === "categories" && (
            <motion.div
              key="cats"
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -15 }}
              className="space-y-2.5 sm:space-y-3.5"
            >
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                    Exam Boards &amp; Portals
                  </h2>
                  <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 font-medium mt-0.5">
                    Select a category to view exact size rules.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-3">
                {CATEGORIES.map(cat => (
                  <motion.button
                    key={cat.id}
                    whileHover={{ y: -3 }}
                    whileTap={{ scale: 0.98 }}
                    onClick={() => openCategory(cat)}
                    className="group flex items-center gap-3 p-3.5 sm:p-4 bg-white border border-slate-200/80 rounded-2xl text-left hover:border-indigo-300 hover:shadow-md transition-all shadow-xs"
                  >
                    <div className={`w-12 h-12 flex-shrink-0 flex items-center justify-center rounded-xl border border-slate-100 ${cat.iconBg}`}>
                      <cat.Icon className={`w-6 h-6 ${cat.iconColor}`} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-bold text-slate-900 text-sm sm:text-base group-hover:text-indigo-600 transition-colors">
                        {cat.label}
                      </p>
                      <p className="text-xs text-slate-500 truncate mt-1 font-medium">{cat.subtitle}</p>
                    </div>
                    <ChevronRight className="w-5 h-5 text-slate-400 group-hover:text-indigo-600 group-hover:translate-x-0.5 transition-all flex-shrink-0" />
                  </motion.button>
                ))}
              </div>
            </motion.div>
          )}

          {/* ── SCREEN 2: EXAM SPEC TABLE ───────────────────────────────────── */}
          {screen === "exams" && (
            <motion.div
              key="exams"
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -15 }}
              className="space-y-2.5 sm:space-y-3.5"
            >
              {/* Header & Back */}
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 sm:gap-3 bg-white border border-slate-200 p-3 sm:p-4 rounded-2xl shadow-xs">
                <div className="flex items-center gap-3 min-w-0">
                  <button
                    onClick={goBack}
                    className="p-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors border border-slate-200/80 shrink-0"
                    title="Back to categories"
                  >
                    <ArrowLeft className="w-4 h-4" />
                  </button>
                  <div className="min-w-0">
                    <h2 className="text-lg sm:text-xl font-black text-slate-900 truncate">{selectedCategory?.label}</h2>
                    <p className="text-xs text-slate-500 font-medium truncate">{selectedCategory?.subtitle}</p>
                  </div>
                </div>

                {/* Doc type quick toggle — side-by-side 2-column tabs on mobile/tablet, inline row on desktop (>= lg) */}
                <div
                  data-testid="exam-list-doctype-toggle"
                  className="grid grid-cols-2 lg:flex lg:flex-row items-center gap-1 bg-slate-100 p-1 rounded-xl border border-slate-200 w-full lg:w-auto shrink-0"
                >
                  {(["photo", "signature"] as const).map(dt => {
                    const isSel = docType === dt;
                    return (
                      <button
                        key={dt}
                        onClick={() => {
                          setDocType(dt);
                          if (dt === "signature") setActiveTab("resizer");
                        }}
                        className={`flex items-center justify-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2 rounded-lg text-xs font-bold transition-all capitalize cursor-pointer whitespace-nowrap ${isSel
                          ? "bg-white text-violet-700 shadow-xs border border-slate-200/80"
                          : "text-slate-600 hover:text-slate-900"
                          }`}
                      >
                        {dt === "photo" ? <Camera className="w-3.5 h-3.5 shrink-0" /> : <PenTool className="w-3.5 h-3.5 shrink-0" />}
                        <span>{dt === "photo" ? "Passport Photo" : "Signature"}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Mobile & Tablet Exam Cards (< lg) — always stacked vertically in 1 column */}
              <div className="grid grid-cols-1 gap-2.5 lg:hidden">
                {selectedCategory?.exams.map(exam => {
                  const spec = docType === "photo" ? exam.photo : exam.signature;
                  return (
                    <div
                      key={exam.name}
                      className="bg-white border border-slate-200/90 rounded-2xl p-3.5 shadow-xs space-y-2.5"
                    >
                      {/* Top Row: Exam Title & Action Button */}
                      <div className="flex items-center justify-between gap-2.5">
                        <div className="min-w-0 flex-1">
                          <h3 className="text-sm sm:text-base font-bold text-slate-900 leading-snug break-words">{exam.name}</h3>
                          <p className="text-xs text-slate-500 font-medium truncate">{selectedCategory?.label}</p>
                        </div>
                        <button
                          onClick={() => openExam(exam)}
                          className="inline-flex items-center gap-1.5 text-xs font-bold text-white bg-violet-600 hover:bg-violet-700 active:scale-95 px-3 sm:px-3.5 py-2 rounded-xl shadow-xs transition-all whitespace-nowrap cursor-pointer flex-shrink-0"
                        >
                          <span>Use This</span>
                          <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      {/* Specs Pill Grid */}
                      <div className="grid grid-cols-2 gap-2 text-xs pt-2 border-t border-slate-100">
                        <div className="p-2.5 rounded-xl bg-violet-50/70 border border-violet-100 min-w-0">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-violet-600 block mb-0.5 whitespace-nowrap">
                            File Size
                          </span>
                          <span className="font-bold text-violet-900 whitespace-nowrap">
                            {spec.minKb} – {spec.maxKb} KB
                          </span>
                        </div>

                        <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/70 min-w-0">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-0.5 whitespace-nowrap">
                            Dimensions
                          </span>
                          <span className="font-bold text-slate-800 font-mono whitespace-nowrap">
                            {spec.width} × {spec.height} px
                          </span>
                        </div>

                        <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/70 min-w-0">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-0.5 whitespace-nowrap">
                            Format
                          </span>
                          <span className="font-bold text-slate-800 uppercase whitespace-nowrap">
                            {spec.format} Image
                          </span>
                        </div>

                        <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/70 min-w-0">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-0.5 whitespace-nowrap">
                            Pen Ink
                          </span>
                          <span className="font-bold text-slate-800 truncate block">
                            {spec.ink ? spec.ink + " ink" : "Black ink"}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Desktop Specs Table (>= lg) */}
              <div className="hidden lg:block bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
                <div className="overflow-x-auto">
                  <table className="w-full min-w-full">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50/80">
                        {[
                          "Exam / Board",
                          "File Size Allowed",
                          "Photo Size (Width × Height)",
                          "File Format",
                          "Pen Ink Color",
                          "Action",
                        ].map(h => (
                          <th key={h} className="py-3.5 px-3 text-left text-xs font-bold text-slate-600 uppercase tracking-wider whitespace-nowrap">
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {selectedCategory?.exams.map(exam => {
                        const spec = docType === "photo" ? exam.photo : exam.signature;
                        return (
                          <tr key={exam.name} className="hover:bg-slate-50/80 transition-colors">
                            {/* Exam Name */}
                            <td className="py-3.5 px-3 text-sm font-bold text-slate-900 whitespace-nowrap">{exam.name}</td>

                            {/* File Size */}
                            <td className="py-3.5 px-3 whitespace-nowrap">
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-violet-50 text-violet-700 border border-violet-200 font-bold text-xs">
                                Min {spec.minKb} KB &mdash; Max {spec.maxKb} KB
                              </span>
                            </td>

                            {/* Dimensions */}
                            <td className="py-3.5 px-3 text-sm font-medium text-slate-700 whitespace-nowrap">
                              <span className="font-mono font-semibold">{spec.width}</span>
                              <span className="text-slate-400 mx-1">×</span>
                              <span className="font-mono font-semibold">{spec.height}</span>
                              <span className="text-slate-500 ml-1 text-xs">pixels</span>
                            </td>

                            {/* Format */}
                            <td className="py-3.5 px-3 whitespace-nowrap">
                              <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 border border-slate-200 text-xs font-bold uppercase tracking-wide">
                                {spec.format} Image
                              </span>
                            </td>

                            {/* Ink Color */}
                            <td className="py-3.5 px-3 text-sm text-slate-700 font-medium whitespace-nowrap">
                              {spec.ink ? spec.ink + " ink" : "Black ink"}
                            </td>

                            {/* Action */}
                            <td className="py-3.5 px-3 whitespace-nowrap">
                              <button
                                onClick={() => openExam(exam)}
                                className="inline-flex items-center gap-1.5 text-xs font-bold text-white bg-violet-600 hover:bg-violet-700 px-3.5 py-2 rounded-xl shadow-xs transition-all whitespace-nowrap cursor-pointer"
                              >
                                <span>Use This</span>
                                <ChevronRight className="w-3.5 h-3.5" />
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </motion.div>
          )}

          {/* ── SCREEN 3: RESIZER STUDIO ─────────────────────────────────────── */}
          {screen === "resizer" && (
            <motion.div
              key="resizer"
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -15 }}
              className="space-y-2.5 sm:space-y-3.5"
            >
              {/* Back Bar */}
              <div
                data-testid="exam-resizer-header"
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 bg-white border border-slate-200 p-3 sm:p-3.5 rounded-2xl shadow-xs"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <button
                    onClick={goBack}
                    className="p-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors border border-slate-200/80 shrink-0 cursor-pointer"
                    aria-label="Go back"
                  >
                    <ArrowLeft className="w-4 h-4" />
                  </button>
                  <div className="min-w-0">
                    <h2 className="text-base sm:text-xl font-black text-slate-900 leading-snug break-words">
                      {selectedCategory?.id === "custom" ? "Custom Image Resizer" : selectedExam?.name}
                    </h2>
                    <p className="text-xs text-slate-500 font-medium truncate">
                      {selectedCategory?.id === "custom" ? "Set custom pixels & KB" : selectedCategory?.label}
                    </p>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5 sm:gap-3.5 lg:gap-4">
                {/* Left Column: Spec Controls */}
                <div className="space-y-2.5 sm:space-y-3 min-w-0">
                  <RequirementsCard />

                  {/* Mode Tabs */}
                  <div className="bg-white border border-slate-200 rounded-2xl p-2.5 sm:p-3.5 shadow-xs">
                    <div className="flex bg-slate-100 border border-slate-200 rounded-xl p-1 gap-1">
                      <button
                        onClick={() => setActiveTab("resizer")}
                        className={`flex-1 py-2 sm:py-2.5 px-2.5 sm:px-3 rounded-lg text-[11px] sm:text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${activeTab === "resizer"
                          ? "bg-white text-slate-900 shadow-xs border border-slate-200/70"
                          : "text-slate-600 hover:text-slate-900"
                          }`}
                      >
                        Strict Resizer
                      </button>
                      {docType === "photo" && (
                        <button
                          onClick={() => setActiveTab("namedate")}
                          className={`flex-1 py-2 sm:py-2.5 px-2.5 sm:px-3 rounded-lg text-[11px] sm:text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${activeTab === "namedate"
                            ? "bg-white text-slate-900 shadow-xs border border-slate-200/70"
                            : "text-slate-600 hover:text-slate-900"
                            }`}
                        >
                          Name &amp; Date Stamp
                        </button>
                      )}
                    </div>

                    <AnimatePresence mode="wait">
                      {activeTab === "namedate" && docType === "photo" && (
                        <motion.div
                          key="nd"
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: "auto" }}
                          exit={{ opacity: 0, height: 0 }}
                          className="mt-2.5 space-y-2.5 pt-1"
                        >
                          <div>
                            <label className="text-xs font-semibold text-slate-700 mb-1.5 block">Candidate Full Name</label>
                            <input
                              type="text"
                              placeholder="e.g. Candidate full name"
                              value={candidateName}
                              onChange={e => setCandidateName(e.target.value)}
                              className="w-full bg-slate-50 border border-slate-300 rounded-xl py-2.5 px-3 text-sm text-slate-900 font-semibold focus:border-indigo-600 focus:bg-white focus:outline-none"
                            />
                          </div>
                          <div>
                            <label className="text-xs font-semibold text-slate-700 mb-1.5 block">Date of Photo (DOPO)</label>
                            <div className="relative">
                              <input
                                type="text"
                                placeholder="DD/MM/YYYY"
                                value={photoDate}
                                onChange={e => setPhotoDate(e.target.value)}
                                className="w-full bg-slate-50 border border-slate-300 rounded-xl py-2.5 px-3 text-sm text-slate-900 font-mono font-semibold focus:border-indigo-600 focus:bg-white focus:outline-none"
                              />
                              <Calendar className="w-4 h-4 text-slate-400 absolute right-3 top-3.5 pointer-events-none" />
                            </div>
                          </div>
                          <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-xl p-3 font-medium">
                            Required by boards like SSC, RRB &amp; certain State PSCs to prevent rejection.
                          </p>
                        </motion.div>
                      )}

                      {activeTab === "resizer" && docType === "signature" && (
                        <motion.div
                          key="sig"
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: "auto" }}
                          exit={{ opacity: 0, height: 0 }}
                          className="mt-2.5 pt-1"
                        >
                          <label className="flex items-start gap-3 p-3 bg-slate-50 rounded-xl border border-slate-200 cursor-pointer select-none">
                            <input
                              type="checkbox"
                              checked={enhanceSignature}
                              onChange={e => setEnhanceSignature(e.target.checked)}
                              className="mt-0.5 w-4 h-4 accent-indigo-600 rounded cursor-pointer"
                            />
                            <div>
                              <p className="text-sm font-bold text-slate-900">Whiten Paper &amp; Enhance Pen Contrast</p>
                              <p className="text-xs text-slate-500 mt-0.5 font-medium">
                                Cleans background shadows and sharpens ink for instant portal verification
                              </p>
                            </div>
                          </label>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                </div>

                {/* Right Column: Upload & Live Processing */}
                <div className="bg-white border border-slate-200 rounded-2xl p-3.5 sm:p-4 shadow-xs min-w-0">
                  <div className="flex items-center justify-between gap-2 mb-2.5 sm:mb-3">
                    <p className="text-sm font-bold text-slate-900">Upload &amp; Generate</p>
                    <span className="text-xs font-semibold text-slate-500 font-mono whitespace-nowrap">DPI: 300</span>
                  </div>

                  {/* ── Inline Upload & Process (not a sub-component — keeps dropzone input stable) ── */}
                  <div className="space-y-3">
                    {!result ? (
                      <>
                        <div
                          {...getRootProps()}
                          className={`border-2 border-dashed rounded-2xl flex flex-col items-center justify-center gap-2.5 cursor-pointer transition-all min-h-[210px] sm:min-h-[260px] shadow-xs ${isDragActive
                            ? "border-indigo-500 bg-indigo-50/50"
                            : file
                              ? "border-indigo-300 bg-white p-3.5 sm:p-4"
                              : "border-slate-300 bg-slate-50/60 hover:border-indigo-500 hover:bg-indigo-50/20 p-5 sm:p-8 text-center"
                            }`}
                        >
                          <input {...getInputProps()} />
                          {file && previewUrl ? (
                            <div className="w-full h-full flex flex-col items-center gap-3">
                              <div
                                className="relative overflow-hidden rounded-xl border border-slate-200 bg-white shadow-md"
                                style={{ aspectRatio: `${targetWidth}/${targetHeight}`, maxHeight: "250px", maxWidth: "100%" }}
                              >
                                <img
                                  src={previewUrl}
                                  alt="Preview"
                                  className={`w-full h-full ${docType === "signature"
                                    ? `object-contain p-2 ${enhanceSignature ? "contrast-125 brightness-105" : ""}`
                                    : "object-cover object-top"
                                    }`}
                                />
                                {activeTab === "namedate" && docType === "photo" && (
                                  <div className="absolute bottom-0 inset-x-0 bg-white/95 border-t border-slate-200 py-1 px-2 text-center">
                                    <p className="text-[10px] font-bold uppercase tracking-wide text-slate-900 truncate">
                                      {candidateName || "CANDIDATE NAME"}
                                    </p>
                                    <p className="text-[9px] font-medium text-slate-700">DOPO: {photoDate || "DD/MM/YYYY"}</p>
                                  </div>
                                )}
                                {["top-1 left-1 border-t-2 border-l-2", "top-1 right-1 border-t-2 border-r-2", "bottom-1 left-1 border-b-2 border-l-2", "bottom-1 right-1 border-b-2 border-r-2"].map((cls, i) => (
                                  <div key={i} className={`absolute w-3 h-3 border-indigo-600 pointer-events-none ${cls}`} />
                                ))}
                              </div>
                              <div className="flex items-center justify-between gap-2 w-full min-w-0 text-xs text-slate-600 font-mono px-1 sm:px-2">
                                <span className="truncate min-w-0 flex-1 font-semibold">{file.name}</span>
                                <button
                                  onClick={e => { e.stopPropagation(); resetFile(); }}
                                  className="text-rose-600 hover:text-rose-700 font-bold flex items-center gap-1 bg-rose-50 px-2.5 py-1 rounded-lg border border-rose-200 whitespace-nowrap shrink-0 cursor-pointer"
                                >
                                  <RotateCcw className="w-3.5 h-3.5" /> Replace
                                </button>
                              </div>
                            </div>
                          ) : (
                            <>
                              <div className="w-14 h-14 rounded-2xl bg-indigo-50 border border-indigo-100 flex items-center justify-center shadow-xs">
                                <UploadCloud className="w-7 h-7 text-indigo-600" />
                              </div>
                              <div>
                                <p className="text-base font-bold text-slate-900">Click or drag image here</p>
                                <p className="text-xs text-slate-500 mt-1 font-medium">
                                  Supports <span className="font-semibold text-slate-700">JPG, PNG, WEBP, BMP</span> up to 15MB
                                </p>
                              </div>
                              <span className="text-xs font-semibold px-3 py-1 rounded-full bg-white text-indigo-600 border border-indigo-200 shadow-2xs">
                                Browse Files
                              </span>
                            </>
                          )}
                        </div>

                        {processError && (
                          <div
                            role="alert"
                            data-testid="exam-process-error"
                            className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-start gap-2"
                          >
                            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                            <span>{processError}</span>
                          </div>
                        )}

                        <button
                          type="button"
                          disabled={!file || isProcessing}
                          onClick={handleProcess}
                          className={`w-full py-4 rounded-2xl font-black text-sm transition-all flex items-center justify-center gap-2 shadow-sm ${!file
                            ? "bg-slate-200 text-slate-400 cursor-not-allowed border border-slate-200"
                            : isProcessing
                              ? "bg-brand-600 text-white cursor-wait"
                              : "bg-brand-600 hover:bg-brand-700 text-white shadow-brand-500/20 hover:shadow-md cursor-pointer"
                            }`}
                        >
                          {isProcessing ? (
                            <>
                              <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                              Processing Compliant Image ({progress}%)
                            </>
                          ) : (
                            <>
                              <Zap className="w-4 h-4" />
                              {docType === "photo" ? "Generate Compliant Exam Photo" : "Generate Compliant Signature"}
                            </>
                          )}
                        </button>

                        {isProcessing && (
                          <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-brand-600 transition-all duration-200"
                              style={{ width: `${progress}%` }}
                            />
                          </div>
                        )}
                      </>
                    ) : (
                      <motion.div
                        initial={{ opacity: 0, scale: 0.98 }}
                        animate={{ opacity: 1, scale: 1 }}
                        className="bg-white border border-emerald-300 rounded-2xl p-3.5 sm:p-4 shadow-md space-y-3 sm:space-y-4"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3">
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center shrink-0">
                              <CheckCircle2 className="w-5 h-5 sm:w-6 sm:h-6 text-emerald-600" />
                            </div>
                            <div className="min-w-0">
                              <p className="font-black text-slate-900 text-sm sm:text-base leading-snug">
                                {docType === "photo" ? "Exam Photo Generated!" : "Signature Generated!"}
                              </p>
                              <p className="text-xs text-slate-500 font-medium">100% compliant with portal rules</p>
                            </div>
                          </div>
                          <span className="self-start sm:self-auto px-3 py-1 rounded-full text-[11px] sm:text-xs font-mono font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 whitespace-nowrap shrink-0">
                            {result.sizeKb} KB (VERIFIED)
                          </span>
                        </div>

                        <div className="bg-slate-50 rounded-xl p-3.5 sm:p-4 flex flex-col items-center justify-center border border-slate-200">
                          <img
                            src={getOpenUrlWithToken(result.downloadUrl, result.filename)}
                            alt="Output"
                            className="max-h-[220px] object-contain rounded-lg bg-white shadow-sm border border-slate-200"
                          />
                          <div className="flex flex-wrap items-center justify-center gap-2 mt-4 text-xs font-mono font-semibold">
                            <span className="px-2.5 py-1 bg-white border border-slate-200 rounded text-slate-700">
                              {result.width} × {result.height} px
                            </span>
                            <span className="px-2.5 py-1 bg-white border border-slate-200 rounded text-slate-700">
                              {result.dpi} DPI
                            </span>
                            <span className="px-2.5 py-1 bg-emerald-50 border border-emerald-200 rounded text-emerald-700 font-bold">
                              {result.sizeKb} KB
                            </span>
                            <span className="px-2.5 py-1 bg-white border border-slate-200 rounded text-slate-700">
                              {result.format.toUpperCase()}
                            </span>
                          </div>
                        </div>

                        <div className={`flex flex-col ${gate.isSubscriptionLocked ? "" : "sm:flex-row"} gap-2.5 sm:gap-3`}>
                          <div className="flex-1 min-w-0">
                            <SubscriptionDownloadGate gate={gate} actionLabel="downloading the exam-compliant file">
                              <a
                                href={getDownloadUrlWithToken(result.downloadUrl, result.filename)}
                                download={result.filename}
                                className="w-full py-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm transition-all flex items-center justify-center gap-2 shadow-sm"
                              >
                                <Download className="w-4 h-4" /> Download Compliant File
                              </a>
                            </SubscriptionDownloadGate>
                          </div>
                          <button
                            onClick={resetFile}
                            className={`w-full ${gate.isSubscriptionLocked ? "" : "sm:w-auto"} py-3 px-4 sm:px-5 rounded-xl bg-red-600 hover:bg-red-700 active:bg-red-800 text-white font-bold text-sm transition-colors flex items-center justify-center gap-1.5 border border-red-600 shadow-sm shrink-0 cursor-pointer`}
                          >
                            <RotateCcw className="w-4 h-4" /> Reset
                          </button>
                        </div>
                      </motion.div>
                    )}
                  </div>
                  {/* ── End inline upload section ── */}

                </div>
              </div>
            </motion.div>
          )}

        </AnimatePresence>
      </div>
    </div>
  );
};

export default ExamPhotoSignatureTool;
