/**
 * ConvertXAI Shared Types — File Management Contracts
 * Mirror of backend app/models/core.py (File, FileStatus)
 * and app/schemas/files.py
 */

export type FileStatus =
  | 'pending'
  | 'uploaded'
  | 'processing'
  | 'completed'
  | 'failed'
  | 'deleted';

export interface FileRecordDto {
  id: string;
  user_id?: string | null;
  filename: string;
  original_name?: string;
  mime_type: string;
  size: number;
  size_bytes?: number;
  status: FileStatus;
  category?: string;
  tool_type?: string;
  is_output: boolean;
  download_url?: string | null;
  created_at: string;
  updated_at?: string;
  expires_at?: string | null;
  metadata?: Record<string, unknown>;
}

export interface FileUploadResponse {
  file_id: string;
  filename: string;
  size: number;
  mime_type: string;
  status: FileStatus;
  url?: string;
  download_token?: string;
}

export interface BatchUploadResponse {
  files: FileUploadResponse[];
  total_files: number;
  total_bytes: number;
}
