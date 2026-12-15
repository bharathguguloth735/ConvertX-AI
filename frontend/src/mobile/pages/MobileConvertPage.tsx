import React, { useState, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  UploadCloud, FileText, X, ArrowRightLeft, ShieldCheck,
  ChevronDown, Check, Plus
} from 'lucide-react';
import { MobileLayout } from '../components/MobileLayout';
import { MobileProcessingScreen, MobileSuccessScreen, MobileErrorScreen } from './MobileStatusScreens';
import apiClient from '@/api/client';
import { getDownloadUrlWithToken } from '@/utils/downloadHelper';

interface SelectedFile {
  id: string;
  name: string;
  size: string;
  file?: File;
  isDemo?: boolean;
}

const formatOptions = [
  { id: 'to_docx', label: 'Word Document (.docx)', ext: 'DOCX', icon: '📄' },
  { id: 'to_txt', label: 'Plain Text (.txt)', ext: 'TXT', icon: '📝' },
  { id: 'to_md', label: 'Markdown (.md)', ext: 'MD', icon: '📋' },
  { id: 'to_xlsx', label: 'Excel Spreadsheet (.xlsx)', ext: 'XLSX', icon: '📈' },
  { id: 'to_pptx', label: 'PowerPoint Slide (.pptx)', ext: 'PPTX', icon: '📊' },
];

