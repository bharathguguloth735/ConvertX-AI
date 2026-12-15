/**
 * ConvertXAI Shared Types — Tool Catalog & Conversion Definitions
 * Mirror of backend app/models/core.py (ToolCategory)
 * and frontend tools catalog
 */

export type ToolCategory =
  | 'pdf'
  | 'document'
  | 'image'
  | 'audio'
  | 'video'
  | 'ai'
  | 'text'
  | 'social';

export interface ToolDefinitionDto {
  id: string;
  title: string;
  description: string;
  icon: string;
  category: ToolCategory;
  acceptedFormats: string[];
  route: string;
  isPremium?: boolean;
  isNew?: boolean;
  translatedCategory?: string;
  maxFileSizeMb?: number;
}

export interface ToolExecutionRequest {
  tool_id: string;
  files: string[]; // file IDs
  parameters?: Record<string, unknown>;
  custom_filename?: string;
}

export interface ToolExecutionResult {
  success: boolean;
  output_file_id?: string;
  download_url?: string;
  filename: string;
  size_bytes: number;
  processing_time_ms: number;
  metadata?: Record<string, unknown>;
  error?: string;
}
