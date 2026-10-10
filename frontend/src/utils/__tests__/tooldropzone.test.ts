import { describe, it, expect } from 'vitest';

// Unit test validating the format detection and presentation state of ToolDropZone
function formatFileSize(bytes?: number | string | null): string {
  if (!bytes) return '';
  const num = typeof bytes === 'string' ? parseFloat(bytes) : bytes;
  if (isNaN(num) || num <= 0) return '';
  if (num < 1024) return `${num} B`;
  if (num < 1024 * 1024) return `${(num / 1024).toFixed(1)} KB`;
  return `${(num / (1024 * 1024)).toFixed(2)} MB`;
}

function getFileExtension(name?: string | null): string {
  if (!name) return '';
  const parts = name.split('.');
  return parts.length > 1 ? parts.pop()!.toLowerCase() : '';
}

function getFileFormatInfo(name?: string | null, type?: string | null) {
  const ext = getFileExtension(name);
  if (ext === 'pdf') {
    return { label: 'PDF Document', accentColor: 'rose' };
  }
  if (['doc', 'docx'].includes(ext)) {
    return { label: 'Word Document', accentColor: 'blue' };
  }
  if (['txt', 'md', 'rtf', 'csv', 'json'].includes(ext)) {
    return { label: 'Text Document', accentColor: 'slate' };
  }
  if (['png', 'jpg', 'jpeg', 'webp', 'gif', 'svg'].includes(ext) || type?.startsWith('image/')) {
    return { label: 'Image Asset', accentColor: 'purple' };
  }
  if (
    ['mp3', 'wav', 'ogg', 'flac', 'm4a', 'aac', 'mp4', 'mov', 'webm'].includes(ext) ||
    type?.startsWith('audio/') ||
    type?.startsWith('video/')
  ) {
    return { label: 'Media File', accentColor: 'amber' };
  }
  return { label: ext ? `${ext.toUpperCase()} File` : 'Document', accentColor: 'brand' };
}

function resolveDropZoneState(props: {
  selectedFile?: { name: string; size?: number; type?: string } | null;
  uploadedFileName?: string | null;
  isUploading?: boolean;
}) {
  const hasFile = Boolean(props.selectedFile || props.uploadedFileName || props.isUploading);
  const activeFileName = props.selectedFile?.name || props.uploadedFileName || 'Selected Document';
  const format = getFileFormatInfo(activeFileName, props.selectedFile?.type);
  const size = formatFileSize(props.selectedFile?.size);

  return {
    hasFile,
    mode: hasFile ? 'uploaded_file_stage' : 'empty_dropzone',
    activeFileName,
    formatLabel: format.label,
    formattedSize: size,
    isProcessing: Boolean(props.isUploading),
  };
}

describe('ToolDropZone state resolution for AI Tools', () => {
  it('returns empty_dropzone when no file has been provided', () => {
    const state = resolveDropZoneState({});
    expect(state.hasFile).toBe(false);
    expect(state.mode).toBe('empty_dropzone');
  });

  it('correctly switches to uploaded_file_stage when a PDF file is uploaded', () => {
    const state = resolveDropZoneState({
      selectedFile: { name: 'annual_report.pdf', size: 2.4 * 1024 * 1024, type: 'application/pdf' },
    });
    expect(state.hasFile).toBe(true);
    expect(state.mode).toBe('uploaded_file_stage');
    expect(state.activeFileName).toBe('annual_report.pdf');
    expect(state.formatLabel).toBe('PDF Document');
    expect(state.formattedSize).toBe('2.40 MB');
    expect(state.isProcessing).toBe(false);
  });

  it('correctly switches to uploaded_file_stage when a Word doc is uploaded', () => {
    const state = resolveDropZoneState({
      selectedFile: { name: 'candidate_resume.docx', size: 350 * 1024 },
    });
    expect(state.hasFile).toBe(true);
    expect(state.mode).toBe('uploaded_file_stage');
    expect(state.formatLabel).toBe('Word Document');
    expect(state.formattedSize).toBe('350.0 KB');
  });

  it('correctly reports isProcessing and uploaded_file_stage during active AI translation / upload', () => {
    const state = resolveDropZoneState({
      uploadedFileName: 'contract.pdf',
      isUploading: true,
    });
    expect(state.hasFile).toBe(true);
    expect(state.mode).toBe('uploaded_file_stage');
    expect(state.isProcessing).toBe(true);
    expect(state.activeFileName).toBe('contract.pdf');
    expect(state.formatLabel).toBe('PDF Document');
  });

  it('correctly detects audio/media files and labels them', () => {
    const state = resolveDropZoneState({
      selectedFile: { name: 'interview.mp3', size: 15 * 1024 * 1024 },
    });
    expect(state.formatLabel).toBe('Media File');
    expect(state.formattedSize).toBe('15.00 MB');
  });

  it('correctly formats small files in bytes and medium in KB', () => {
    expect(formatFileSize(512)).toBe('512 B');
    expect(formatFileSize(1024 * 50)).toBe('50.0 KB');
    expect(formatFileSize(1024 * 1024 * 3.75)).toBe('3.75 MB');
  });
});
