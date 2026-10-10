// DocuFlow AI — Centralized Service Abstraction Layer
import apiClient, {
  uploadWithProgress,
  streamSSE,
  getUserFriendlyErrorMessage,
} from '@/api/client';
import { ratingApi } from '@/api/ratingApi';
import { socialApi } from '@/api/socialApi';

export {
  apiClient,
  uploadWithProgress,
  streamSSE,
  getUserFriendlyErrorMessage,
  ratingApi,
  socialApi,
};

// ─── Typed API Service Methods ───────────────────────────────────────────────
export const aiService = {
  summarizeText: (text: string, style = 'detailed') =>
    apiClient.post('/ai/summarize', { text: text.slice(0, 12000), style }),

  summarizeFile: (formData: FormData, onProgress?: (p: number) => void) =>
    uploadWithProgress('/ai/summarize-file', formData, onProgress),

  askDocument: (docId: string, question: string) =>
    apiClient.post('/ai/ask', { doc_id: docId, question }),

  translateText: (text: string, targetLang: string, sourceLang = 'auto') =>
    apiClient.post('/ai/translate', { text, target_language: targetLang, source_language: sourceLang }),

  classifyDocument: (formData: FormData, onProgress?: (p: number) => void) =>
    uploadWithProgress('/ai/classify', formData, onProgress),
};

export const fileService = {
  deleteFile: (fileId: string) => apiClient.delete(`/files/${fileId}`),
  downloadFile: (fileId: string) =>
    apiClient.get(`/files/${fileId}/download`, { responseType: 'blob' }),
};

export default apiClient;
