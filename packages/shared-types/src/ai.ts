/**
 * ConvertXAI Shared Types — AI & Document Intelligence Contracts
 * Mirror of backend app/api/ai.py and app/api/invoice.py
 */

export interface AskDocumentRequest {
  document_id: string;
  question: string;
  stream?: boolean;
}

export interface AskDocumentCitation {
  page_number: number;
  snippet: string;
  relevance_score: number;
}

export interface AskDocumentResponse {
  answer: string;
  citations: AskDocumentCitation[];
  model_used: string;
  tokens_used: number;
}

export interface InvoiceLineItem {
  description: string;
  quantity?: number;
  unit_price?: number;
  total: number;
}

export interface InvoiceExtractionDto {
  vendor_name?: string;
  vendor_tax_id?: string;
  invoice_number?: string;
  invoice_date?: string;
  due_date?: string;
  subtotal?: number;
  tax_amount?: number;
  total_amount: number;
  currency: string;
  line_items: InvoiceLineItem[];
  raw_text?: string;
}

export interface DocumentSummaryDto {
  summary: string;
  key_points: string[];
  document_category?: string;
  reading_time_minutes: number;
  word_count: number;
}

export interface TranslationDto {
  source_language: string;
  target_language: string;
  translated_text: string;
  confidence_score?: number;
}
