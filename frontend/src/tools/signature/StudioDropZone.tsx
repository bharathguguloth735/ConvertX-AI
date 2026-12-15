import React from 'react';
import { RefreshCw } from 'lucide-react';
import BackToToolsButton from '@/components/BackToToolsButton';
import { ToolDropZone } from '../common/ToolDropZone';
import { GuestModeBanner } from '../common/GuestModeBanner';
import { ActiveToolMode } from './types';

export interface StudioDropZoneProps {
  defaultMode: ActiveToolMode;
  getRootProps: any;
  getInputProps: any;
  isDragActive: boolean;
  isProcessing: boolean;
}

export const StudioDropZone: React.FC<StudioDropZoneProps> = ({
  defaultMode,
  getRootProps,
  getInputProps,
  isDragActive,
  isProcessing,
}) => {
  return (
    <div className="bg-transparent relative z-10 text-slate-900 dark:text-slate-100 flex flex-col pt-[66px] sm:pt-[72px] pb-4 sm:pb-6 px-3 sm:px-4">
      <div className="max-w-7xl mx-auto w-full mb-3">
        <BackToToolsButton
          defaultCategory="pdf"
          label="Back to PDF Tools"
          className="text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 px-3 py-1.5 rounded-xl border border-slate-200/80 dark:border-slate-700/80 shadow-2xs inline-flex items-center gap-1.5 transition"
        />
      </div>

      <GuestModeBanner className="max-w-7xl mx-auto w-full mb-3.5 sm:mb-4" />

      <ToolDropZone
        title={
          defaultMode === 'signature'
            ? 'Sign & Fill PDF — Digital Signature Studio'
            : defaultMode === 'checkbox'
            ? 'PDF Forms — Fill & Manage Interactive Forms'
            : 'Edit PDF — Real-Time Text Editor & Annotator'
        }
        description={
          defaultMode === 'signature'
            ? 'Draw, type, or upload your signature and fill interactive PDF forms with cryptographic security.'
            : defaultMode === 'checkbox'
            ? 'Click any form field, checkbox, or text area on your PDF to fill it instantly.'
            : 'Click any word or letter on your PDF to edit it in real time, replace text, fill forms, draw signatures, stamp dates & whiteout errors.'
        }
        icon="✏️"
        acceptedFormats={['pdf']}
        maxSizeMB={50}
        getRootProps={getRootProps}
        getInputProps={getInputProps}
        isDragActive={isDragActive}
        buttonText="Browse From Computer"
        subtitle="or click anywhere on this canvas to browse files from your computer or device"
        limitText="Max 50MB • Lossless Quality"
        workflowSteps={
          defaultMode === 'signature'
            ? [
                { step: 1, title: 'Upload Document', desc: 'Drop PDF or browse on left canvas' },
                { step: 2, title: 'Place Signature', desc: 'Draw, type in cursive, or upload seal' },
                { step: 3, title: 'Instant Download', desc: 'Export certified signed document with zero wait' },
              ]
            : defaultMode === 'checkbox'
            ? [
                { step: 1, title: 'Upload Document', desc: 'Drop PDF or browse on left canvas' },
                { step: 2, title: 'Fill Form Fields', desc: 'Click inputs and toggle checkboxes visually' },
                { step: 3, title: 'Instant Download', desc: 'Export completed PDF form with zero wait' },
              ]
            : [
                { step: 1, title: 'Upload Document', desc: 'Drop PDF or browse on left canvas' },
                { step: 2, title: 'Edit Text & Annotate', desc: 'Click any word to edit, format, or whiteout' },
                { step: 3, title: 'Instant Download', desc: 'Export edited document with zero wait' },
              ]
        }
      />

      {/* Loading Spinner Overlay when rendering preview */}
      {isProcessing && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center">
          <div className="bg-white p-6 rounded-3xl shadow-2xl border border-slate-200 flex flex-col items-center space-y-3 max-w-xs text-center">
            <RefreshCw className="w-8 h-8 text-brand-600 animate-spin" />
            <h3 className="text-sm font-bold text-slate-900">Extracting Text & Words</h3>
            <p className="text-xs text-slate-500">Preparing real-time editable document layers...</p>
          </div>
        </div>
      )}
    </div>
  );
};

export default StudioDropZone;
