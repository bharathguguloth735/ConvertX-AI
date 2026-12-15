/**
 * ConvertXAI Shared Types — RFC 7807 Error Envelope Contracts
 * Mirror of backend app/core/error_handlers.py
 */

export interface ValidationErrorField {
  field: string;
  message: string;
  type: string;
}

export interface Rfc7807ErrorEnvelope {
  status: number;
  error_code: string;
  message: string;
  detail?: string;
  details?: ValidationErrorField[] | Record<string, unknown> | null;
  timestamp: string;
  request_id: string;
  path: string;
}

export interface ApiSuccessEnvelope<T> {
  status: number;
  data: T;
  message?: string;
  request_id?: string;
}
