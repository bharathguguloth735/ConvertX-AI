export interface BatchFileItem {
  id: string;
  file: File;
  name: string;
  size: number;
  status: 'queued' | 'processing' | 'completed' | 'failed';
  error?: string;
  outputName?: string;
  outputSize?: number;
}

export interface BatchResultSummary {
  batchId: string;
  operation: string;
  totalFiles: number;
  successfulCount: number;
  failedCount: number;
  zipFilename: string;
  zipSizeBytes: number;
  zipDownloadUrl: string;
  items: Array<{
    filename: string;
    output_name?: string;
    status: string;
    size?: number;
    error?: string;
  }>;
}