const MobileConvertPage: React.FC = () => {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [files, setFiles] = useState<SelectedFile[]>([]);

  const [selectedFormat, setSelectedFormat] = useState('to_docx');
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [status, setStatus] = useState<'idle' | 'processing' | 'success' | 'error'>('idle');
  const [progress, setProgress] = useState(0);
  const [convertedResult, setConvertedResult] = useState<{ original: string; output: string; downloadUrl?: string } | null>(null);
  const [errorMessage, setErrorMessage] = useState('');

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      const newFiles: SelectedFile[] = Array.from(e.target.files).map(f => ({
        id: Math.random().toString(36).substring(7),
        name: f.name,
        size: `${(f.size / (1024 * 1024)).toFixed(1)} MB`,
        file: f,
      }));
      setFiles(prev => [...prev, ...newFiles]);
    }
  };

  const removeFile = (id: string) => {
    setFiles(prev => prev.filter(f => f.id !== id));
  };

  const handleConvert = async () => {
    if (files.length === 0) {
      setErrorMessage('Please choose a file before converting.');
      setStatus('error');
      return;
    }

    const activeFile = files[0];
    if (!activeFile.file) {
      setErrorMessage('The selected file is not available for processing.');
      setStatus('error');
      return;
    }

    setStatus('processing');
    setProgress(15);

    const outputExt = selectedFormat === 'to_docx' ? 'docx' :
      selectedFormat === 'to_txt' ? 'txt' :
        selectedFormat === 'to_md' ? 'md' :
          selectedFormat === 'to_xlsx' ? 'xlsx' : 'pptx';
    const outputName = activeFile.name.replace(/\.[^/.]+$/, '') + `.${outputExt}`;

    try {
      const formData = new FormData();
      formData.append('file', activeFile.file);
      formData.append('operation', selectedFormat);

      setProgress(35);
      const res = await apiClient.post('/pdf/convert', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
        onUploadProgress: (progressEvent) => {
          if (progressEvent.total) {
            const p = Math.round((progressEvent.loaded * 70) / progressEvent.total);
            setProgress(Math.max(35, p));
          }
        },
      });

      setProgress(95);
      const downloadUrl = res.data?.download_url ? getDownloadUrlWithToken(res.data.download_url) : undefined;
      setTimeout(() => {
        setConvertedResult({
          original: activeFile.name,
          output: res.data?.filename || outputName,
          downloadUrl,
        });
        setStatus('success');
      }, 600);
    } catch (err: any) {
      const detail = err?.response?.data?.detail || err?.message || 'The conversion could not be completed.';
      setErrorMessage(detail);
      setStatus('error');
    }
  };

  if (status === 'processing') {
    return (
      <MobileLayout title="Processing" showBack onBackClick={() => setStatus('idle')} hideNav>
        <MobileProcessingScreen
          filename={files[0]?.name || 'Document.pdf'}
          progress={progress}
          onComplete={() => setStatus('success')}
        />
      </MobileLayout>
    );
  }

  if (status === 'success' && convertedResult) {
    return (
      <MobileSuccessScreen
        originalFile={convertedResult.original}
        outputFile={convertedResult.output}
        downloadUrl={convertedResult.downloadUrl}
      />
    );
  }

  if (status === 'error') {
    return (
      <MobileErrorScreen
        type="processing_failed"
        message={errorMessage || 'Conversion encountered an error. Please try again.'}
        onRetry={() => { setStatus('idle'); handleConvert(); }}
      />
    );
  }

  const selectedFormatObj = formatOptions.find(f => f.id === selectedFormat) || formatOptions[0];

  return (
    <MobileLayout title="PDF to Word" showBack showBell>
      <div className="mobile-convert-page">
        {/* Hidden File Input */}
        <input
          type="file"
          ref={fileInputRef}
          className="hidden"
          accept=".pdf,.doc,.docx"
          multiple
          onChange={handleFileSelect}
        />

        {/* Upload Card */}
        <motion.div
          className="mobile-upload-card"
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35 }}
          onClick={() => fileInputRef.current?.click()}
        >
          <div className="mobile-upload-icon-ring">
            <UploadCloud className="w-8 h-8 text-blue-600" />
          </div>
          <h3 className="mobile-upload-title">Upload PDF File</h3>
          <p className="mobile-upload-sub">
            Drag & drop your file here<br />
            or <span className="mobile-upload-link">tap to browse</span>
          </p>
          <button
            type="button"
            className="mobile-upload-browse-btn"
            onClick={(e) => {
              e.stopPropagation();
              fileInputRef.current?.click();
            }}
          >
            Choose File
          </button>
        </motion.div>

        {/* Selected Files Section */}
        {files.length > 0 && (
          <div className="mobile-files-selection-section">
            <div className="mobile-files-selection-header">
              <span className="mobile-section-label">Selected Files ({files.length})</span>
              <button
                className="mobile-add-more-btn"
                onClick={() => fileInputRef.current?.click()}
              >
                <Plus className="w-3.5 h-3.5" /> Add More
              </button>
            </div>

            <div className="mobile-selected-files-list">
              <AnimatePresence>
                {files.map((file) => (
                  <motion.div
                    key={file.id}
                    className="mobile-selected-file-chip"
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.9 }}
                    transition={{ duration: 0.2 }}
                  >
                    <div className="mobile-file-chip-icon">
                      <FileText className="w-4 h-4 text-red-500" />
                    </div>
                    <div className="mobile-file-chip-details">
                      <span className="mobile-file-chip-name">{file.name}</span>
                      <span className="mobile-file-chip-size">{file.size}</span>
                    </div>
                    <button
                      className="mobile-file-chip-remove"
                      onClick={() => removeFile(file.id)}
                      aria-label={`Remove ${file.name}`}
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </motion.div>
                ))}
              </AnimatePresence>
            </div>
          </div>
        )}

        {/* Output Format Picker */}
        <div className="mobile-format-selector-section">
          <label className="mobile-section-label">Output Format</label>
          <div className="mobile-format-dropdown-wrap">
            <button
              type="button"
              className="mobile-format-dropdown-trigger"
              onClick={() => setDropdownOpen(prev => !prev)}
            >
              <div className="mobile-format-trigger-left">
                <span className="mobile-format-badge">{selectedFormatObj.ext}</span>
                <span className="mobile-format-name">{selectedFormatObj.label}</span>
              </div>
              <ChevronDown className={`w-4 h-4 transition-transform ${dropdownOpen ? 'rotate-180' : ''}`} />
            </button>

            <AnimatePresence>
              {dropdownOpen && (
                <motion.div
                  className="mobile-format-menu"
                  initial={{ opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.15 }}
                >
                  {formatOptions.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      className={`mobile-format-option ${selectedFormat === opt.id ? 'active' : ''}`}
                      onClick={() => {
                        setSelectedFormat(opt.id);
                        setDropdownOpen(false);
                      }}
                    >
                      <span className="mobile-format-badge small">{opt.ext}</span>
                      <span className="mobile-format-opt-label">{opt.label}</span>
                      {selectedFormat === opt.id && <Check className="w-4 h-4 ml-auto text-blue-600" />}
                    </button>
                  ))}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>

        {/* Large Convert Action CTA */}
        <motion.button
          type="button"
          className="mobile-convert-cta-btn"
          whileTap={{ scale: 0.98 }}
          onClick={handleConvert}
          disabled={files.length === 0}
        >
          <ArrowRightLeft className="w-5 h-5" />
          <span>Convert to {selectedFormatObj.ext}</span>
        </motion.button>

        {/* Security Card */}
        <div className="mobile-security-notice-card">
          <div className="mobile-security-icon-box">
            <ShieldCheck className="w-6 h-6 text-emerald-600" />
          </div>
          <div className="mobile-security-text">
            <h4 className="mobile-security-title">Your files are secure</h4>
            <p className="mobile-security-desc">
              Files are automatically deleted after processing. We use end-to-end 256-bit encryption.
            </p>
          </div>
        </div>
      </div>
    </MobileLayout>
  );
};

export default MobileConvertPage;
