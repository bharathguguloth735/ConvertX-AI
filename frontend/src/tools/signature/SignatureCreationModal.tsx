import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { PenTool, Type, Upload, X } from 'lucide-react';

interface SignatureCreationModalProps {
  isOpen: boolean;
  onClose: () => void;
  sigMode: 'draw' | 'type' | 'upload';
  setSigMode: (mode: 'draw' | 'type' | 'upload') => void;
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  startDrawing: (e: React.MouseEvent<HTMLCanvasElement>) => void;
  draw: (e: React.MouseEvent<HTMLCanvasElement>) => void;
  stopDrawing: () => void;
  startDrawingTouch: (e: React.TouchEvent<HTMLCanvasElement>) => void;
  drawTouch: (e: React.TouchEvent<HTMLCanvasElement>) => void;
  clearCanvas: () => void;
  inkColor: string;
  setInkColor: (color: string) => void;
  strokeWidth: number;
  setStrokeWidth: (width: number) => void;
  typedName: string;
  setTypedName: (name: string) => void;
  typedFont: 'cursive' | 'dancing' | 'calligraphy' | 'handwriting';
  setTypedFont: (font: 'cursive' | 'dancing' | 'calligraphy' | 'handwriting') => void;
  uploadedSigUrl: string | null;
  setUploadedSigUrl: (url: string | null) => void;
  handlePlaceSignature: () => void;
}

