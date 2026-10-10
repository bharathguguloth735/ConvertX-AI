// DocuFlow AI — Scan to PDF Studio with Live Camera Scanner & Document Enhancement
import React, { useState, useRef, useEffect } from 'react';
import { useDropzone } from 'react-dropzone';
import {
  Camera,
  Upload,
  RotateCw,
  Trash2,
  ChevronLeft,
  ChevronRight,
  Download,
  Loader2,
  Sparkles,
  CheckCircle2,
  X,
  RefreshCw,
  FileText,
  SwitchCamera,
} from 'lucide-react';
import api from '@/api/client';
import toast from 'react-hot-toast';
import { getDownloadUrlWithToken } from '@/utils/downloadHelper';
import { BackToToolsButton } from '@/components/BackToToolsButton';

interface ScannedPage {
  id: string;
  blob: Blob;
  previewUrl: string;
  rotation: number;
  filter: 'none' | 'bw' | 'grayscale' | 'contrast';
}

export const ScanToPDFToolPage: React.FC = () => {
  const [pages, setPages] = useState<ScannedPage[]>([]);
  const [isCameraActive, setIsCameraActive] = useState<boolean>(false);
  const [activeFacingMode, setActiveFacingMode] = useState<'environment' | 'user'>('environment');
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [result, setResult] = useState<{
    download_url: string;
    filename: string;
    size: number;
  } | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  // Dropzone for existing scan uploads
  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    accept: {
      'image/jpeg': ['.jpg', '.jpeg'],
      'image/png': ['.png'],
      'image/webp': ['.webp'],
    },
    onDrop: (acceptedFiles) => {
      const newPages: ScannedPage[] = acceptedFiles.map((file) => ({
        id: `page-${Date.now()}-${Math.random()}`,
        blob: file,
        previewUrl: URL.createObjectURL(file),
        rotation: 0,
        filter: 'none',
      }));
      setPages((prev) => [...prev, ...newPages]);
      toast.success(`Added ${newPages.length} scanned page(s)`);
    },
  });

  // Start Camera
  const startCamera = async () => {
    try {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: activeFacingMode,
          width: { ideal: 1920 },
          height: { ideal: 1080 },
        },
      });

      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setIsCameraActive(true);
      toast.success('Camera ready! Position your document');
    } catch {
      toast.error('Unable to access camera. Please allow camera permissions or upload photos instead.');
      setIsCameraActive(false);
    }
  };

  // Stop Camera
  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setIsCameraActive(false);
  };

  // Flip Camera
  const toggleFacingMode = () => {
    setActiveFacingMode((prev) => (prev === 'environment' ? 'user' : 'environment'));
  };

  useEffect(() => {
    if (isCameraActive) {
      startCamera();
    }
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, [activeFacingMode]);

  // Capture Page from Video Stream
  const capturePhoto = () => {
    if (!videoRef.current) return;
    const video = videoRef.current;

    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 1280;
    canvas.height = video.videoHeight || 720;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const newPage: ScannedPage = {
          id: `scan-${Date.now()}`,
          blob,
          previewUrl: URL.createObjectURL(blob),
          rotation: 0,
          filter: 'contrast', // Default to enhanced document contrast for scans
        };
        setPages((prev) => [...prev, newPage]);
        toast.success(`Captured Page ${pages.length + 1}!`);
      },
      'image/jpeg',
      0.95
    );
  };

  // Move page in reel
  const movePage = (fromIndex: number, toIndex: number) => {
    if (toIndex < 0 || toIndex >= pages.length) return;
    const updated = [...pages];
    const [moved] = updated.splice(fromIndex, 1);
    updated.splice(toIndex, 0, moved);
    setPages(updated);
  };

  // Rotate page
  const rotatePage = (index: number) => {
    setPages((prev) =>
      prev.map((p, i) => (i === index ? { ...p, rotation: (p.rotation + 90) % 360 } : p))
    );
  };

  // Delete page
  const deletePage = (pageId: string) => {
    setPages((prev) => prev.filter((page) => page.id !== pageId));
    toast.success('Page deleted');
  };

  // Apply Document Filter onto canvas before submission
  const applyFilterToCanvas = (img: HTMLImageElement, filter: string, rotation: number): Promise<Blob> => {
    return new Promise((resolve) => {
      const canvas = document.createElement('canvas');
      const isSideways = rotation === 90 || rotation === 270;
      canvas.width = isSideways ? img.naturalHeight : img.naturalWidth;
      canvas.height = isSideways ? img.naturalWidth : img.naturalHeight;

      const ctx = canvas.getContext('2d')!;
      ctx.translate(canvas.width / 2, canvas.height / 2);
      ctx.rotate((rotation * Math.PI) / 180);
      ctx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);

      if (filter === 'bw' || filter === 'grayscale' || filter === 'contrast') {
        const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const data = imgData.data;

        for (let i = 0; i < data.length; i += 4) {
          const r = data[i];
          const g = data[i + 1];
          const b = data[i + 2];
          const gray = 0.299 * r + 0.587 * g + 0.114 * b;

          if (filter === 'bw') {
            // High-contrast binary document threshold
            const val = gray > 140 ? 255 : 0;
            data[i] = val;
            data[i + 1] = val;
            data[i + 2] = val;
          } else if (filter === 'contrast') {
            // High-contrast clean paper enhancement
            const enhanced = Math.min(255, Math.max(0, (gray - 128) * 1.4 + 128));
            data[i] = enhanced;
            data[i + 1] = enhanced;
            data[i + 2] = enhanced;
          } else if (filter === 'grayscale') {
            data[i] = gray;
            data[i + 1] = gray;
            data[i + 2] = gray;
          }
        }
        ctx.putImageData(imgData, 0, 0);
      }

      canvas.toBlob((blob) => resolve(blob || new Blob()), 'image/jpeg', 0.92);
    });
  };

  // Generate & Download PDF
  const handleGeneratePDF = async () => {
    if (pages.length === 0) {
      toast.error('Scan or upload at least one page');
      return;
    }

    setIsProcessing(true);
    stopCamera();

    try {
      const processedBlobs: Blob[] = [];

      // Process each image with rotation & filter applied
      for (const page of pages) {
        const img = new Image();
        img.src = page.previewUrl;
        await new Promise((res) => {
          img.onload = res;
        });
        const processedBlob = await applyFilterToCanvas(img, page.filter, page.rotation);
        processedBlobs.push(processedBlob);
      }

      const fd = new FormData();
      processedBlobs.forEach((b, idx) => {
        fd.append('files', new File([b], `scanned_page_${idx + 1}.jpg`, { type: 'image/jpeg' }));
      });

      const res = await api.post('/pdf/images-to-pdf', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });

      setResult(res.data);
      toast.success('Searchable PDF generated successfully!');
    } catch (err: any) {
      toast.error(err.response?.data?.detail || 'Failed to create PDF from scans');
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="min-h-screen pt-20 pb-20 px-4 sm:px-6 relative z-10">
      <div className="max-w-5xl mx-auto">
        {/* Top Bar */}
        <div className="flex items-center justify-between mb-6">
          <BackToToolsButton defaultCategory="pdf" />
          <div className="flex items-center gap-2 text-xs font-semibold px-3 py-1.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200">
            <Sparkles className="w-3.5 h-3.5 text-blue-600" />
            <span>Document Scanner Studio</span>
          </div>
        </div>

        <div className="text-center mb-8">
          <h1 className="text-3xl sm:text-4xl font-extrabold text-slate-900 mb-2 tracking-tight flex items-center justify-center gap-3">
            <span className="text-3xl">📷</span>
            <span>Scan to <span className="bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-600 bg-clip-text text-transparent">PDF</span></span>
          </h1>
          <p className="text-slate-600 text-sm sm:text-base max-w-lg mx-auto font-medium">
            Capture physical pages using your camera or upload photo captures to create a crisp, high-resolution PDF.
          </p>
        </div>

        {/* Result Ready View */}
        {result ? (
          <div className="max-w-xl mx-auto bg-white border border-emerald-200 rounded-3xl p-8 text-center shadow-sm mb-8">
            <div className="w-16 h-16 bg-emerald-50 text-emerald-600 border border-emerald-200 rounded-2xl flex items-center justify-center mx-auto mb-4">
              <CheckCircle2 className="w-8 h-8" />
            </div>
            <h3 className="text-2xl font-extrabold text-slate-900 mb-2">Scanned PDF Ready!</h3>
            <p className="text-slate-600 text-xs sm:text-sm mb-6">
              Your {pages.length} scanned page(s) have been compiled into a high-resolution PDF document ({(result.size / 1024 / 1024).toFixed(2)} MB).
            </p>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
              <a
                href={getDownloadUrlWithToken(result.download_url, result.filename || 'scanned_document.pdf')}
                download={result.filename || 'scanned_document.pdf'}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs py-3 px-8 rounded-xl shadow-md shadow-blue-500/20 transition-all"
              >
                <Download className="w-4 h-4" />
                <span>Download Scanned PDF</span>
              </a>
              <button
                onClick={() => {
                  setPages([]);
                  setResult(null);
                }}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs py-3 px-6 rounded-xl border border-slate-200 transition-all cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" />
                <span>Scan New Document</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Live Camera Viewfinder Modal or Inset */}
            {isCameraActive && (
              <div className="bg-slate-950 rounded-3xl p-4 sm:p-6 shadow-2xl border border-slate-800 text-white relative overflow-hidden">
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-red-500 animate-ping" />
                    <span className="text-xs font-bold uppercase tracking-wider">Live Document Scanner</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={toggleFacingMode}
                      className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white transition-colors"
                      title="Switch Camera"
                    >
                      <SwitchCamera className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={stopCamera}
                      className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white transition-colors"
                      title="Close Camera"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Viewfinder Video Area — full-height on mobile, constrained on desktop */}
                <div className="relative sm:aspect-[4/3] sm:max-w-xl mx-auto rounded-2xl overflow-hidden bg-black flex items-center justify-center border-2 border-slate-700 shadow-inner"
                  style={{ height: 'clamp(240px, 50dvh, 540px)' }}
                >
                  <video
                    ref={videoRef}
                    autoPlay
                    playsInline
                    muted
                    className="w-full h-full object-cover"
                  />
                  {/* Document Alignment Frame */}
                  <div className="absolute inset-8 sm:inset-12 border-2 border-dashed border-blue-400/70 rounded-xl pointer-events-none flex flex-col justify-between p-4">
                    <span className="text-[10px] text-blue-300 font-mono uppercase bg-slate-900/60 px-2 py-0.5 rounded self-start">
                      Align document inside border
                    </span>
                    <span className="text-[10px] text-blue-300 font-mono uppercase bg-slate-900/60 px-2 py-0.5 rounded self-end">
                      Hold steady
                    </span>
                  </div>
                </div>

                {/* Shutter Capture Button — thumb-friendly, larger tap target on mobile */}
                <div className="flex items-center justify-center gap-4 mt-5 pb-safe">
                  <button
                    type="button"
                    onClick={capturePhoto}
                    className="bg-blue-600 hover:bg-blue-500 text-white font-bold text-sm py-4 px-10 sm:py-3 sm:px-8 rounded-full shadow-lg shadow-blue-500/40 hover:scale-105 active:scale-95 transition-all inline-flex items-center gap-2.5 cursor-pointer min-h-[52px] sm:min-h-0"
                  >
                    <Camera className="w-5 h-5" />
                    <span>Capture Page {pages.length + 1}</span>
                  </button>
                </div>
              </div>
            )}

            {/* Input Selection Banner (Camera / Upload) */}
            {!isCameraActive && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Camera Trigger */}
                <button
                  type="button"
                  onClick={startCamera}
                  className="bg-white border-2 border-blue-200 hover:border-blue-500 rounded-3xl p-6 text-left shadow-xs hover:shadow-md transition-all group cursor-pointer"
                >
                  <div className="w-14 h-14 rounded-2xl bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-600 mb-3 group-hover:scale-105 transition-transform">
                    <Camera className="w-7 h-7" />
                  </div>
                  <h3 className="font-bold text-slate-900 text-base mb-1">Open Device Camera</h3>
                  <p className="text-xs text-slate-500 leading-relaxed">
                    Point your camera at contracts, invoices, or physical documents to capture instant high-resolution pages.
                  </p>
                </button>

                {/* Upload Trigger */}
                <div
                  {...getRootProps()}
                  className={`bg-white border-2 border-dashed rounded-3xl p-6 text-left shadow-xs hover:shadow-md transition-all cursor-pointer ${
                    isDragActive ? 'border-blue-500 bg-blue-50/40' : 'border-slate-300 hover:border-blue-500'
                  }`}
                >
                  <input {...getInputProps()} />
                  <div className="w-14 h-14 rounded-2xl bg-indigo-50 border border-indigo-200 flex items-center justify-center text-indigo-600 mb-3">
                    <Upload className="w-7 h-7" />
                  </div>
                  <h3 className="font-bold text-slate-900 text-base mb-1">Upload Document Photos</h3>
                  <p className="text-xs text-slate-500 leading-relaxed">
                    Select existing document captures, scans, receipts, or photos (JPG, PNG, WebP) from your device.
                  </p>
                </div>
              </div>
            )}

            {/* Scanned Pages Grid */}
            {pages.length > 0 && (
              <div className="space-y-4 pt-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <FileText className="w-4 h-4 text-blue-600" />
                    <h3 className="font-extrabold text-slate-900 text-sm">
                      Scanned Document Pages ({pages.length})
                    </h3>
                  </div>

                  <div className="flex items-center gap-2">
                    {isCameraActive ? (
                      <span className="text-xs text-emerald-600 font-semibold flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                        Camera Active
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={startCamera}
                        className="text-xs font-semibold text-blue-600 hover:text-blue-700 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Camera className="w-3.5 h-3.5" />
                        <span>Add Page with Camera</span>
                      </button>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
                  {pages.map((p, idx) => (
                    <div
                      key={p.id}
                      className="bg-white border border-slate-200/90 rounded-2xl p-3 shadow-xs hover:shadow-md transition-all flex flex-col justify-between"
                    >
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200">
                          Page {idx + 1}
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            deletePage(p.id);
                          }}
                          className="text-slate-400 hover:text-rose-600 p-1 rounded-lg hover:bg-rose-50 transition-colors cursor-pointer"
                          title="Delete page"
                          aria-label={`Delete page ${idx + 1}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      {/* Image Preview with Filter */}
                      <div className="aspect-[3/4] bg-slate-100 rounded-xl overflow-hidden flex items-center justify-center relative select-none">
                        <img
                          src={p.previewUrl}
                          alt={`Scanned page ${idx + 1}`}
                          className={`w-full h-full object-contain transition-transform duration-200 ${
                            p.filter === 'bw'
                              ? 'contrast-200 grayscale brightness-125'
                              : p.filter === 'contrast'
                              ? 'contrast-150 brightness-105'
                              : p.filter === 'grayscale'
                              ? 'grayscale'
                              : ''
                          }`}
                          style={{ transform: `rotate(${p.rotation}deg)` }}
                        />
                      </div>

                      {/* Filter Presets Pill Switcher */}
                      <div className="flex items-center justify-center gap-1 mt-2.5 pt-2 border-t border-slate-100">
                        <button
                          type="button"
                          onClick={() =>
                            setPages((prev) =>
                              prev.map((item, i) => (i === idx ? { ...item, filter: 'none' } : item))
                            )
                          }
                          className={`text-[9px] px-1.5 py-0.5 rounded font-semibold cursor-pointer ${
                            p.filter === 'none' ? 'bg-blue-100 text-blue-700' : 'bg-slate-100 text-slate-500'
                          }`}
                        >
                          Color
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setPages((prev) =>
                              prev.map((item, i) => (i === idx ? { ...item, filter: 'contrast' } : item))
                            )
                          }
                          className={`text-[9px] px-1.5 py-0.5 rounded font-semibold cursor-pointer ${
                            p.filter === 'contrast' ? 'bg-blue-100 text-blue-700' : 'bg-slate-100 text-slate-500'
                          }`}
                        >
                          Enhanced
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setPages((prev) =>
                              prev.map((item, i) => (i === idx ? { ...item, filter: 'bw' } : item))
                            )
                          }
                          className={`text-[9px] px-1.5 py-0.5 rounded font-semibold cursor-pointer ${
                            p.filter === 'bw' ? 'bg-blue-100 text-blue-700' : 'bg-slate-100 text-slate-500'
                          }`}
                        >
                          B&W
                        </button>
                      </div>

                      {/* Navigation & Rotation Toolbar */}
                      <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-slate-500 mt-2">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => movePage(idx, idx - 1)}
                          className="p-1 rounded hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                          title="Move Left"
                        >
                          <ChevronLeft className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => rotatePage(idx)}
                          className="p-1 rounded hover:bg-blue-50 hover:text-blue-600 cursor-pointer"
                          title="Rotate 90°"
                        >
                          <RotateCw className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === pages.length - 1}
                          onClick={() => movePage(idx, idx + 1)}
                          className="p-1 rounded hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                          title="Move Right"
                        >
                          <ChevronRight className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Bottom Action Floating Bar */}
                <div className="sticky bottom-6 bg-white/95 backdrop-blur-xl border border-slate-200/90 rounded-2xl p-4 shadow-xl max-w-xl mx-auto flex items-center justify-between gap-4 z-30">
                  <div className="text-xs text-slate-600">
                    <span className="font-bold text-slate-900">{pages.length} Scanned Pages</span> ready to compile
                  </div>

                  <button
                    type="button"
                    disabled={isProcessing}
                    onClick={handleGeneratePDF}
                    className="bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs py-2.5 px-6 rounded-xl shadow-md shadow-blue-500/20 hover:shadow-lg transition-all cursor-pointer inline-flex items-center gap-2 disabled:opacity-50"
                  >
                    {isProcessing ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Creating PDF Document...</span>
                      </>
                    ) : (
                      <>
                        <Download className="w-4 h-4" />
                        <span>Convert to PDF</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default ScanToPDFToolPage;
