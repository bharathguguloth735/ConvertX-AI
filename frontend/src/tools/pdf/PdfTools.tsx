/**
 * PDF Tools — extracted from FileToolPage.tsx
 * Each PDF-specific tool lives here; the base FileToolPage component stays in ../FileToolPage.tsx
 */
import React, { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import FileToolPage from '../FileToolPage';
import RotatePreviewControls from '@/components/RotatePreviewControls';
import WatermarkPreviewControls, { WatermarkSettings } from '@/components/WatermarkPreviewControls';
import CropPreviewControls, { CropMargins } from '@/components/CropPreviewControls';
import PDFSplitStudio from './PDFSplitStudio';
import {
  PDFRemovePagesCanvas,
  parsePageSelectionInput,
  formatPageSelectionRanges,
} from './components';

// PDF Compress Tool with Target KB & Custom Converter
export const PDFCompressTool: React.FC = () => {
  // String state for custom input to allow free typing/backspacing without locking
  const [targetSizeInput, setTargetSizeInput] = useState<string>('200');
  const [targetUnit, setTargetUnit] = useState<'KB' | 'MB'>('KB');

  // Quick preset options
  const QUICK_PRESETS = [
    { value: 100, unit: 'KB' as const, label: '100 KB', desc: 'Govt & UPSC' },
    { value: 200, unit: 'KB' as const, label: '200 KB', desc: 'Job & Visa' },
    { value: 500, unit: 'KB' as const, label: '500 KB', desc: 'Email Standard' },
    { value: 1, unit: 'MB' as const, label: '1 MB', desc: 'High Quality' },
  ];

  // Handle unit toggle with mathematical conversion
  const handleUnitToggle = (newUnit: 'KB' | 'MB') => {
    if (newUnit === targetUnit) return;
    const currentNum = parseFloat(targetSizeInput);
    if (newUnit === 'MB') {
      if (!isNaN(currentNum) && currentNum > 0) {
        const inMb = Number((currentNum / 1024).toFixed(2));
        setTargetSizeInput(String(inMb > 0 ? inMb : 0.5));
      } else {
        setTargetSizeInput('1');
      }
    } else {
      if (!isNaN(currentNum) && currentNum > 0) {
        const inKb = Math.round(currentNum * 1024);
        setTargetSizeInput(String(Math.max(25, inKb)));
      } else {
        setTargetSizeInput('200');
      }
    }
    setTargetUnit(newUnit);
  };

  // Select a preset: updates the custom input directly
  const selectPreset = (value: number, unit: 'KB' | 'MB') => {
    setTargetUnit(unit);
    setTargetSizeInput(String(value));
  };

  // Compute effective target KB (bounded safely >= 25 KB)
  const effectiveTargetKb: number = (() => {
    const parsed = parseFloat(targetSizeInput);
    if (isNaN(parsed) || parsed <= 0) return 200;
    if (targetUnit === 'MB') {
      return Math.max(50, Math.round(parsed * 1024));
    }
    return Math.max(25, Math.round(parsed));
  })();

  // Compute fallback quality (30 - 85) based on effective target KB
  const effectiveQuality: number = (() => {
    if (effectiveTargetKb <= 120) return 35;
    if (effectiveTargetKb <= 250) return 50;
    if (effectiveTargetKb <= 500) return 65;
    if (effectiveTargetKb <= 1024) return 75;
    return 85;
  })();

  return (
    <FileToolPage
      title="PDF Compressor"
      description="Reduce PDF file size to exact target KB or MB with lossless text clarity"
      icon="🗜️"
      acceptedFormats={['pdf']}
      endpoint="/pdf/compress"
      maxSizeMB={50}
      buildFormData={(file) => {
        const fd = new FormData();
        fd.append('file', file);
        fd.append('quality', String(effectiveQuality));
        fd.append('target_kb', String(effectiveTargetKb));
        return fd;
      }}
      extraFields={
        <div className="space-y-4">
          {/* Header */}
          <div className="flex items-center justify-between pb-1 border-b border-slate-100">
            <span className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
              <span>Target File Size</span>
            </span>
            <span className="text-[11px] font-mono font-bold text-brand-600 bg-brand-50 px-2.5 py-0.5 rounded-lg border border-brand-200">
              Target: ≤ {effectiveTargetKb >= 1024 ? `${(effectiveTargetKb / 1024).toFixed(1)} MB` : `${effectiveTargetKb} KB`}
            </span>
          </div>

          {/* Quick Presets */}
          <div className="space-y-1.5">
            <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
              Quick Portal Presets
            </span>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {QUICK_PRESETS.map((p) => {
                const isSelected =
                  targetUnit === p.unit && parseFloat(targetSizeInput) === p.value;
                return (
                  <button
                    key={`${p.value}-${p.unit}`}
                    type="button"
                    onClick={() => selectPreset(p.value, p.unit)}
                    className={`p-2.5 rounded-xl border text-center transition-all cursor-pointer flex flex-col items-center justify-center ${
                      isSelected
                        ? 'bg-brand-50 border-brand-500 text-brand-700 ring-2 ring-brand-500/20 shadow-2xs'
                        : 'bg-white border-slate-200/90 text-slate-700 hover:border-slate-300 hover:bg-slate-50/60'
                    }`}
                  >
                    <span className="text-sm font-extrabold font-mono leading-tight">{p.label}</span>
                    <span className="text-[10px] text-slate-400 mt-0.5">{p.desc}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Custom Size Section (ALWAYS VISIBLE!) */}
          <div className="p-3.5 rounded-2xl bg-slate-50/90 border border-slate-200 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-800">
                Custom Target Size
              </span>
              <span className="text-[11px] text-slate-500">
                Type any exact limit
              </span>
            </div>

            {/* Input with KB / MB selector */}
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <input
                  id="pdf-custom-target-input"
                  type="text"
                  inputMode="decimal"
                  value={targetSizeInput}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (/^\d*\.?\d*$/.test(val)) {
                      setTargetSizeInput(val);
                    }
                  }}
                  onBlur={() => {
                    if (!targetSizeInput || parseFloat(targetSizeInput) <= 0) {
                      setTargetSizeInput(targetUnit === 'MB' ? '1' : '200');
                    }
                  }}
                  className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-sm font-mono font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500 shadow-2xs"
                  placeholder={targetUnit === 'MB' ? 'e.g. 1.5' : 'e.g. 150'}
                />
              </div>

              {/* Unit Switch Pills */}
              <div className="flex rounded-xl border border-slate-200 bg-white p-0.5 text-xs font-bold shadow-2xs">
                <button
                  type="button"
                  id="btn-unit-kb"
                  onClick={() => handleUnitToggle('KB')}
                  className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
                    targetUnit === 'KB' ? 'bg-brand-600 text-white shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  KB
                </button>
                <button
                  type="button"
                  id="btn-unit-mb"
                  onClick={() => handleUnitToggle('MB')}
                  className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
                    targetUnit === 'MB' ? 'bg-brand-600 text-white shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  MB
                </button>
              </div>
            </div>

            {/* Quick Adjustment Steppers */}
            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
              <span className="text-[11px] text-slate-500 font-medium mr-1">Adjust:</span>
              {(targetUnit === 'KB' ? [-50, -25, +25, +50] : [-1, -0.5, +0.5, +1]).map((delta) => (
                <button
                  key={delta}
                  type="button"
                  onClick={() => {
                    const curr = parseFloat(targetSizeInput) || (targetUnit === 'MB' ? 1 : 200);
                    if (targetUnit === 'MB') {
                      const updated = Math.max(0.1, Number((curr + delta).toFixed(1)));
                      setTargetSizeInput(String(updated));
                    } else {
                      const updated = Math.max(25, Math.round(curr + delta));
                      setTargetSizeInput(String(updated));
                    }
                  }}
                  className="px-2.5 py-0.5 text-[11px] font-mono font-semibold rounded-lg bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 hover:text-slate-900 transition-colors cursor-pointer shadow-2xs"
                >
                  {delta > 0 ? `+${delta}` : delta} {targetUnit}
                </button>
              ))}
            </div>

            {/* Helper message */}
            <p className="text-[11px] text-slate-500 leading-relaxed">
              {targetUnit === 'KB' && parseFloat(targetSizeInput) > 0 && parseFloat(targetSizeInput) < 25 ? (
                <span className="text-amber-600 font-medium">
                  ⚠️ Minimum recommended PDF size is ~25 KB. Values below 25 KB are safely protected to avoid corruption.
                </span>
              ) : (
                <span>We optimize images and compress objects so your PDF stays strictly under this limit.</span>
              )}
            </p>
          </div>
        </div>
      }
      resultRenderer={(result: unknown) => {
        const r = result as { original_size?: number; compressed_size?: number; reduction_percent?: number };
        return r.original_size ? (
          <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 mb-4 text-sm space-y-2">
            <div className="flex justify-between text-slate-600 font-mono text-xs">
              <span>Original: {(r.original_size / 1024 / 1024).toFixed(2)} MB ({(r.original_size / 1024).toFixed(0)} KB)</span>
              <span>Compressed: {((r.compressed_size ?? 0) / 1024).toFixed(0)} KB</span>
            </div>
            <div className="flex items-center justify-between pt-2 border-t border-slate-200">
              <span className="text-xs text-slate-500 font-medium">Space Saved</span>
              <span className="text-emerald-600 font-bold text-xs bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                ✓ Reduced by {r.reduction_percent}%
              </span>
            </div>
          </div>
        ) : null;
      }}
    />
  );
};

interface PasswordFieldProps {
  id: string;
  label: string;
  placeholder: string;
  value: string;
  onChange: (value: string) => void;
}

/** Password input with an inline show/hide visibility eye toggle. */
const PasswordFieldWithToggle: React.FC<PasswordFieldProps> = ({
  id,
  label,
  placeholder,
  value,
  onChange,
}) => {
  const [showPassword, setShowPassword] = useState(false);

  return (
    <div>
      <label
        htmlFor={id}
        className="block text-xs font-bold text-slate-700 dark:text-slate-200 uppercase tracking-wider mb-1.5"
      >
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          type={showPassword ? 'text' : 'password'}
          className="input w-full pr-11 font-medium text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-700"
          placeholder={placeholder}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          required
        />
        <button
          type="button"
          onClick={() => setShowPassword((prev) => !prev)}
          aria-label={showPassword ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`}
          aria-pressed={showPassword}
          title={showPassword ? 'Hide password' : 'Show password'}
          className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:text-slate-400 dark:hover:text-slate-200 p-1 rounded-md transition-colors cursor-pointer"
        >
          {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
        </button>
      </div>
    </div>
  );
};

// PDF Protect Tool
export const PDFProtectTool: React.FC = () => {
  const [password, setPassword] = useState('');
  return (
    <FileToolPage
      title="Protect PDF"
      description="Add a password to encrypt and secure your PDF"
      icon="🔒"
      acceptedFormats={['pdf']}
      endpoint="/pdf/protect"
      maxSizeMB={50}
      buildFormData={(file) => {
        const fd = new FormData();
        fd.append('file', file);
        fd.append('password', password);
        return fd;
      }}
      extraFields={
        <PasswordFieldWithToggle
          id="pdf-protect-password"
          label="Password"
          placeholder="Enter password..."
          value={password}
          onChange={setPassword}
        />
      }
    />
  );
};

// PDF Unlock Tool
export const PDFUnlockTool: React.FC = () => {
  const [password, setPassword] = useState('');
  return (
    <FileToolPage
      title="Unlock PDF"
      description="Remove password encryption from a PDF"
      icon="🔓"
      acceptedFormats={['pdf']}
      endpoint="/pdf/unlock"
      maxSizeMB={50}
      buildFormData={(file) => {
        const fd = new FormData();
        fd.append('file', file);
        fd.append('password', password);
        return fd;
      }}
      extraFields={
        <PasswordFieldWithToggle
          id="pdf-unlock-password"
          label="Original Password"
          placeholder="Enter original password..."
          value={password}
          onChange={setPassword}
        />
      }
    />
  );
};

// PDF Extract Pages Tool
export const PDFExtractPagesTool: React.FC = () => {
  const [pages, setPages] = useState('');
  return (
    <FileToolPage
      title="Extract PDF Pages"
      description="Extract specific pages from your PDF into a new document"
      icon="📄"
      acceptedFormats={['pdf']}
      endpoint="/pdf/extract-pages"
      maxSizeMB={50}
      buildFormData={(file) => {
        const fd = new FormData();
        fd.append('file', file);
        fd.append('pages', pages);
        return fd;
      }}
      extraFields={
        <div>
          <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">Pages to Extract</label>
          <input
            id="pdf-extract-pages"
            type="text"
            className="input w-full font-medium text-slate-900 bg-white border-slate-300"
            placeholder="e.g. 1, 3, 5-10"
            value={pages}
            onChange={e => setPages(e.target.value)}
            required
          />
        </div>
      }
    />
  );
};

// PDF Remove Pages Tool
export const PDFRemovePagesTool: React.FC = () => {
  const [pages, setPages] = useState('');
  const [totalPages, setTotalPages] = useState<number>(1);

  const selectedSet = parsePageSelectionInput(pages, totalPages);
  const remainingCount = Math.max(0, totalPages - selectedSet.size);

  const handleTogglePage = (pageNum: number) => {
    const next = new Set(selectedSet);
    if (next.has(pageNum)) {
      next.delete(pageNum);
    } else {
      next.add(pageNum);
    }
    setPages(formatPageSelectionRanges(next));
  };

  const selectPreset = (mode: 'odd' | 'even' | 'clear') => {
    if (mode === 'clear' || totalPages <= 1) {
      setPages('');
      return;
    }
    const next = new Set<number>();
    for (let p = 1; p <= totalPages; p++) {
      if (mode === 'odd' && p % 2 === 1) next.add(p);
      if (mode === 'even' && p % 2 === 0) next.add(p);
    }
    setPages(formatPageSelectionRanges(next));
  };

  return (
    <FileToolPage
      title="Remove PDF Pages"
      description="Delete unwanted pages visually or by page range from your PDF document"
      icon="🗑️"
      acceptedFormats={['pdf']}
      endpoint="/pdf/remove-pages"
      maxSizeMB={50}
      processButtonText="Remove Selected Pages"
      validateBeforeProcess={() => {
        if (totalPages <= 1) {
          return 'This PDF has only 1 page. At least 1 page must remain in a PDF — please upload a 2+ page document.';
        }
        if (selectedSet.size === 0) {
          return 'Please click pages on the left or enter page numbers to remove (e.g. 2, 4-6).';
        }
        if (selectedSet.size >= totalPages) {
          return `Cannot remove all ${totalPages} pages — keep at least 1 page unselected.`;
        }
        return null;
      }}
      buildFormData={(file) => {
        const fd = new FormData();
        fd.append('file', file);
        fd.append('pages', formatPageSelectionRanges(selectedSet) || pages.trim());
        return fd;
      }}
      canvasContent={({ file }) =>
        file ? (
          <PDFRemovePagesCanvas
            file={file}
            selectedPages={selectedSet}
            onTogglePage={handleTogglePage}
            onPageCountResolved={(count) => setTotalPages(count)}
          />
        ) : null
      }
      extraFields={
        <div className="space-y-3.5">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-bold text-slate-700 uppercase tracking-wider">
              Pages to Remove
            </span>
            <span className="font-mono text-[11px] font-bold px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 border border-slate-200">
              Keeping {remainingCount} of {totalPages} Page{totalPages === 1 ? '' : 's'}
            </span>
          </div>

          <input
            id="pdf-remove-pages"
            type="text"
            className="input w-full font-medium text-slate-900 bg-white border-slate-300"
            placeholder="e.g. 2, 4-6 (or click pages on the left)"
            value={pages}
            onChange={(e) => setPages(e.target.value)}
            required
          />

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              disabled={totalPages <= 1}
              onClick={() => selectPreset('odd')}
              className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[11px] font-semibold text-slate-700 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              Odd Pages
            </button>
            <button
              type="button"
              disabled={totalPages <= 1}
              onClick={() => selectPreset('even')}
              className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[11px] font-semibold text-slate-700 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              Even Pages
            </button>
            <button
              type="button"
              disabled={!pages}
              onClick={() => selectPreset('clear')}
              className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-red-50 hover:text-red-600 text-[11px] font-semibold text-slate-500 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              Clear Selection
            </button>
          </div>
        </div>
      }
      resultRenderer={(result: unknown) => {
        const r = result as {
          original_pages?: number;
          removed_count?: number;
          remaining_pages?: number;
        };
        if (typeof r.remaining_pages !== 'number') return null;
        return (
          <div className="grid grid-cols-3 gap-2 text-center text-xs bg-slate-50 border border-slate-200 rounded-2xl p-3">
            <div>
              <div className="text-[10px] font-bold uppercase text-slate-400">Original</div>
              <div className="font-black text-slate-900 mt-0.5 font-mono">
                {r.original_pages ?? '-'} Pages
              </div>
            </div>
            <div>
              <div className="text-[10px] font-bold uppercase text-red-500">Removed</div>
              <div className="font-black text-red-600 mt-0.5 font-mono">
                {r.removed_count ?? 0} Pages
              </div>
            </div>
            <div>
              <div className="text-[10px] font-bold uppercase text-emerald-600">Remaining</div>
              <div className="font-black text-emerald-700 mt-0.5 font-mono">
                {r.remaining_pages} Pages
              </div>
            </div>
          </div>
        );
      }}
    />
  );
};

// PDF Add Page Numbers Tool
export const PDFAddPageNumbersTool: React.FC = () => {
  const [position, setPosition] = useState('bottom-center');
  const [start, setStart] = useState(1);
  const [formatStyle, setFormatStyle] = useState<'number' | 'page_x' | 'page_x_of_y'>('number');

  const previewText = formatStyle === 'page_x_of_y' 
    ? `Page ${start} of 5` 
    : formatStyle === 'page_x' 
    ? `Page ${start}` 
    : `${start}`;

  return (
    <FileToolPage
      title="Add Page Numbers"
      description="Add customizable, high-contrast page numbers to your PDF documents or images (PNG, JPG, WebP)"
      icon="🔢"
      acceptedFormats={['pdf', 'jpg', 'jpeg', 'png', 'webp']}
      endpoint="/pdf/add-page-numbers"
      maxSizeMB={50}
      processButtonText="Add Page Numbers & Download"
      buildFormData={(file) => {
        const fd = new FormData();
        fd.append('file', file);
        fd.append('position', position);
        fd.append('start', String(start));
        fd.append('format_style', formatStyle);
        return fd;
      }}
      extraFields={
        <div className="space-y-4 bg-slate-50/90 p-5 rounded-xl border border-slate-200 text-left">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">Position</label>
              <select
                id="pdf-page-num-pos"
                className="select w-full bg-white text-slate-800 border-slate-300"
                value={position}
                onChange={e => setPosition(e.target.value)}
              >
                <option value="bottom-center">Bottom Center (Standard)</option>
                <option value="bottom-right">Bottom Right</option>
                <option value="bottom-left">Bottom Left</option>
                <option value="top-center">Top Center</option>
                <option value="top-right">Top Right</option>
                <option value="top-left">Top Left</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">Numbering Format</label>
              <select
                id="pdf-page-num-format"
                className="select w-full bg-white text-slate-800 border-slate-300"
                value={formatStyle}
                onChange={e => setFormatStyle(e.target.value as any)}
              >
                <option value="number">1, 2, 3... (Numbers Only)</option>
                <option value="page_x">Page 1, Page 2... (Prefix)</option>
                <option value="page_x_of_y">Page 1 of N... (With Total Pages)</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">Start Number</label>
              <input
                id="pdf-page-num-start"
                type="number"
                className="input w-full bg-white text-slate-800 border-slate-300"
                value={start}
                onChange={e => setStart(Math.max(1, Number(e.target.value)))}
                min={1}
              />
            </div>
            <div className="pt-1">
              <span className="text-xs font-semibold text-slate-600 block mb-1">Preview Style:</span>
              <span className="inline-flex items-center px-3 py-1.5 rounded-lg bg-indigo-50 border border-indigo-200 text-indigo-700 text-xs font-mono font-bold shadow-2xs">
                {previewText}
              </span>
            </div>
          </div>
        </div>
      }
    />
  );
};

// PDF Add Pages Tool (Insert blank pages, other PDFs, or images into an existing PDF or image document)
export const PDFAddPagesTool: React.FC = () => {
  const [sourceType, setSourceType] = useState<'blank' | 'pdf' | 'image'>('blank');
  const [position, setPosition] = useState<'end' | 'beginning' | 'after'>('end');
  const [targetPage, setTargetPage] = useState<number>(1);
  const [blankCount, setBlankCount] = useState<number>(1);
  const [blankSize, setBlankSize] = useState<'a4' | 'letter' | 'match'>('a4');
  const [additionalFiles, setAdditionalFiles] = useState<File[]>([]);
  const [pagesToInsert, setPagesToInsert] = useState<string>('');
  const [includePageNumbers, setIncludePageNumbers] = useState<boolean>(false);
  const [pageNumberPos, setPageNumberPos] = useState<string>('bottom-center');
  const [pageNumberFormat, setPageNumberFormat] = useState<string>('number');

  const handleAdditionalFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      setAdditionalFiles(Array.from(e.target.files));
    }
  };

  return (
    <FileToolPage
      title="Add Pages to PDF"
      description="Insert blank pages, other PDFs, or images (JPG, PNG, WebP) into an existing PDF or image with optional automatic page numbering"
      icon="➕"
      acceptedFormats={['pdf', 'jpg', 'jpeg', 'png', 'webp']}
      endpoint="/pdf/add-pages"
      maxSizeMB={100}
      processButtonText="Insert Pages & Download PDF"
      buildFormData={(file) => {
        const fd = new FormData();
        fd.append('file', file);
        fd.append('source_type', sourceType);
        fd.append('position', position);
        fd.append('target_page', String(targetPage));
        fd.append('blank_count', String(blankCount));
        fd.append('blank_size', blankSize);
        if (pagesToInsert.trim()) {
          fd.append('pages_to_insert', pagesToInsert.trim());
        }
        if (additionalFiles.length > 0) {
          additionalFiles.forEach((f) => {
            fd.append('add_files', f);
          });
        }
        fd.append('add_page_numbers', String(includePageNumbers));
        if (includePageNumbers) {
          fd.append('page_number_position', pageNumberPos);
          fd.append('page_number_format', pageNumberFormat);
        }
        return fd;
      }}
      extraFields={
        <div className="space-y-5 bg-slate-50/90 p-5 rounded-xl border border-slate-200 text-left">
          {/* Source Type Selector */}
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-2">
              What kind of page(s) do you want to add?
            </label>
            <div className="grid grid-cols-3 gap-2 sm:gap-3">
              <button
                type="button"
                onClick={() => { setSourceType('blank'); setAdditionalFiles([]); }}
                className={`flex flex-col items-center justify-center p-3 rounded-xl border text-xs font-semibold transition-all cursor-pointer ${
                  sourceType === 'blank'
                    ? 'bg-indigo-50 border-indigo-500 text-indigo-950 shadow-xs ring-2 ring-indigo-500/20'
                    : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300'
                }`}
              >
                <span className="text-xl mb-1">📄</span>
                <span>Blank Page(s)</span>
              </button>
              <button
                type="button"
                onClick={() => { setSourceType('pdf'); setAdditionalFiles([]); }}
                className={`flex flex-col items-center justify-center p-3 rounded-xl border text-xs font-semibold transition-all cursor-pointer ${
                  sourceType === 'pdf'
                    ? 'bg-indigo-50 border-indigo-500 text-indigo-950 shadow-xs ring-2 ring-indigo-500/20'
                    : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300'
                }`}
              >
                <span className="text-xl mb-1">📑</span>
                <span>Another PDF</span>
              </button>
              <button
                type="button"
                onClick={() => { setSourceType('image'); setAdditionalFiles([]); }}
                className={`flex flex-col items-center justify-center p-3 rounded-xl border text-xs font-semibold transition-all cursor-pointer ${
                  sourceType === 'image'
                    ? 'bg-indigo-50 border-indigo-500 text-indigo-950 shadow-xs ring-2 ring-indigo-500/20'
                    : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300'
                }`}
              >
                <span className="text-xl mb-1">🖼️</span>
                <span>Images (JPG/PNG/WebP)</span>
              </button>
            </div>
          </div>

          {/* Blank Page Configuration */}
          {sourceType === 'blank' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 rounded-xl bg-white border border-slate-200/90 shadow-2xs">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Number of Blank Pages
                </label>
                <input
                  type="number"
                  min={1}
                  max={50}
                  value={blankCount}
                  onChange={(e) => setBlankCount(Math.max(1, Math.min(50, Number(e.target.value))))}
                  className="input w-full bg-slate-50 border-slate-300"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Page Dimensions
                </label>
                <select
                  value={blankSize}
                  onChange={(e) => setBlankSize(e.target.value as any)}
                  className="select w-full bg-slate-50 border-slate-300"
                >
                  <option value="a4">Standard A4 (595 × 842 pt)</option>
                  <option value="letter">US Letter (612 × 792 pt)</option>
                  <option value="match">Match Document First Page</option>
                </select>
              </div>
            </div>
          )}

          {/* Secondary PDF Configuration */}
          {sourceType === 'pdf' && (
            <div className="p-4 rounded-xl bg-white border border-slate-200/90 space-y-3 shadow-2xs">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Select Secondary PDF File to Insert
                </label>
                <input
                  type="file"
                  accept=".pdf,application/pdf"
                  onChange={handleAdditionalFileChange}
                  className="block w-full text-xs text-slate-600 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-indigo-50 file:text-indigo-700 hover:file:bg-indigo-100 cursor-pointer"
                />
                {additionalFiles.length > 0 && (
                  <p className="text-xs text-emerald-600 mt-1.5 font-medium">
                    ✓ Selected: {additionalFiles[0].name} ({(additionalFiles[0].size / 1024).toFixed(1)} KB)
                  </p>
                )}
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Pages to Insert (optional)
                </label>
                <input
                  type="text"
                  placeholder="e.g. 1-3, 5 (leave blank for all pages)"
                  value={pagesToInsert}
                  onChange={(e) => setPagesToInsert(e.target.value)}
                  className="input w-full text-xs bg-slate-50 border-slate-300"
                />
              </div>
            </div>
          )}

          {/* Images Configuration */}
          {sourceType === 'image' && (
            <div className="p-4 rounded-xl bg-white border border-slate-200/90 space-y-2 shadow-2xs">
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Select Image(s) to Convert & Insert (JPG, PNG, WebP)
              </label>
              <input
                type="file"
                multiple
                accept="image/jpeg,image/png,image/webp,image/bmp,image/tiff"
                onChange={handleAdditionalFileChange}
                className="block w-full text-xs text-slate-600 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-indigo-50 file:text-indigo-700 hover:file:bg-indigo-100 cursor-pointer"
              />
              {additionalFiles.length > 0 && (
                <div className="mt-2 text-xs text-emerald-600 font-medium space-y-1">
                  <p>✓ {additionalFiles.length} image(s) selected:</p>
                  <ul className="text-slate-600 list-disc list-inside">
                    {additionalFiles.map((f, i) => (
                      <li key={i} className="truncate">{f.name} ({(f.size / 1024).toFixed(1)} KB)</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          {/* Insertion Position */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Where to Insert New Page(s)?
              </label>
              <select
                value={position}
                onChange={(e) => setPosition(e.target.value as any)}
                className="select w-full bg-white border-slate-300 text-slate-800"
              >
                <option value="end">At the End of Document</option>
                <option value="beginning">At the Beginning (Before Page 1)</option>
                <option value="after">After a Specific Page...</option>
              </select>
            </div>
            {position === 'after' && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Insert After Page Number
                </label>
                <input
                  type="number"
                  min={1}
                  value={targetPage}
                  onChange={(e) => setTargetPage(Math.max(1, Number(e.target.value)))}
                  className="input w-full bg-white border-slate-300 text-slate-800"
                />
              </div>
            )}
          </div>

          {/* Numbering option */}
          <div className="pt-3 border-t border-slate-200">
            <label className="flex items-center gap-2.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={includePageNumbers}
                onChange={(e) => setIncludePageNumbers(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
              />
              <span className="text-xs font-bold text-slate-800">
                Automatically add page numbers across all pages in document
              </span>
            </label>
            {includePageNumbers && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-3 p-3.5 rounded-xl bg-white border border-slate-200 shadow-2xs">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Number Position</label>
                  <select
                    value={pageNumberPos}
                    onChange={(e) => setPageNumberPos(e.target.value)}
                    className="select w-full text-xs bg-slate-50 border-slate-300 text-slate-800"
                  >
                    <option value="bottom-center">Bottom Center (Standard)</option>
                    <option value="bottom-right">Bottom Right</option>
                    <option value="bottom-left">Bottom Left</option>
                    <option value="top-center">Top Center</option>
                    <option value="top-right">Top Right</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Numbering Format</label>
                  <select
                    value={pageNumberFormat}
                    onChange={(e) => setPageNumberFormat(e.target.value)}
                    className="select w-full text-xs bg-slate-50 border-slate-300 text-slate-800"
                  >
                    <option value="number">1, 2, 3... (Numbers Only)</option>
                    <option value="page_x">Page 1, Page 2... (Prefix)</option>
                    <option value="page_x_of_y">Page 1 of N... (With Total Pages)</option>
                  </select>
                </div>
              </div>
            )}
          </div>
        </div>
      }
      resultRenderer={(result: unknown) => {
        const r = result as { pages?: number; filename?: string; size?: number };
        return (
          <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 mb-4 text-sm text-slate-700">
            <div className="flex items-center gap-2 text-emerald-600 font-bold mb-2">
              <span>✓ Pages added successfully!</span>
            </div>
            <div className="flex justify-between text-xs text-slate-500">
              <span>Total Pages in Document:</span>
              <span className="font-semibold text-slate-800">{r.pages ?? 'Updated'}</span>
            </div>
            {r.size && (
              <div className="flex justify-between text-xs text-slate-500 mt-1">
                <span>File Size:</span>
                <span className="font-semibold text-slate-800">{(r.size / 1024).toFixed(1)} KB</span>
              </div>
            )}
          </div>
        );
      }}
    />
  );
};

// PDF Split Tool — Advanced Interactive Studio
export const PDFSplitTool: React.FC = () => {
  return <PDFSplitStudio />;
};


// PDF Rotate Tool
export const PDFRotateTool: React.FC = () => {
  const [angle, setAngle] = useState(90);
  return (
    <FileToolPage
      title="Rotate PDF & Documents"
      description="Rotate your PDF pages or uploaded photos with live visual preview"
      icon="🔄"
      acceptedFormats={['pdf', 'png', 'jpg', 'jpeg', 'webp']}
      endpoint="/pdf/rotate"
      maxSizeMB={50}
      processButtonText="Rotate Document"
      buildFormData={(file) => {
        const fd = new FormData();
        fd.append('file', file);
        fd.append('angle', String(angle));
        return fd;
      }}
      canvasContent={({ file }) => (
        <RotatePreviewControls
          file={file}
          angle={angle}
          setAngle={setAngle}
          isPdf={!file || file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')}
          onlyPreview
        />
      )}
      extraFields={
        <RotatePreviewControls
          file={null}
          angle={angle}
          setAngle={setAngle}
          onlyControls
        />
      }
    />
  );
};

// PDF Watermark Tool
export const PDFWatermarkTool: React.FC = () => {
  const [settings, setSettings] = useState<WatermarkSettings>({
    text: 'WATERMARK',
    mode: 'continuous',
    fontSize: 32,
    fontColor: '#64748b',
    opacity: 35,
    rotation: 45,
    hSpacing: 50,
    vSpacing: 50,
    layer: 'background',
  });

  const handleSettingChange = (key: keyof WatermarkSettings, value: any) => {
    setSettings((prev) => ({ ...prev, [key]: value }));
  };

  return (
    <FileToolPage
      title="PDF Watermark"
      description="Add a continuous background or custom diagonal text watermark across every PDF page"
      icon="💧"
      acceptedFormats={['pdf', 'png', 'jpg', 'jpeg', 'webp']}
      endpoint="/pdf/watermark"
      maxSizeMB={50}
      previewType="none"
      buildFormData={(file) => {
        const fd = new FormData();
        fd.append('file', file);
        fd.append('text', settings.text);
        fd.append('mode', settings.mode);
        fd.append('font_size', String(settings.fontSize));
        fd.append('font_color', settings.fontColor);
        fd.append('opacity', String(settings.opacity / 100));
        fd.append('rotation', String(settings.rotation));
        fd.append('h_spacing', String(settings.hSpacing));
        fd.append('v_spacing', String(settings.vSpacing));
        fd.append('layer', settings.layer);
        return fd;
      }}
      canvasContent={({ file }) => (
        <WatermarkPreviewControls
          file={file}
          settings={settings}
          onChange={handleSettingChange}
          onlyPreview
        />
      )}
      extraFields={
        <WatermarkPreviewControls
          file={null}
          settings={settings}
          onChange={handleSettingChange}
          onlyControls
        />
      }
    />
  );
};

// PDF Repair Tool
export const PDFRepairTool: React.FC = () => (
  <FileToolPage
    title="Repair PDF"
    description="Analyze and recover damaged, broken, or corrupted PDF documents"
    icon="🔧"
    acceptedFormats={['pdf']}
    endpoint="/pdf/repair"
    maxSizeMB={50}
    buildFormData={(file) => {
      const fd = new FormData();
      fd.append('file', file);
      return fd;
    }}
  />
);

// PDF Crop Tool
export const PDFCropTool: React.FC = () => {
  const [margins, setMargins] = useState<CropMargins>({
    uniform: true,
    globalMargin: 36,
    top: 36,
    bottom: 36,
    left: 36,
    right: 36,
  });

  const [pageSize, setPageSize] = useState<{ width: number; height: number }>({ width: 595, height: 842 });

  return (
    <FileToolPage
      title="Crop PDF & Photos"
      description="Trim outer margins, borders, and whitespace with live visual document & photo preview"
      icon="✂️"
      acceptedFormats={['pdf', 'png', 'jpg', 'jpeg', 'webp']}
      endpoint="/pdf/crop"
      maxSizeMB={50}
      previewType="none"
      buildFormData={(file) => {
        const fd = new FormData();
        fd.append('file', file);
        fd.append('margin', String(margins.globalMargin));
        if (!margins.uniform) {
          fd.append('top', String(margins.top));
          fd.append('bottom', String(margins.bottom));
          fd.append('left', String(margins.left));
          fd.append('right', String(margins.right));
        } else {
          fd.append('top', String(margins.globalMargin));
          fd.append('bottom', String(margins.globalMargin));
          fd.append('left', String(margins.globalMargin));
          fd.append('right', String(margins.globalMargin));
        }
        if (margins.enableTargetSize && margins.targetSizeInput) {
          const val = parseFloat(margins.targetSizeInput);
          if (!isNaN(val) && val > 0) {
            const kb = margins.targetUnit === 'MB' ? Math.round(val * 1024) : Math.round(val);
            fd.append('target_kb', String(Math.max(25, kb)));
          }
        }
        return fd;
      }}
      canvasContent={({ file }) => (
        <CropPreviewControls
          file={file}
          margins={margins}
          onChange={setMargins}
          pageSize={pageSize}
          onPageSizeChange={setPageSize}
          onlyPreview
        />
      )}
      extraFields={({ file }: { file: File | null }) => (
        <CropPreviewControls
          file={file}
          margins={margins}
          onChange={setMargins}
          pageSize={pageSize}
          onPageSizeChange={setPageSize}
          onlyControls
        />
      )}
    />
  );
};

// PDF Convert Tool
export const PDFConvertTool: React.FC<{ operation: string }> = ({ operation }) => {
  const opLabels: Record<string, { title: string; desc: string; icon: string }> = {
    jpg_to_pdf: { title: 'JPG to PDF', desc: 'Convert JPG, PNG and image files to high-quality PDF documents', icon: '🖼️' },
    word_to_pdf: { title: 'WORD to PDF', desc: 'Convert Word documents (DOCX, DOC) to PDF format', icon: '📝' },
    docx_to_pdf: { title: 'WORD to PDF', desc: 'Convert Word documents (DOCX, DOC) to PDF format', icon: '📝' },
    powerpoint_to_pdf: { title: 'POWERPOINT to PDF', desc: 'Convert PowerPoint slides (PPTX, PPT) to PDF format', icon: '📊' },
    pptx_to_pdf: { title: 'POWERPOINT to PDF', desc: 'Convert PowerPoint slides (PPTX, PPT) to PDF format', icon: '📊' },
    excel_to_pdf: { title: 'EXCEL to PDF', desc: 'Convert Excel spreadsheets (XLSX, XLS) to PDF format', icon: '📈' },
    xlsx_to_pdf: { title: 'EXCEL to PDF', desc: 'Convert Excel spreadsheets (XLSX, XLS) to PDF format', icon: '📈' },
    html_to_pdf: { title: 'HTML to PDF', desc: 'Convert web pages and HTML files to standard PDF documents', icon: '🌐' },
    pdf_to_jpg: { title: 'PDF to JPG', desc: 'Extract PDF pages into crystal-clear JPG image files', icon: '🖼️' },
    to_jpg: { title: 'PDF to JPG', desc: 'Extract PDF pages into crystal-clear JPG image files', icon: '🖼️' },
    pdf_to_word: { title: 'PDF to WORD', desc: 'Convert PDF documents into editable Word (DOCX) files', icon: '📄' },
    to_docx: { title: 'PDF to WORD', desc: 'Convert PDF documents into editable Word (DOCX) files', icon: '📄' },
    pdf_to_powerpoint: { title: 'PDF to POWERPOINT', desc: 'Convert PDF files into PowerPoint (PPTX) presentations', icon: '📊' },
    to_pptx: { title: 'PDF to POWERPOINT', desc: 'Convert PDF files into PowerPoint (PPTX) presentations', icon: '📊' },
    pdf_to_excel: { title: 'PDF to EXCEL', desc: 'Extract tables and spreadsheet data from PDF into Excel (XLSX)', icon: '📈' },
    to_xlsx: { title: 'PDF to EXCEL', desc: 'Extract tables and spreadsheet data from PDF into Excel (XLSX)', icon: '📈' },
    pdf_to_pdfa: { title: 'PDF to PDF/A', desc: 'Convert PDF to ISO-standardized PDF/A for long-term archiving', icon: '📑' },
    to_pdfa: { title: 'PDF to PDF/A', desc: 'Convert PDF to ISO-standardized PDF/A for long-term archiving', icon: '📑' },
    to_txt: { title: 'PDF to Text', desc: 'Extract plain text from PDF', icon: '📝' },
    to_md: { title: 'PDF to Markdown', desc: 'Convert PDF content into clean Markdown text', icon: '📋' },
    // DOCX Conversion Options (Image Formats, Document Formats, Web & Code Formats)
    word_to_txt: { title: 'WORD to TXT', desc: 'Extract clean plain text from Word documents (DOCX, DOC)', icon: '📋' },
    docx_to_txt: { title: 'WORD to TXT', desc: 'Extract clean plain text from Word documents (DOCX, DOC)', icon: '📋' },
    word_to_md: { title: 'WORD to Markdown', desc: 'Convert Word documents to clean formatted Markdown (.md)', icon: '📝' },
    docx_to_md: { title: 'WORD to Markdown', desc: 'Convert Word documents to clean formatted Markdown (.md)', icon: '📝' },
    word_to_html: { title: 'WORD to HTML', desc: 'Convert Word documents into web-ready styled HTML5 (.html)', icon: '🌐' },
    docx_to_html: { title: 'WORD to HTML', desc: 'Convert Word documents into web-ready styled HTML5 (.html)', icon: '🌐' },
    word_to_xml: { title: 'WORD to XML', desc: 'Extract clean structured XML markup from Word documents', icon: '🗂️' },
    docx_to_xml: { title: 'WORD to XML', desc: 'Extract clean structured XML markup from Word documents', icon: '🗂️' },
    word_to_rtf: { title: 'WORD to RTF', desc: 'Convert Word documents into Rich Text Format (.rtf)', icon: '📑' },
    docx_to_rtf: { title: 'WORD to RTF', desc: 'Convert Word documents into Rich Text Format (.rtf)', icon: '📑' },
    word_to_odt: { title: 'WORD to ODT', desc: 'Convert Word documents into OpenDocument Text (.odt)', icon: '📄' },
    docx_to_odt: { title: 'WORD to ODT', desc: 'Convert Word documents into OpenDocument Text (.odt)', icon: '📄' },
    word_to_jpg: { title: 'WORD to JPG', desc: 'Convert Word document pages into high-resolution JPG images', icon: '🖼️' },
    docx_to_jpg: { title: 'WORD to JPG', desc: 'Convert Word document pages into high-resolution JPG images', icon: '🖼️' },
    word_to_png: { title: 'WORD to PNG', desc: 'Convert Word document pages into lossless transparent PNG images', icon: '🖼️' },
    docx_to_png: { title: 'WORD to PNG', desc: 'Convert Word document pages into lossless transparent PNG images', icon: '🖼️' },
    word_to_tiff: { title: 'WORD to TIFF', desc: 'Convert Word documents into high-resolution TIFF images', icon: '🖨️' },
    docx_to_tiff: { title: 'WORD to TIFF', desc: 'Convert Word documents into high-resolution TIFF images', icon: '🖨️' },
    word_to_svg: { title: 'WORD to SVG', desc: 'Convert Word document pages into scalable vector graphics (SVG)', icon: '📐' },
    docx_to_svg: { title: 'WORD to SVG', desc: 'Convert Word document pages into scalable vector graphics (SVG)', icon: '📐' },
  };

  const getAcceptedFormats = (op: string): string[] => {
    if (op === 'jpg_to_pdf') return ['jpg', 'jpeg', 'png', 'webp', 'bmp', 'tiff'];
    if (op === 'docx_to_pdf' || op === 'word_to_pdf' || op.startsWith('word_to_') || op.startsWith('docx_to_')) return ['docx', 'doc'];
    if (op === 'pptx_to_pdf' || op === 'powerpoint_to_pdf') return ['pptx', 'ppt'];
    if (op === 'xlsx_to_pdf' || op === 'excel_to_pdf') return ['xlsx', 'xls'];
    if (op === 'html_to_pdf') return ['html', 'htm'];
    return ['pdf'];
  };

  const getButtonText = (op: string): string => {
    if (op.endsWith('_to_pdf')) return 'Convert to PDF';
    if (op === 'pdf_to_jpg' || op === 'to_jpg') return 'Convert PDF to JPG';
    if (op === 'pdf_to_word' || op === 'to_docx') return 'Convert PDF to Word';
    if (op === 'pdf_to_powerpoint' || op === 'to_pptx') return 'Convert PDF to PowerPoint';
    if (op === 'pdf_to_excel' || op === 'to_xlsx') return 'Convert PDF to Excel';
    if (op === 'pdf_to_pdfa' || op === 'to_pdfa') return 'Convert PDF to PDF/A';
    if (op === 'to_md' || op === 'pdf_to_md') return 'Convert PDF to Markdown';
    if (op === 'to_txt' || op === 'pdf_to_txt') return 'Convert PDF to Text';
    if (op === 'word_to_md' || op === 'docx_to_md') return 'Convert Word to Markdown';
    if (op === 'word_to_txt' || op === 'docx_to_txt') return 'Convert Word to Text';
    if (op.endsWith('_to_html')) return 'Convert Word to HTML';
    if (op.endsWith('_to_xml')) return 'Extract XML';
    if (op.endsWith('_to_rtf')) return 'Convert Word to RTF';
    if (op.endsWith('_to_odt')) return 'Convert Word to ODT';
    if (op.endsWith('_to_jpg')) return 'Convert Word to JPG';
    if (op.endsWith('_to_png')) return 'Convert Word to PNG';
    if (op.endsWith('_to_tiff')) return 'Convert Word to TIFF';
    if (op.endsWith('_to_svg')) return 'Convert Word to SVG';
    return 'Convert Document';
  };

  const getOutputExtension = (op: string): string => {
    if (op === 'to_txt' || op === 'pdf_to_txt' || op === 'word_to_txt' || op === 'docx_to_txt') return 'txt';
    if (op === 'to_md' || op === 'pdf_to_md' || op === 'word_to_md' || op === 'docx_to_md') return 'md';
    if (op === 'to_docx' || op === 'pdf_to_word') return 'docx';
    if (op === 'to_pptx' || op === 'pdf_to_powerpoint') return 'pptx';
    if (op === 'to_xlsx' || op === 'pdf_to_excel') return 'xlsx';
    if (op === 'to_jpg' || op === 'pdf_to_jpg' || op === 'word_to_jpg' || op === 'docx_to_jpg') return 'jpg';
    if (op === 'to_png' || op === 'word_to_png' || op === 'docx_to_png') return 'png';
    if (op === 'to_html' || op === 'word_to_html' || op === 'docx_to_html') return 'html';
    if (op === 'word_to_xml' || op === 'docx_to_xml') return 'xml';
    if (op === 'word_to_rtf' || op === 'docx_to_rtf') return 'rtf';
    if (op === 'word_to_odt' || op === 'docx_to_odt') return 'odt';
    if (op === 'word_to_tiff' || op === 'docx_to_tiff') return 'tiff';
    if (op === 'word_to_svg' || op === 'docx_to_svg') return 'svg';
    return 'pdf';
  };

  const info = opLabels[operation] || { title: 'Convert PDF', desc: 'Convert your file to or from PDF format', icon: '📄' };

  return (
    <FileToolPage
      key={operation}
      title={info.title}
      description={info.desc}
      icon={info.icon}
      acceptedFormats={getAcceptedFormats(operation)}
      endpoint="/pdf/convert"
      outputExtension={getOutputExtension(operation)}
      maxSizeMB={50}
      processButtonText={getButtonText(operation)}
      buildFormData={(file) => {
        const fd = new FormData();
        fd.append('file', file);
        fd.append('operation', operation);
        return fd;
      }}
    />
  );
};