export const SignatureCreationModal: React.FC<SignatureCreationModalProps> = ({
  isOpen,
  onClose,
  sigMode,
  setSigMode,
  canvasRef,
  startDrawing,
  draw,
  stopDrawing,
  startDrawingTouch,
  drawTouch,
  clearCanvas,
  inkColor,
  setInkColor,
  strokeWidth,
  setStrokeWidth,
  typedName,
  setTypedName,
  typedFont,
  setTypedFont,
  uploadedSigUrl,
  setUploadedSigUrl,
  handlePlaceSignature,
}) => {
  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 bg-slate-900/60 backdrop-blur-xs">
          <motion.div
            initial={{ scale: 0.95, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.95, opacity: 0 }}
            className="bg-white rounded-2xl sm:rounded-3xl shadow-2xl border border-slate-200 max-w-lg w-full max-h-[92vh] flex flex-col overflow-hidden"
          >
            <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-b border-slate-100 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center font-bold">
                  <PenTool className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Add Signature</h3>
                  <p className="text-[11px] text-slate-500">Create your realistic legal digital signature</p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="p-1.5 rounded-xl hover:bg-slate-100 text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Mode Tabs */}
            <div className="px-4 sm:px-6 pt-3 sm:pt-4 flex flex-wrap gap-2 shrink-0">
              {[
                { id: 'draw' as const, label: 'Draw with Pen', icon: PenTool },
                { id: 'type' as const, label: 'Type in Script', icon: Type },
                { id: 'upload' as const, label: 'Upload Image', icon: Upload },
              ].map((tab) => {
                const Icon = tab.icon;
                const isActive = sigMode === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setSigMode(tab.id)}
                    className={`flex-1 min-w-[100px] py-2 px-2.5 sm:px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                      isActive
                        ? 'bg-slate-900 text-white shadow-xs'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span className="whitespace-nowrap">{tab.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Modal Content */}
            <div className="p-4 sm:p-6 space-y-4 overflow-y-auto flex-1">
              {sigMode === 'draw' && (
                <div className="space-y-3">
                  <div className="relative border-2 border-dashed border-slate-300 rounded-2xl bg-slate-50/60 overflow-hidden">
                    <canvas
                      ref={canvasRef}
                      width={460}
                      height={160}
                      onMouseDown={startDrawing}
                      onMouseMove={draw}
                      onMouseUp={stopDrawing}
                      onMouseLeave={stopDrawing}
                      onTouchStart={startDrawingTouch}
                      onTouchMove={drawTouch}
                      onTouchEnd={stopDrawing}
                      className="w-full h-40 cursor-crosshair touch-none"
                    />
                    <button
                      type="button"
                      onClick={clearCanvas}
                      className="absolute bottom-2 right-2 px-2.5 py-1 text-[11px] font-bold text-slate-500 hover:text-rose-600 bg-white/90 rounded-lg border border-slate-200 shadow-2xs"
                    >
                      Clear
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs pt-1">
                    <div className="flex items-center gap-2">
                      <span className="text-slate-500 font-semibold">Ink Color:</span>
                      {[
                        { color: '#0f172a', label: 'Black' },
                        { color: '#1e3a8a', label: 'Executive Blue' },
                        { color: '#0f2b5c', label: 'Navy' },
                      ].map((ink) => (
                        <button
                          key={ink.color}
                          type="button"
                          onClick={() => setInkColor(ink.color)}
                          style={{ backgroundColor: ink.color }}
                          className={`w-5 h-5 rounded-full border ${
                            inkColor === ink.color
                              ? 'ring-2 ring-brand-500 ring-offset-1 scale-110'
                              : 'border-slate-300'
                          }`}
                          title={ink.label}
                        />
                      ))}
                    </div>

                    <div className="flex items-center gap-1.5">
                      <span className="text-slate-500 font-semibold">Stroke:</span>
                      {[
                        { w: 1.5, label: 'Fine' },
                        { w: 2.5, label: 'Medium' },
                        { w: 4.0, label: 'Bold' },
                      ].map((sw) => (
                        <button
                          key={sw.label}
                          type="button"
                          onClick={() => setStrokeWidth(sw.w)}
                          className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                            strokeWidth === sw.w
                              ? 'bg-slate-900 text-white'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {sw.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {sigMode === 'type' && (
                <div className="space-y-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                      Your Full Name
                    </label>
                    <input
                      type="text"
                      value={typedName}
                      onChange={(e) => setTypedName(e.target.value)}
                      placeholder="e.g. John Doe"
                      className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3.5 py-2 text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <span className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                      Choose Calligraphy Style
                    </span>
                    <div className="grid grid-cols-2 gap-2">
                      {[
                        { id: 'cursive' as const, label: 'Classic Script', font: 'Brush Script MT, cursive' },
                        { id: 'dancing' as const, label: 'Modern Cursive', font: 'cursive' },
                        { id: 'calligraphy' as const, label: 'Elegant Formal', font: 'serif' },
                        { id: 'handwriting' as const, label: 'Natural Handwriting', font: 'cursive' },
                      ].map((fontItem) => {
                        const isSel = typedFont === fontItem.id;
                        return (
                          <button
                            key={fontItem.id}
                            type="button"
                            onClick={() => setTypedFont(fontItem.id)}
                            className={`p-3 rounded-2xl border text-left transition ${
                              isSel
                                ? 'border-brand-600 bg-brand-50 ring-2 ring-brand-500/20'
                                : 'border-slate-200 hover:border-slate-300 bg-white'
                            }`}
                          >
                            <div className="text-[10px] font-bold text-slate-400 mb-1">
                              {fontItem.label}
                            </div>
                            <div
                              style={{
                                fontFamily: fontItem.font,
                                color: inkColor,
                                fontStyle: 'italic',
                              }}
                              className="text-xl font-bold truncate"
                            >
                              {typedName || 'Signature'}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {sigMode === 'upload' && (
                <div className="space-y-3">
                  <label className="border-2 border-dashed border-slate-300 hover:border-brand-500 rounded-2xl p-6 text-center cursor-pointer flex flex-col items-center justify-center transition bg-slate-50/60 block">
                    <Upload className="w-8 h-8 text-slate-400 mb-2" />
                    <span className="text-xs font-bold text-slate-800">
                      Upload Signature or Stamp Image
                    </span>
                    <span className="text-[11px] text-slate-400 mt-0.5">
                      PNG with transparent background recommended
                    </span>
                    <input
                      type="file"
                      accept="image/png, image/jpeg, image/webp"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (!f) return;
                        const reader = new FileReader();
                        reader.onload = (re) => {
                          if (typeof re.target?.result === 'string') {
                            setUploadedSigUrl(re.target.result);
                          }
                        };
                        reader.readAsDataURL(f);
                      }}
                    />
                  </label>

                  {uploadedSigUrl && (
                    <div className="p-3 bg-slate-100 rounded-xl flex items-center justify-between border border-slate-200">
                      <img
                        src={uploadedSigUrl}
                        alt="Signature Preview"
                        className="h-10 object-contain max-w-[200px]"
                      />
                      <button
                        type="button"
                        onClick={() => setUploadedSigUrl(null)}
                        className="text-xs text-rose-600 hover:underline font-bold"
                      >
                        Remove
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="px-6 py-4 bg-slate-50 border-t border-slate-100 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-200/80 transition"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handlePlaceSignature}
                className="px-5 py-2 rounded-xl text-xs font-bold bg-brand-600 hover:bg-brand-700 text-white shadow-md shadow-brand-500/20 transition cursor-pointer"
              >
                Place Signature on Document
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
