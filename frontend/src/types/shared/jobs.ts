/**
 * ConvertXAI Shared Types — Background Jobs & Worker Tasks
 * Mirror of backend app/models/core.py (Job, JobStatus)
 * and app/schemas/jobs.py
 */

export type JobStatus =
  | 'pending'
  | 'processing'
  | 'completed'
  | 'failed'
  | 'cancelled';

export interface JobDto {
  id: string;
  user_id?: string | null;
  job_type: string;
  status: JobStatus;
  progress: number;
  result?: Record<string, unknown> | null;
  error_message?: string | null;
  processing_time_ms?: number | null;
  created_at: string;
  completed_at?: string | null;
  input_file_id?: string | null;
  output_file_id?: string | null;
}

export interface JobProgressUpdate {
  job_id: string;
  status: JobStatus;
  progress: number;
  current_step?: string;
  estimated_time_remaining_ms?: number;
}
