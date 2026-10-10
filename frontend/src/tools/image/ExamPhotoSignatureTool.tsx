import React, { useState, useCallback } from "react";
import { useDropzone } from "react-dropzone";
import { motion, AnimatePresence } from "framer-motion";
import {
  ArrowLeft, Camera, PenTool, UploadCloud, CheckCircle2,
  Download, RotateCcw, Zap, ChevronRight, Info, User,
  Building2, Landmark, Shield, Scale, Settings2, GraduationCap,
  Calendar
} from "lucide-react";
import BackToToolsButton from "@/components/BackToToolsButton";
import apiClient from "@/api/client";
import toast from "react-hot-toast";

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
      { name:"UPSC CSE/NDA/CDS", photo:{minKb:20,maxKb:300,width:350,height:450,format:"JPG",ink:"Black/Blue"}, signature:{minKb:4,maxKb:20,width:140,height:60,format:"JPG",ink:"Black/Blue"} },
      { name:"SSC CGL/MTS/CHSL", photo:{minKb:20,maxKb:50,width:350,height:450,format:"JPG",ink:"Black"}, signature:{minKb:10,maxKb:20,width:140,height:60,format:"JPG",ink:"Black"} },
      { name:"SSC GD Constable", photo:{minKb:20,maxKb:50,width:350,height:450,format:"JPG",ink:"Black"}, signature:{minKb:10,maxKb:20,width:280,height:90,format:"JPG",ink:"Black"} },
      { name:"NDA / NA Exam", photo:{minKb:20,maxKb:300,width:350,height:350,format:"JPG",ink:"Black"}, signature:{minKb:20,maxKb:300,width:350,height:350,format:"JPG",ink:"Black"} },
      { name:"UGC NET", photo:{minKb:10,maxKb:200,width:200,height:230,format:"JPG",ink:"Black"}, signature:{minKb:4,maxKb:30,width:140,height:60,format:"JPG",ink:"Black"} },
      { name:"Railways RRB NTPC", photo:{minKb:20,maxKb:50,width:350,height:450,format:"JPG",ink:"Black/Blue"}, signature:{minKb:10,maxKb:40,width:500,height:200,format:"JPG",ink:"Black/Blue"} },
      { name:"RRB Group D", photo:{minKb:20,maxKb:50,width:350,height:450,format:"JPG",ink:"Black/Blue"}, signature:{minKb:10,maxKb:20,width:140,height:60,format:"JPG",ink:"Black/Blue"} },
    ],
  },
  {
    id: "state", label: "State Exams", subtitle: "State PSCs, DSSSB, RSMSSB",
    Icon: Building2, iconBg: "bg-emerald-50", iconColor: "text-emerald-600",
    exams: [
      { name:"DSSSB (Delhi)", photo:{minKb:10,maxKb:100,width:200,height:230,format:"JPG",ink:"Black"}, signature:{minKb:4,maxKb:20,width:140,height:60,format:"JPG",ink:"Black"} },
      { name:"RSMSSB (Rajasthan)", photo:{minKb:10,maxKb:100,width:200,height:230,format:"JPG",ink:"Black/Blue"}, signature:{minKb:4,maxKb:30,width:140,height:60,format:"JPG",ink:"Black/Blue"} },
      { name:"MPPSC (MP PSC)", photo:{minKb:20,maxKb:150,width:350,height:450,format:"JPG",ink:"Black"}, signature:{minKb:10,maxKb:50,width:140,height:60,format:"JPG",ink:"Black"} },
      { name:"KPSC (Karnataka)", photo:{minKb:10,maxKb:150,width:200,height:250,format:"JPG",ink:"Black"}, signature:{minKb:4,maxKb:30,width:140,height:60,format:"JPG",ink:"Black"} },
      { name:"UPPSC (UP PSC)", photo:{minKb:20,maxKb:100,width:200,height:230,format:"JPG",ink:"Black/Blue"}, signature:{minKb:10,maxKb:30,width:200,height:100,format:"JPG",ink:"Black/Blue"} },
      { name:"TNPSC (Tamil Nadu)", photo:{minKb:20,maxKb:100,width:240,height:320,format:"JPG",ink:"Black"}, signature:{minKb:10,maxKb:40,width:160,height:80,format:"JPG",ink:"Black"} },
    ],
  },
  {
    id: "banking", label: "Banking Exams", subtitle: "IBPS, SBI, RBI, Insurance",
    Icon: Building2, iconBg: "bg-amber-50", iconColor: "text-amber-600",
    exams: [
      { name:"IBPS PO/Clerk/SO", photo:{minKb:20,maxKb:50,width:200,height:230,format:"JPG",ink:"Black"}, signature:{minKb:10,maxKb:20,width:140,height:60,format:"JPG",ink:"Black"} },
      { name:"SBI PO/Clerk", photo:{minKb:20,maxKb:50,width:200,height:230,format:"JPG",ink:"Black"}, signature:{minKb:10,maxKb:20,width:140,height:60,format:"JPG",ink:"Black"} },
      { name:"RBI Grade B/Asst", photo:{minKb:20,maxKb:100,width:200,height:230,format:"JPG",ink:"Black"}, signature:{minKb:10,maxKb:20,width:140,height:60,format:"JPG",ink:"Black"} },
      { name:"LIC AAO/ADO", photo:{minKb:10,maxKb:50,width:200,height:230,format:"JPG",ink:"Black"}, signature:{minKb:4,maxKb:30,width:140,height:60,format:"JPG",ink:"Black"} },
      { name:"NABARD Grade A", photo:{minKb:20,maxKb:100,width:200,height:230,format:"JPG",ink:"Black"}, signature:{minKb:10,maxKb:20,width:140,height:60,format:"JPG",ink:"Black"} },
      { name:"Insurance (NIACL/GIC)", photo:{minKb:10,maxKb:50,width:200,height:230,format:"JPG",ink:"Black"}, signature:{minKb:4,maxKb:20,width:140,height:60,format:"JPG",ink:"Black"} },
    ],
  },
  {
    id: "police", label: "Police Exams", subtitle: "Police Constable, SI, ASI",
    Icon: Shield, iconBg: "bg-rose-50", iconColor: "text-rose-600",
    exams: [
      { name:"CRPF/BSF/CISF Constable", photo:{minKb:20,maxKb:100,width:350,height:450,format:"JPG",ink:"Black"}, signature:{minKb:10,maxKb:30,width:200,height:80,format:"JPG",ink:"Black"} },
      { name:"Delhi Police SI/Constable", photo:{minKb:20,maxKb:50,width:350,height:450,format:"JPG",ink:"Black"}, signature:{minKb:10,maxKb:20,width:140,height:60,format:"JPG",ink:"Black"} },
      { name:"UP Police Constable/SI", photo:{minKb:20,maxKb:40,width:350,height:450,format:"JPG",ink:"Black"}, signature:{minKb:10,maxKb:30,width:140,height:60,format:"JPG",ink:"Black"} },
      { name:"MP Police Constable", photo:{minKb:10,maxKb:50,width:200,height:230,format:"JPG",ink:"Black"}, signature:{minKb:5,maxKb:20,width:140,height:60,format:"JPG",ink:"Black"} },
      { name:"Rajasthan Police", photo:{minKb:20,maxKb:100,width:350,height:450,format:"JPG",ink:"Black/Blue"}, signature:{minKb:4,maxKb:20,width:140,height:60,format:"JPG",ink:"Black/Blue"} },
      { name:"GDS (India Post)", photo:{minKb:20,maxKb:100,width:300,height:120,format:"JPG",ink:"Black/Blue"}, signature:{minKb:20,maxKb:100,width:300,height:120,format:"JPG",ink:"Black/Blue"} },
    ],
  },
  {
    id: "judiciary", label: "Judiciary Exams", subtitle: "High Court, District Court",
    Icon: Scale, iconBg: "bg-purple-50", iconColor: "text-purple-600",
    exams: [
      { name:"HC Civil Judge/Munsiff", photo:{minKb:10,maxKb:100,width:200,height:250,format:"JPG",ink:"Black"}, signature:{minKb:4,maxKb:20,width:140,height:60,format:"JPG",ink:"Black"} },
      { name:"District Court Clerk", photo:{minKb:10,maxKb:50,width:200,height:230,format:"JPG",ink:"Black"}, signature:{minKb:4,maxKb:20,width:140,height:60,format:"JPG",ink:"Black"} },
      { name:"Rajasthan HC Clerk", photo:{minKb:10,maxKb:50,width:200,height:250,format:"JPG",ink:"Black/Blue"}, signature:{minKb:4,maxKb:15,width:140,height:60,format:"JPG",ink:"Black/Blue"} },
      { name:"UP Judicial Services", photo:{minKb:10,maxKb:100,width:200,height:230,format:"JPG",ink:"Black"}, signature:{minKb:4,maxKb:20,width:140,height:60,format:"JPG",ink:"Black"} },
    ],
  },
  {
    id: "admission", label: "Admission & Others", subtitle: "ITI, Polytechnic, CTET, TET, Agniveer & more",
    Icon: GraduationCap, iconBg: "bg-teal-50", iconColor: "text-teal-600",
    exams: [
      { name:"GATE 2026", photo:{minKb:4,maxKb:300,width:480,height:640,format:"JPG",ink:"Black"}, signature:{minKb:4,maxKb:30,width:230,height:60,format:"JPG",ink:"Black"} },
      { name:"JEE Main/Advanced", photo:{minKb:10,maxKb:200,width:350,height:450,format:"JPG",ink:"Black"}, signature:{minKb:10,maxKb:100,width:230,height:60,format:"JPG",ink:"Black"} },
      { name:"NEET UG 2026", photo:{minKb:4,maxKb:200,width:350,height:450,format:"JPG",ink:"Black"}, signature:{minKb:4,maxKb:30,width:140,height:60,format:"JPG",ink:"Black"} },
      { name:"CTET / TET", photo:{minKb:10,maxKb:100,width:200,height:230,format:"JPG",ink:"Black"}, signature:{minKb:4,maxKb:30,width:140,height:60,format:"JPG",ink:"Black"} },
      { name:"Agniveer (Army)", photo:{minKb:20,maxKb:80,width:350,height:450,format:"JPG",ink:"Black"}, signature:{minKb:10,maxKb:30,width:140,height:60,format:"JPG",ink:"Black"} },
      { name:"UTI PAN Card", photo:{minKb:2,maxKb:30,width:200,height:230,format:"JPG",ink:"Black"}, signature:{minKb:2,maxKb:30,width:140,height:60,format:"JPG",ink:"Black"} },
      { name:"Passport (India)", photo:{minKb:10,maxKb:240,width:354,height:472,format:"JPG",ink:"Black"}, signature:{minKb:10,maxKb:50,width:350,height:150,format:"JPG",ink:"Black"} },
      { name:"ITI / Polytechnic", photo:{minKb:10,maxKb:100,width:200,height:230,format:"JPG",ink:"Black/Blue"}, signature:{minKb:4,maxKb:20,width:140,height:60,format:"JPG",ink:"Black/Blue"} },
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
  const [result, setResult] = useState<ProcessResult | null>(null);

  const activeSpec = selectedExam ? (docType === "photo" ? selectedExam.photo : selectedExam.signature) : null;
  const targetWidth  = selectedCategory?.id === "custom" ? customWidth  : (activeSpec?.width  ?? 350);
  const targetHeight = selectedCategory?.id === "custom" ? customHeight : (activeSpec?.height ?? 450);
  const minKb = selectedCategory?.id === "custom" ? customMinKb : (activeSpec?.minKb ?? 20);
  const maxKb = selectedCategory?.id === "custom" ? customMaxKb : (activeSpec?.maxKb ?? 50);

  const onDrop = useCallback((acceptedFiles: File[]) => {
    if (acceptedFiles.length > 0) {
      const f = acceptedFiles[0];
      setFile(f);
      setResult(null);
      setPreviewUrl(URL.createObjectURL(f));
    }
  }, []);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: { "image/*": [".jpg",".jpeg",".png",".webp",".heic",".bmp"] },
    maxFiles: 1, multiple: false, maxSize: 15 * 1024 * 1024,
  });

  const resetFile = () => { setFile(null); setPreviewUrl(null); setResult(null); };

  const openCategory = (cat: ExamCategory) => {
    setSelectedCategory(cat);
    if (cat.id === "custom") { setSelectedExam(null); setScreen("resizer"); }
    else setScreen("exams");
    resetFile();
  };

  const openExam = (exam: ExamSpec) => { setSelectedExam(exam); setScreen("resizer"); resetFile(); };

  const goBack = () => {
    if (screen === "resizer" && selectedCategory?.id !== "custom") { setScreen("exams"); resetFile(); }
    else { setScreen("categories"); setSelectedCategory(null); setSelectedExam(null); resetFile(); }
  };

  const handleProcess = async () => {
    if (!file) { toast.error("Please upload an image first"); return; }
    setIsProcessing(true);
    setProgress(20);
    const fd = new FormData();
    fd.append("file", file);
    fd.append("mode", docType);
    fd.append("width", String(targetWidth));
    fd.append("height", String(targetHeight));
    fd.append("target_min_kb", String(minKb));
    fd.append("target_max_kb", String(maxKb));
    fd.append("dpi", "300");
    fd.append("output_format", "jpeg");
    if (docType === "signature") fd.append("enhance_signature", String(enhanceSignature));
    if (activeTab === "namedate") {
      fd.append("add_name_date", "true");
      if (candidateName) fd.append("candidate_name", candidateName);
      if (photoDate) fd.append("photo_date", photoDate);
    }
    try {
      setProgress(55);
      const res = await apiClient.post("/image/exam-resize", fd, { headers: { "Content-Type": "multipart/form-data" } });
      setProgress(100);
      const d = res.data;
      setResult({
        downloadUrl: d.download_url,
        filename: d.filename,
        width: d.width,
        height: d.height,
        sizeKb: d.size_kb ?? d.file_size_kb,
        dpi: d.dpi,
        format: d.format
      });
      toast.success(`Resized to ${d.width}x${d.height}px — ${d.size_kb ?? d.file_size_kb} KB`);
    } catch (err: any) {
      toast.error(err.response?.data?.detail || err.message || "Processing failed");
    } finally {
      setIsProcessing(false);
    }
  };

  // ── Shared Helpers ──────────────────────────────────────────────────────────
  const DocTypePicker = () => (
    <div className="space-y-2">
      <p className="text-xs font-bold text-slate-500 uppercase tracking-wider">Document Type</p>
      <div className="grid grid-cols-2 gap-3">
        {(["photo", "signature"] as const).map(dt => {
          const isSel = docType === dt;
          return (
            <button
              key={dt}
              onClick={() => { setDocType(dt); resetFile(); }}
              className={`flex items-center gap-3.5 p-4 rounded-2xl border-2 transition-all text-left shadow-xs ${
                isSel
                  ? "bg-indigo-50/70 border-indigo-600 shadow-indigo-100"
                  : "bg-white border-slate-200 hover:border-slate-300 hover:bg-slate-50/50"
              }`}
            >
              <div className={`w-11 h-11 rounded-xl flex items-center justify-center flex-shrink-0 transition-colors ${
                isSel ? "bg-indigo-600 text-white" : "bg-slate-100 text-slate-500"
              }`}>
                {dt === "photo" ? <Camera className="w-5 h-5" /> : <PenTool className="w-5 h-5" />}
              </div>
              <div className="min-w-0">
                <p className={`font-bold text-sm ${isSel ? "text-indigo-900" : "text-slate-800"}`}>
                  {dt === "photo" ? "Passport Photo" : "Signature"}
                </p>
                <p className={`text-xs mt-0.5 truncate ${isSel ? "text-indigo-600 font-medium" : "text-slate-500"}`}>
                  {dt === "photo" ? "Strict dimensions & KB" : "Auto clean & enhance"}
                </p>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );

  const RequirementsCard = () => (
    <div className="bg-white border border-slate-200/90 rounded-2xl p-5 shadow-xs">
      <div className="flex items-center gap-2 mb-3.5">
        <Info className="w-4 h-4 text-indigo-600" />
        <span className="text-sm font-bold text-slate-800">Required Portal Specifications</span>
      </div>
      {selectedCategory?.id === "custom" ? (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-slate-600 mb-1.5 block">Target Width (px)</label>
              <input
                type="number"
                value={customWidth}
                onChange={e => setCustomWidth(Math.max(20, Math.min(4000, Number(e.target.value))))}
                className="w-full bg-slate-50 border border-slate-300 rounded-xl py-2 px-3 text-sm text-slate-900 font-mono font-medium focus:border-indigo-600 focus:bg-white focus:outline-none"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-600 mb-1.5 block">Target Height (px)</label>
              <input
                type="number"
                value={customHeight}
                onChange={e => setCustomHeight(Math.max(20, Math.min(4000, Number(e.target.value))))}
                className="w-full bg-slate-50 border border-slate-300 rounded-xl py-2 px-3 text-sm text-slate-900 font-mono font-medium focus:border-indigo-600 focus:bg-white focus:outline-none"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-slate-600 mb-1.5 block">Min File Size (KB)</label>
              <input
                type="number"
                value={customMinKb}
                onChange={e => setCustomMinKb(Math.max(1, Number(e.target.value)))}
                className="w-full bg-slate-50 border border-slate-300 rounded-xl py-2 px-3 text-sm text-slate-900 font-mono font-medium focus:border-indigo-600 focus:bg-white focus:outline-none"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-600 mb-1.5 block">Max File Size (KB)</label>
              <input
                type="number"
                value={customMaxKb}
                onChange={e => setCustomMaxKb(Math.max(customMinKb, Number(e.target.value)))}
                className="w-full bg-slate-50 border border-slate-300 rounded-xl py-2 px-3 text-sm text-slate-900 font-mono font-medium focus:border-indigo-600 focus:bg-white focus:outline-none"
              />
            </div>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-3 gap-3">
          {[
            { label: "Dimensions", value: `${targetWidth} × ${targetHeight} px` },
            { label: "Allowed Size", value: `${minKb} - ${maxKb} KB` },
            { label: "Format", value: activeSpec?.format || "JPG" },
          ].map(({ label, value }) => (
            <div key={label} className="bg-slate-50 border border-slate-200/80 rounded-xl p-3 text-center sm:text-left">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-0.5">{label}</p>
              <p className="text-sm font-black text-slate-900 font-mono">{value}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );

  // UploadAndProcess is rendered inline (not as a sub-component) to keep
  // the dropzone <input> stable across re-renders and avoid unmount bugs.

  return (
    <div className="min-h-screen pt-20 pb-16 px-4 sm:px-6 relative z-10">
      <div className="max-w-5xl mx-auto space-y-8">

        {/* Top Navigation */}
        <div className="flex items-center justify-between flex-wrap gap-3">
          <BackToToolsButton defaultCategory="image" label="Back to Image Tools" />
          <div className="flex items-center gap-2 text-xs font-bold px-3.5 py-1.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 shadow-2xs">
            <User className="w-3.5 h-3.5 text-amber-600" />
            <span>Govt &amp; Exam Portal Compliant</span>
          </div>
        </div>

        {/* Hero Header */}
        <div className="text-center space-y-3">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-indigo-50 border border-indigo-200/80 text-indigo-700 text-xs font-bold tracking-wide shadow-2xs">
            <GraduationCap className="w-4 h-4 text-indigo-600" />
            <span>UPSC • SSC • IBPS • RRB • GATE • NEET • State PSC • Passport</span>
          </div>
          <h1 className="text-3xl sm:text-4xl md:text-5xl font-black text-slate-900 tracking-tight leading-tight">
            Exam Photo &amp;{" "}
            <span className="bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-600 bg-clip-text text-transparent">
              Signature Studio
            </span>
          </h1>
          <p className="text-slate-600 max-w-2xl mx-auto text-sm sm:text-base font-normal leading-relaxed">
            Resize passport photos and signatures to exact pixel dimensions, DPI, and strict KB limits. Guaranteed acceptance on all government application forms.
          </p>
        </div>

        {/* Screens */}
        <AnimatePresence mode="wait">

          {/* ── SCREEN 1: CATEGORIES ────────────────────────────────────────── */}
          {screen === "categories" && (
            <motion.div
              key="cats"
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -15 }}
              className="space-y-6"
            >
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-xl font-black text-slate-900">Supported Exam Boards &amp; Portals</h2>
                  <p className="text-sm text-slate-500 font-medium mt-0.5">Select a category to view pre-configured dimensions and size rules</p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {CATEGORIES.map(cat => (
                  <motion.button
                    key={cat.id}
                    whileHover={{ y: -3 }}
                    whileTap={{ scale: 0.98 }}
                    onClick={() => openCategory(cat)}
                    className="group flex items-center gap-4 p-5 bg-white border border-slate-200/80 rounded-2xl text-left hover:border-indigo-300 hover:shadow-md transition-all shadow-xs"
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
              className="space-y-6"
            >
              {/* Header & Back */}
              <div className="flex items-center justify-between flex-wrap gap-4 bg-white border border-slate-200 p-5 rounded-2xl shadow-xs">
                <div className="flex items-center gap-3">
                  <button
                    onClick={goBack}
                    className="p-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors border border-slate-200/80"
                    title="Back to categories"
                  >
                    <ArrowLeft className="w-4 h-4" />
                  </button>
                  <div>
                    <h2 className="text-xl font-black text-slate-900">{selectedCategory?.label}</h2>
                    <p className="text-xs text-slate-500 font-medium">{selectedCategory?.subtitle}</p>
                  </div>
                </div>

                {/* Doc type quick toggle */}
                <div className="flex items-center gap-1.5 bg-slate-100 p-1.5 rounded-xl border border-slate-200">
                  {(["photo", "signature"] as const).map(dt => {
                    const isSel = docType === dt;
                    return (
                      <button
                        key={dt}
                        onClick={() => setDocType(dt)}
                        className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-all capitalize ${
                          isSel
                            ? "bg-white text-indigo-700 shadow-xs border border-slate-200/80"
                            : "text-slate-600 hover:text-slate-900"
                        }`}
                      >
                        {dt === "photo" ? <Camera className="w-3.5 h-3.5" /> : <PenTool className="w-3.5 h-3.5" />}
                        {dt === "photo" ? "Passport Photo" : "Signature"}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Specs Table */}
              <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[700px]">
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
                          <th key={h} className="py-3.5 px-4 text-left text-xs font-bold text-slate-600 uppercase tracking-wider">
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
                            <td className="py-4 px-4 text-sm font-bold text-slate-900">{exam.name}</td>

                            {/* File Size */}
                            <td className="py-4 px-4">
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-blue-50 text-blue-700 border border-blue-200 font-bold text-xs">
                                Min {spec.minKb} KB &mdash; Max {spec.maxKb} KB
                              </span>
                            </td>

                            {/* Dimensions */}
                            <td className="py-4 px-4 text-sm font-medium text-slate-700">
                              <span className="font-mono font-semibold">{spec.width}</span>
                              <span className="text-slate-400 mx-1">×</span>
                              <span className="font-mono font-semibold">{spec.height}</span>
                              <span className="text-slate-500 ml-1 text-xs">pixels</span>
                            </td>

                            {/* Format */}
                            <td className="py-4 px-4">
                              <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 border border-slate-200 text-xs font-bold uppercase tracking-wide">
                                {spec.format} Image
                              </span>
                            </td>

                            {/* Ink Color */}
                            <td className="py-4 px-4 text-sm text-slate-700 font-medium">
                              {spec.ink ? spec.ink + " ink" : "Black ink"}
                            </td>

                            {/* Action */}
                            <td className="py-4 px-4">
                              <button
                                onClick={() => openExam(exam)}
                                className="inline-flex items-center gap-1.5 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 px-4 py-2 rounded-xl shadow-xs transition-all"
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
              className="space-y-6"
            >
              {/* Back Bar */}
              <div className="flex items-center justify-between bg-white border border-slate-200 p-4 rounded-2xl shadow-xs">
                <div className="flex items-center gap-3">
                  <button
                    onClick={goBack}
                    className="p-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors border border-slate-200/80"
                  >
                    <ArrowLeft className="w-4 h-4" />
                  </button>
                  <div>
                    <h2 className="text-xl font-black text-slate-900">
                      {selectedCategory?.id === "custom" ? "Custom Image Resizer" : selectedExam?.name}
                    </h2>
                    <p className="text-xs text-slate-500 font-medium">
                      {selectedCategory?.id === "custom" ? "Set custom pixels & KB" : selectedCategory?.label}
                    </p>
                  </div>
                </div>

                <span className="text-xs font-bold px-3 py-1.5 rounded-xl bg-indigo-50 text-indigo-700 border border-indigo-200">
                  Target: {targetWidth}×{targetHeight}px ({minKb}-{maxKb}KB)
                </span>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Left Column: Spec Controls */}
                <div className="space-y-5">
                  <DocTypePicker />
                  <RequirementsCard />

                  {/* Mode Tabs */}
                  <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs">
                    <div className="flex bg-slate-100 border border-slate-200 rounded-xl p-1 gap-1">
                      <button
                        onClick={() => setActiveTab("resizer")}
                        className={`flex-1 py-2.5 px-3 rounded-lg text-xs font-bold transition-all ${
                          activeTab === "resizer"
                            ? "bg-white text-slate-900 shadow-xs border border-slate-200/70"
                            : "text-slate-600 hover:text-slate-900"
                        }`}
                      >
                        Strict Resizer
                      </button>
                      {docType === "photo" && (
                        <button
                          onClick={() => setActiveTab("namedate")}
                          className={`flex-1 py-2.5 px-3 rounded-lg text-xs font-bold transition-all ${
                            activeTab === "namedate"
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
                          className="mt-4 space-y-3 pt-2"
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
                          className="mt-4 pt-2"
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
                <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs">
                  <div className="flex items-center justify-between mb-4">
                    <p className="text-sm font-bold text-slate-900">Upload &amp; Generate</p>
                    <span className="text-xs font-semibold text-slate-500 font-mono">DPI: 300</span>
                  </div>

                  {/* ── Inline Upload & Process (not a sub-component — keeps dropzone input stable) ── */}
                  <div className="space-y-4">
                    {!result ? (
                      <>
                        <div
                          {...getRootProps()}
                          className={`border-2 border-dashed rounded-2xl flex flex-col items-center justify-center gap-3 cursor-pointer transition-all min-h-[300px] shadow-xs ${
                            isDragActive
                              ? "border-indigo-500 bg-indigo-50/50"
                              : file
                              ? "border-indigo-300 bg-white p-4"
                              : "border-slate-300 bg-slate-50/60 hover:border-indigo-500 hover:bg-indigo-50/20 p-8 text-center"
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
                                  className={`w-full h-full object-cover ${docType === "signature" && enhanceSignature ? "contrast-125 brightness-105" : ""}`}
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
                              <div className="flex items-center justify-between w-full text-xs text-slate-600 font-mono px-2">
                                <span className="truncate max-w-[220px] font-semibold">{file.name}</span>
                                <button
                                  onClick={e => { e.stopPropagation(); resetFile(); }}
                                  className="text-rose-600 hover:text-rose-700 font-bold ml-2 flex items-center gap-1 bg-rose-50 px-2 py-1 rounded-lg border border-rose-200"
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
                                  Supports <span className="font-semibold text-slate-700">JPG, PNG, WEBP, HEIC</span> up to 15MB
                                </p>
                              </div>
                              <span className="text-xs font-semibold px-3 py-1 rounded-full bg-white text-indigo-600 border border-indigo-200 shadow-2xs">
                                Browse Files
                              </span>
                            </>
                          )}
                        </div>

                        <button
                          disabled={!file || isProcessing}
                          onClick={handleProcess}
                          className={`w-full py-4 rounded-2xl font-black text-sm transition-all flex items-center justify-center gap-2 shadow-sm ${
                            !file
                              ? "bg-slate-200 text-slate-400 cursor-not-allowed border border-slate-200"
                              : isProcessing
                              ? "bg-indigo-600 text-white cursor-wait animate-pulse"
                              : "bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-600 hover:from-blue-700 hover:to-indigo-700 text-white shadow-indigo-200 hover:shadow-md"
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
                      </>
                    ) : (
                      <motion.div
                        initial={{ opacity: 0, scale: 0.98 }}
                        animate={{ opacity: 1, scale: 1 }}
                        className="bg-white border border-emerald-300 rounded-2xl p-6 shadow-md space-y-5"
                      >
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-3">
                            <div className="w-11 h-11 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center">
                              <CheckCircle2 className="w-6 h-6 text-emerald-600" />
                            </div>
                            <div>
                              <p className="font-black text-slate-900 text-base">
                                {docType === "photo" ? "Exam Photo Generated!" : "Signature Generated!"}
                              </p>
                              <p className="text-xs text-slate-500 font-medium">100% compliant with portal rules</p>
                            </div>
                          </div>
                          <span className="px-3 py-1 rounded-full text-xs font-mono font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                            {result.sizeKb} KB (VERIFIED)
                          </span>
                        </div>

                        <div className="bg-slate-50 rounded-xl p-4 flex flex-col items-center justify-center border border-slate-200">
                          <img
                            src={result.downloadUrl}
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

                        <div className="flex gap-3">
                          <a
                            href={result.downloadUrl}
                            download={result.filename}
                            className="flex-1 py-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm transition-all flex items-center justify-center gap-2 shadow-sm"
                          >
                            <Download className="w-4 h-4" /> Download Compliant File
                          </a>
                          <button
                            onClick={resetFile}
                            className="py-3.5 px-5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-sm transition-colors flex items-center gap-1.5 border border-slate-200"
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
