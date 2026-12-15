# ConvertXAI — Auto-Generated API & SDK Reference

> Generated automatically from [`docs/openapi.json`](./openapi.json) using `node scripts/generate_api_sdk_docs.mjs` (OpenAPI **3.1.0** · API **v1.0.0**).

- **Total Paths:** 191
- **Total Operations:** 202
- **Component Schemas:** 121
- **Interactive Docs:** Open [`docs/api-reference.html`](./api-reference.html) or run `npx @redocly/cli preview-docs docs/openapi.json`

---

## Quickstart SDK Snippets

### TypeScript / JavaScript (`@convertxai/shared-types` + `fetch`)

```ts
import type { User, ProcessingJob } from '@convertxai/shared-types';

const BASE_URL = 'https://api.convertxai.com';

export async function createPdfConvertJob(token: string, file: File): Promise<ProcessingJob> {
  const form = new FormData();
  form.append('file', file);
  form.append('operation', 'pdf_to_word');

  const res = await fetch(`${BASE_URL}/api/v1/pdf/convert`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: form,
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}
```

### Python (`httpx`)

```python
import httpx

with httpx.Client(base_url="https://api.convertxai.com", timeout=30.0) as client:
    health = client.get("/health/ready").json()
    gateway = client.get("/api/gateway/status").json()
    print(health["status"], gateway["event_bus"]["published_total"])
```

---

## API Endpoints by Domain Tag

### Admin

| Method | Endpoint | Summary | Request Body | Response |
|---|---|---|---|---|
| `GET` | `/api/admin/analytics` | Get Analytics | - | 200 (application/json) |
| `GET` | `/api/admin/email/status` | Get Email Status | - | 200 (application/json) |
| `POST` | `/api/admin/email/test` | Send Test Notification | - | 200 (application/json) |
| `GET` | `/api/admin/jobs` | List Jobs | - | 200 (application/json) |
| `GET` | `/api/admin/logs` | Get Audit Logs | - | 200 (application/json) |
| `GET` | `/api/admin/payments` | Get Payments | - | 200 (application/json) |
| `POST` | `/api/admin/payments/{transaction_id}/refund` | Refund Payment | application/json | 200 (application/json) |
| `GET` | `/api/admin/security/ip-bans` | List Ip Bans | - | 200 (application/json) |
| `POST` | `/api/admin/security/ip-bans` | Add Ip Ban | `IPBanRequest` (application/json) | 200 (application/json) |
| `DELETE` | `/api/admin/security/ip-bans/{ip_address}` | Remove Ip Ban | - | 200 (application/json) |
| `GET` | `/api/admin/security/overview` | Get Security Overview | - | 200 (application/json) |
| `GET` | `/api/admin/security/sessions` | List Security Sessions | - | 200 (application/json) |
| `DELETE` | `/api/admin/security/sessions/{session_id}` | Revoke Security Session | - | 200 (application/json) |
| `GET` | `/api/admin/student-verifications` | List Student Verifications | - | 200 (application/json) |
| `POST` | `/api/admin/student-verifications/{verification_id}/review` | Review Student Verification | `StudentReviewRequest` (application/json) | 200 (application/json) |
| `GET` | `/api/admin/system` | System Status | - | 200 (application/json) |
| `GET` | `/api/admin/system/settings` | Get System Settings | - | 200 (application/json) |
| `PATCH` | `/api/admin/system/settings` | Update System Settings | `SystemSettingsUpdate` (application/json) | 200 (application/json) |
| `GET` | `/api/admin/tickets` | List Support Tickets | - | 200 (application/json) |
| `POST` | `/api/admin/tickets/{ticket_id}/reply` | Reply Ticket | `TicketReplyRequest` (application/json) | 200 (application/json) |
| `PATCH` | `/api/admin/tickets/{ticket_id}/status` | Update Ticket Status | `TicketStatusUpdate` (application/json) | 200 (application/json) |
| `GET` | `/api/admin/tools` | List Admin Tools | - | 200 (application/json) |
| `PATCH` | `/api/admin/tools/{tool_id}` | Update Admin Tool | `ToolUpdateRequest` (application/json) | 200 (application/json) |
| `PATCH` | `/api/admin/tools/batch` | Batch Update Admin Tools | `ToolBatchUpdateRequest` (application/json) | 200 (application/json) |
| `GET` | `/api/admin/users` | List Users | - | 200 (application/json) |
| `PATCH` | `/api/admin/users/{user_id}/activate` | Toggle User Activation | - | 200 (application/json) |
| `PATCH` | `/api/admin/users/{user_id}/plan` | Change User Plan | - | 200 (application/json) |

### AI Tools

| Method | Endpoint | Summary | Request Body | Response |
|---|---|---|---|---|
| `POST` | `/api/ai/analyze-resume` | Analyze Resume Route | `Body_analyze_resume_route_api_ai_analyze_resume_post` (multipart/form-data) | 200 (application/json) |
| `POST` | `/api/ai/ask-document` | Ask Document | `AskDocumentRequest` (application/json) | 200 (application/json) |
| `POST` | `/api/ai/ask-document/stream` | Ask Document Stream | `AskDocumentRequest` (application/json) | 200 (application/json) |
| `POST` | `/api/ai/classify` | Classify Document | `Body_classify_document_api_ai_classify_post` (multipart/form-data) | 200 (application/json) |
| `DELETE` | `/api/ai/conversations/{document_id}` | Clear Document Conversation | - | 200 (application/json) |
| `GET` | `/api/ai/conversations/{document_id}` | Get Document Conversation | - | 200 (application/json) |
| `POST` | `/api/ai/extract-invoice` | Extract Invoice Route | `Body_extract_invoice_route_api_ai_extract_invoice_post` (multipart/form-data) | 200 (application/json) |
| `POST` | `/api/ai/index-bundle` | Index Bundle For Rag | `Body_index_bundle_for_rag_api_ai_index_bundle_post` (multipart/form-data) | 200 (application/json) |
| `POST` | `/api/ai/index-document` | Index Document For Rag | `Body_index_document_for_rag_api_ai_index_document_post` (multipart/form-data) | 200 (application/json) |
| `POST` | `/api/ai/summarize` | Summarize | `SummarizeRequest` (application/json) | 200 (application/json) |
| `POST` | `/api/ai/summarize-file` | Summarize File | `Body_summarize_file_api_ai_summarize_file_post` (multipart/form-data) | 200 (application/json) |
| `POST` | `/api/ai/summarize/stream` | Summarize Stream Route | `SummarizeRequest` (application/json) | 200 (application/json) |
| `POST` | `/api/ai/transcribe` | Transcribe Audio | `Body_transcribe_audio_api_ai_transcribe_post` (multipart/form-data) | 200 (application/json) |
| `POST` | `/api/ai/transcribe/translate-transcript` | Translate Transcript Route | `TranslateTranscriptRequest` (application/json) | 200 (application/json) |
| `POST` | `/api/ai/translate` | Translate Text | `TranslateRequest` (application/json) | 200 (application/json) |
| `POST` | `/api/ai/translate-file` | Translate File | `Body_translate_file_api_ai_translate_file_post` (multipart/form-data) | 200 (application/json) |
| `POST` | `/api/ai/translate/stream` | Translate Stream Route | `TranslateRequest` (application/json) | 200 (application/json) |

### Audio Tools

| Method | Endpoint | Summary | Request Body | Response |
|---|---|---|---|---|
| `POST` | `/api/audio/compress` | Compress Audio | `Body_compress_audio_api_audio_compress_post` (multipart/form-data) | 200 (application/json) |
| `POST` | `/api/audio/convert` | Convert Audio | `Body_convert_audio_api_audio_convert_post` (multipart/form-data) | 200 (application/json) |
| `POST` | `/api/audio/cut` | Cut Audio | `Body_cut_audio_api_audio_cut_post` (multipart/form-data) | 200 (application/json) |
| `POST` | `/api/audio/info` | Get Audio Info | `Body_get_audio_info_api_audio_info_post` (multipart/form-data) | 200 (application/json) |
| `POST` | `/api/audio/merge` | Merge Audio | `Body_merge_audio_api_audio_merge_post` (multipart/form-data) | 200 (application/json) |

### Authentication

| Method | Endpoint | Summary | Request Body | Response |
|---|---|---|---|---|
| `POST` | `/api/auth/change-password` | Change Password | `ChangePasswordRequest` (application/json) | 200 (application/json) |
| `POST` | `/api/auth/forgot-password` | Forgot Password | `ForgotPasswordRequest` (application/json) | 200 (application/json) |
| `POST` | `/api/auth/login` | Login | - | 200 (`LoginResponse`) |
| `POST` | `/api/auth/logout` | Logout | application/json | 200 (application/json) |
| `GET` | `/api/auth/me` | Get Me | - | 200 (`UserResponse`) |
| `PATCH` | `/api/auth/profile` | Update Profile | `UpdateProfileRequest` (application/json) | 200 (`UserResponse`) |
| `POST` | `/api/auth/refresh` | Refresh Token | application/json | 200 (`LoginResponse`) |
| `POST` | `/api/auth/register` | Register | `RegisterRequest` (application/json) | 201 (`UserResponse`) |
| `POST` | `/api/auth/resend-verification` | Resend Verification | `ResendVerificationRequest` (application/json) | 200 (application/json) |
| `POST` | `/api/auth/reset-password` | Reset Password | `ResetPasswordRequest` (application/json) | 200 (application/json) |
| `GET` | `/api/auth/usage` | Get User Usage | - | 200 (`UserUsageResponse`) |
| `GET` | `/api/auth/verify-email` | Verify Email | - | 200 (application/json) |
| `GET` | `/api/auth/verify-reset-token` | Verify Reset Token | - | 200 (application/json) |

### Batch Processing

| Method | Endpoint | Summary | Request Body | Response |
|---|---|---|---|---|
| `POST` | `/api/batch/convert` | Batch Convert | `Body_batch_convert_api_batch_convert_post` (multipart/form-data) | 200 (application/json) |
| `POST` | `/api/batch/convert-stream` | Batch Convert Stream | `Body_batch_convert_stream_api_batch_convert_stream_post` (multipart/form-data) | 200 (application/json) |

### Contact & Support

| Method | Endpoint | Summary | Request Body | Response |
|---|---|---|---|---|
| `POST` | `/api/contact` | Submit Contact Form | `ContactFormRequest` (application/json) | 200 (application/json) |
| `GET` | `/api/contact/ticket/{ticket_id}` | Get Ticket Status | - | 200 (application/json) |
| `POST` | `/contact` | Submit Contact Form | `ContactFormRequest` (application/json) | 200 (application/json) |
| `GET` | `/contact/ticket/{ticket_id}` | Get Ticket Status | - | 200 (application/json) |

### Developer API

| Method | Endpoint | Summary | Request Body | Response |
|---|---|---|---|---|
| `POST` | `/api/api/developer/waitlist` | Register Developer Waitlist | `DeveloperWaitlistRequest` (application/json) | 200 (application/json) |
| `POST` | `/api/convert` | Public V1 Convert | `Body_public_v1_convert_api_convert_post` (multipart/form-data) | 200 (application/json) |
| `GET` | `/api/developer/api-keys` | List Api Keys | - | 200 (application/json) |
| `POST` | `/api/developer/api-keys` | Create Api Key | `CreateApiKeyRequest` (application/json) | 200 (application/json) |
| `DELETE` | `/api/developer/api-keys/{key_id}` | Revoke Api Key | - | 200 (application/json) |
| `POST` | `/api/developer/waitlist` | Register Developer Waitlist | `DeveloperWaitlistRequest` (application/json) | 200 (application/json) |
| `GET` | `/api/developer/webhooks` | List Webhooks | - | 200 (application/json) |
| `POST` | `/api/developer/webhooks` | Create Webhook | `CreateWebhookRequest` (application/json) | 200 (application/json) |
| `DELETE` | `/api/developer/webhooks/{webhook_id}` | Delete Webhook | - | 200 (application/json) |
| `POST` | `/api/developer/webhooks/{webhook_id}/ping` | Ping Webhook | - | 200 (application/json) |
| `POST` | `/api/v1/convert` | Public V1 Convert | `Body_public_v1_convert_api_v1_convert_post` (multipart/form-data) | 200 (application/json) |
| `POST` | `/developer/waitlist` | Register Developer Waitlist | `DeveloperWaitlistRequest` (application/json) | 200 (application/json) |

### Files

| Method | Endpoint | Summary | Request Body | Response |
|---|---|---|---|---|
| `GET` | `/api/files` | List Files | - | 200 (application/json) |
| `DELETE` | `/api/files/{file_id}` | Delete File | - | 200 (application/json) |
| `GET` | `/api/files/{file_id}` | Get File | - | 200 (application/json) |
| `GET` | `/api/files/download/{file_id}` | Download File | - | 200 (application/json) |
| `GET` | `/api/files/download/{file_id}/{filename}` | Download File | - | 200 (application/json) |
| `POST` | `/api/files/presign-upload` | Presign Upload Endpoint | `PresignUploadRequest` (application/json) | 200 (application/json) |
| `GET` | `/api/files/raw/{path}` | Serve Local File | - | 200 (application/json) |
| `GET` | `/api/files/static/{path}` | Serve Local File | - | 200 (application/json) |
| `POST` | `/api/files/upload` | Upload File | `Body_upload_file_api_files_upload_post` (multipart/form-data) | 200 (application/json) |
| `POST` | `/api/files/upload/direct` | Upload Direct Local | `Body_upload_direct_local_api_files_upload_direct_post` (multipart/form-data) | 200 (application/json) |

### GDPR & Data Rights

| Method | Endpoint | Summary | Request Body | Response |
|---|---|---|---|---|
| `POST` | `/api/user/delete-account` | Permanently delete my account and all data | `DeleteAccountRequest` (application/json) | 200 (application/json) |
| `GET` | `/api/user/export-data` | Export all my personal data | - | 200 (application/json) |
| `POST` | `/api/user/request-deletion` | Request data deletion (email-based) | - | 200 (application/json) |

### General

| Method | Endpoint | Summary | Request Body | Response |
|---|---|---|---|---|
| `GET` | `/` | Root | - | 200 (application/json) |
| `GET` | `/health` | Liveness Check | - | 200 (application/json) |
| `GET` | `/health/live` | Liveness Check | - | 200 (application/json) |
| `GET` | `/health/ready` | Readiness Check | - | 200 (application/json) |
| `GET` | `/metrics` | Prometheus Metrics | - | 200 (application/json) |

### Image Tools

| Method | Endpoint | Summary | Request Body | Response |
|---|---|---|---|---|
| `POST` | `/api/image/compress` | Compress Image | `Body_compress_image_api_image_compress_post` (multipart/form-data) | 200 (application/json) |
| `POST` | `/api/image/convert` | Convert Image | `Body_convert_image_api_image_convert_post` (multipart/form-data) | 200 (application/json) |
| `POST` | `/api/image/crop` | Crop Image | `Body_crop_image_api_image_crop_post` (multipart/form-data) | 200 (application/json) |
| `POST` | `/api/image/exam-resize` | Exam Resize | `Body_exam_resize_api_image_exam_resize_post` (multipart/form-data) | 200 (application/json) |
| `POST` | `/api/image/info` | Get Image Info | `Body_get_image_info_api_image_info_post` (multipart/form-data) | 200 (application/json) |
| `POST` | `/api/image/resize` | Resize Image | `Body_resize_image_api_image_resize_post` (multipart/form-data) | 200 (application/json) |
| `POST` | `/api/image/rotate` | Rotate Image | `Body_rotate_image_api_image_rotate_post` (multipart/form-data) | 200 (application/json) |

### Invoice AI

| Method | Endpoint | Summary | Request Body | Response |
|---|---|---|---|---|
| `GET` | `/api/invoice/{invoice_id}` | Get Invoice | - | 200 (application/json) |
| `GET` | `/api/invoice/{invoice_id}/export` | Export Invoice | - | 200 (application/json) |
| `POST` | `/api/invoice/analyze` | Analyze Invoice | `Body_analyze_invoice_api_invoice_analyze_post` (multipart/form-data) | 200 (application/json) |
| `POST` | `/api/invoice/extract-invoice` | Extract Invoice Alias | `Body_extract_invoice_alias_api_invoice_extract_invoice_post` (multipart/form-data) | 200 (application/json) |
| `POST` | `/api/invoice/save` | Save Invoice | `object` (application/json) | 200 (application/json) |

### Jobs

| Method | Endpoint | Summary | Request Body | Response |
|---|---|---|---|---|
| `GET` | `/api/jobs` | List Jobs | - | 200 (application/json) |
| `GET` | `/api/jobs/{job_id}` | Get Job Status | - | 200 (application/json) |
| `POST` | `/api/jobs/{job_id}/cancel` | Cancel Job | - | 200 (application/json) |
| `GET` | `/api/jobs/{job_id}/stream-progress` | Stream Job Progress | - | 200 (application/json) |

### Maintenance Mode

| Method | Endpoint | Summary | Request Body | Response |
|---|---|---|---|---|
| `POST` | `/api/admin/maintenance/notify` | Notify Users Of Maintenance | `NotifyUsersRequest` (application/json) | 200 (application/json) |
| `POST` | `/api/admin/maintenance/set` | Set Admin Maintenance | `SetMaintenanceRequest` (application/json) | 200 (application/json) |
| `GET` | `/api/admin/maintenance/status` | Get Admin Maintenance Status | - | 200 (application/json) |
| `POST` | `/api/admin/maintenance/tool` | Update Single Tool Maintenance | `ToolMaintenanceUpdateRequest` (application/json) | 200 (application/json) |
| `GET` | `/api/admin/maintenance/users` | Get Maintenance Affected Users | - | 200 (application/json) |
| `GET` | `/api/maintenance/status` | Get Public Maintenance Status | - | 200 (application/json) |
| `GET` | `/api/system/maintenance-status` | Get Public Maintenance Status | - | 200 (application/json) |

### OAuth

| Method | Endpoint | Summary | Request Body | Response |
|---|---|---|---|---|
| `GET` | `/api/auth/oauth/facebook/callback` | Facebook Callback | - | 200 (application/json) |
| `GET` | `/api/auth/oauth/facebook/login` | Facebook Login | - | 200 (application/json) |
| `GET` | `/api/auth/oauth/google/callback` | Google Callback | - | 200 (application/json) |
| `GET` | `/api/auth/oauth/google/login` | Google Login | - | 200 (application/json) |

### Optical Character Recognition (OCR)

| Method | Endpoint | Summary | Request Body | Response |
|---|---|---|---|---|
| `POST` | `/api/ocr/extract` | Extract Ocr Text | `Body_extract_ocr_text_api_ocr_extract_post` (multipart/form-data) | 200 (application/json) |
| `GET` | `/api/ocr/languages` | Get Supported Languages | - | 200 (application/json) |
| `POST` | `/api/ocr/searchable-pdf` | Create Searchable Pdf | `Body_create_searchable_pdf_api_ocr_searchable_pdf_post` (multipart/form-data) | 200 (application/json) |

### Payments & Billing

| Method | Endpoint | Summary | Request Body | Response |
|---|---|---|---|---|
| `POST` | `/api/payments/create-order` | Create Payment Order | `CreateOrderRequest` (application/json) | 200 (application/json) |
| `GET` | `/api/payments/currencies` | Get Supported Currencies | - | 200 (application/json) |
| `GET` | `/api/payments/history` | Get Payment History | - | 200 (application/json) |
| `GET` | `/api/payments/invoice/{transaction_id}` | Get Invoice Details | - | 200 (application/json) |
| `POST` | `/api/payments/send-collect-request` | Send Upi Collect Request | `CollectRequestModel` (application/json) | 200 (application/json) |
| `GET` | `/api/payments/status/{order_id}` | Get Order Status | - | 200 (application/json) |
| `POST` | `/api/payments/stripe/create-checkout-session` | Create Stripe Checkout Session | `CreateStripeSessionRequest` (application/json) | 200 (application/json) |
| `POST` | `/api/payments/stripe/verify` | Verify Stripe Payment | `VerifyStripeSessionRequest` (application/json) | 200 (application/json) |
| `POST` | `/api/payments/stripe/webhook` | Stripe Webhook | - | 200 (application/json) |
| `POST` | `/api/payments/verify` | Verify Payment | `VerifyPaymentRequest` (application/json) | 200 (application/json) |
| `POST` | `/api/payments/webhook` | Razorpay Payment Webhook | - | 200 (application/json) |

### PDF Tools

| Method | Endpoint | Summary | Request Body | Response |
|---|---|---|---|---|
| `POST` | `/api/pdf/add-page-numbers` | Add Page Numbers | `Body_add_page_numbers_api_pdf_add_page_numbers_post` (multipart/form-data) | 200 (application/json) |
| `POST` | `/api/pdf/add-pages` | Add Pages | `Body_add_pages_api_pdf_add_pages_post` (multipart/form-data) | 200 (application/json) |
| `POST` | `/api/pdf/apply-redactions` | Apply Pdf Redactions | `Body_apply_pdf_redactions_api_pdf_apply_redactions_post` (multipart/form-data) | 200 (application/json) |
| `POST` | `/api/pdf/compare` | Compare Pdfs | `Body_compare_pdfs_api_pdf_compare_post` (multipart/form-data) | 200 (application/json) |
| `POST` | `/api/pdf/compress` | Compress Pdf | `Body_compress_pdf_api_pdf_compress_post` (multipart/form-data) | 200 (application/json) |
| `POST` | `/api/pdf/convert` | Convert Pdf | `Body_convert_pdf_api_pdf_convert_post` (multipart/form-data) | 200 (application/json) |
| `POST` | `/api/pdf/crop` | Crop Pdf | `Body_crop_pdf_api_pdf_crop_post` (multipart/form-data) | 200 (application/json) |
| `POST` | `/api/pdf/extract-pages` | Extract Pages | `Body_extract_pages_api_pdf_extract_pages_post` (multipart/form-data) | 200 (application/json) |
| `POST` | `/api/pdf/images-to-pdf` | Images To Pdf | `Body_images_to_pdf_api_pdf_images_to_pdf_post` (multipart/form-data) | 200 (application/json) |
| `POST` | `/api/pdf/info` | Get Pdf Info | `Body_get_pdf_info_api_pdf_info_post` (multipart/form-data) | 200 (application/json) |
| `POST` | `/api/pdf/merge` | Merge Pdfs | `Body_merge_pdfs_api_pdf_merge_post` (multipart/form-data) | 200 (application/json) |
| `POST` | `/api/pdf/organize` | Organize Pdf | `Body_organize_pdf_api_pdf_organize_post` (multipart/form-data) | 200 (application/json) |
| `POST` | `/api/pdf/protect` | Protect Pdf | `Body_protect_pdf_api_pdf_protect_post` (multipart/form-data) | 200 (application/json) |
| `POST` | `/api/pdf/remove-pages` | Remove Pages | `Body_remove_pages_api_pdf_remove_pages_post` (multipart/form-data) | 200 (application/json) |
| `POST` | `/api/pdf/render-preview` | Render Pdf Preview | `Body_render_pdf_preview_api_pdf_render_preview_post` (multipart/form-data) | 200 (application/json) |
| `POST` | `/api/pdf/repair` | Repair Pdf | `Body_repair_pdf_api_pdf_repair_post` (multipart/form-data) | 200 (application/json) |
| `POST` | `/api/pdf/rotate` | Rotate Pdf | `Body_rotate_pdf_api_pdf_rotate_post` (multipart/form-data) | 200 (application/json) |
| `POST` | `/api/pdf/scan-pii` | Scan Pdf Pii | `Body_scan_pdf_pii_api_pdf_scan_pii_post` (multipart/form-data) | 200 (application/json) |
| `POST` | `/api/pdf/sign-and-fill` | Sign And Fill Pdf | `Body_sign_and_fill_pdf_api_pdf_sign_and_fill_post` (multipart/form-data) | 200 (application/json) |
| `POST` | `/api/pdf/split` | Split Pdf | `Body_split_pdf_api_pdf_split_post` (multipart/form-data) | 200 (application/json) |
| `POST` | `/api/pdf/unlock` | Unlock Pdf | `Body_unlock_pdf_api_pdf_unlock_post` (multipart/form-data) | 200 (application/json) |
| `POST` | `/api/pdf/watermark` | Add Watermark | `Body_add_watermark_api_pdf_watermark_post` (multipart/form-data) | 200 (application/json) |

### Ratings

| Method | Endpoint | Summary | Request Body | Response |
|---|---|---|---|---|
| `POST` | `/api/ratings` | Submit Rating | `SubmitRatingRequest` (application/json) | 201 (`RatingResponse`) |
| `DELETE` | `/api/ratings/{rating_id}` | Delete Rating | - | 204 No Content |
| `GET` | `/api/ratings/admin` | Admin List Ratings | - | 200 (application/json) |
| `GET` | `/api/ratings/summary` | Get Rating Summary | - | 200 (application/json) |

### Security Operations

| Method | Endpoint | Summary | Request Body | Response |
|---|---|---|---|---|
| `POST` | `/api/security/csp-report` | Receive Csp Violation Report | - | 204 No Content |

### Social Media Tools

| Method | Endpoint | Summary | Request Body | Response |
|---|---|---|---|---|
| `POST` | `/api/social/analyze` | Analyze Social Url | `AnalyzeURLRequest` (application/json) | 200 (`AnalyzeURLResponse`) |
| `POST` | `/api/social/download` | Download Social Media | `DownloadMediaRequest` (application/json) | 200 (`DownloadMediaResponse`) |
| `GET` | `/api/social/file/{filename}` | Serve Social Media File | - | 200 (application/json) |
| `GET` | `/api/social/history` | Get Social Download History | - | 200 (`SocialMediaHistoryResponse`) |
| `GET` | `/api/social/media/{id}` | Get Analyzed Media | - | 200 (`AnalyzeURLResponse`) |
| `GET` | `/api/social/proxy-preview` | Proxy Preview Media | - | 200 (application/json) |
| `POST` | `/api/social/validate` | Validate Social Url | `ValidateURLRequest` (application/json) | 200 (`ValidateURLResponse`) |

### Stats

| Method | Endpoint | Summary | Request Body | Response |
|---|---|---|---|---|
| `POST` | `/api/stats/event` | Record Analytics Event | `AnalyticsEventPayload` (application/json) | 200 (application/json) |
| `POST` | `/api/stats/heartbeat` | Heartbeat | - | 200 (application/json) |
| `GET` | `/api/stats/viewers` | Get Live Viewers | - | 200 (application/json) |

### Student Program

| Method | Endpoint | Summary | Request Body | Response |
|---|---|---|---|---|
| `GET` | `/api/student/id-card/{verification_id}` | Get Student Id Card Document | - | 200 (application/json) |
| `GET` | `/api/student/status` | Get Student Status | - | 200 (application/json) |
| `POST` | `/api/student/verify-id` | Upload Student Id | `Body_upload_student_id_api_student_verify_id_post` (multipart/form-data) | 200 (application/json) |

### Team Workspaces

| Method | Endpoint | Summary | Request Body | Response |
|---|---|---|---|---|
| `GET` | `/api/workspaces` | List User Workspaces | - | 200 (application/json) |
| `POST` | `/api/workspaces` | Create Workspace | `CreateWorkspaceRequest` (application/json) | 201 (application/json) |
| `GET` | `/api/workspaces/` | List User Workspaces | - | 200 (application/json) |
| `POST` | `/api/workspaces/` | Create Workspace | `CreateWorkspaceRequest` (application/json) | 201 (application/json) |
| `GET` | `/api/workspaces/{workspace_id}` | Get Workspace Details | - | 200 (application/json) |
| `PATCH` | `/api/workspaces/{workspace_id}` | Update Workspace Settings | `UpdateWorkspaceRequest` (application/json) | 200 (application/json) |
| `GET` | `/api/workspaces/{workspace_id}/activity` | Get Workspace Activity | - | 200 (application/json) |
| `GET` | `/api/workspaces/{workspace_id}/comments` | List Workspace Comments | - | 200 (application/json) |
| `POST` | `/api/workspaces/{workspace_id}/comments` | Post Workspace Comment | `WorkspaceCommentRequest` (application/json) | 200 (application/json) |
| `GET` | `/api/workspaces/{workspace_id}/files` | List Workspace Files | - | 200 (application/json) |
| `POST` | `/api/workspaces/{workspace_id}/files/share` | Share File To Workspace | `ShareFileRequest` (application/json) | 200 (application/json) |
| `POST` | `/api/workspaces/{workspace_id}/invites` | Invite Workspace Member | `InviteMemberRequest` (application/json) | 200 (application/json) |
| `DELETE` | `/api/workspaces/{workspace_id}/members/{member_id}` | Remove Member | - | 200 (application/json) |
| `PATCH` | `/api/workspaces/{workspace_id}/members/{member_id}` | Update Member Role | `UpdateMemberRoleRequest` (application/json) | 200 (application/json) |
| `GET` | `/api/workspaces/{workspace_id}/presence` | Get Workspace Presence | - | 200 (application/json) |
| `POST` | `/api/workspaces/invites/accept` | Accept Workspace Invite | `AcceptInviteRequest` (application/json) | 200 (application/json) |

### telemetry

| Method | Endpoint | Summary | Request Body | Response |
|---|---|---|---|---|
| `POST` | `/api/telemetry/vitals` | Ingest Frontend Core Web Vitals | `WebVitalPayload` (application/json) | 204 No Content |

### Video Tools

| Method | Endpoint | Summary | Request Body | Response |
|---|---|---|---|---|
| `POST` | `/api/video/compress` | Compress Video | `Body_compress_video_api_video_compress_post` (multipart/form-data) | 200 (application/json) |
| `POST` | `/api/video/convert` | Convert Video | `Body_convert_video_api_video_convert_post` (multipart/form-data) | 200 (application/json) |
| `POST` | `/api/video/cut` | Cut Video | `Body_cut_video_api_video_cut_post` (multipart/form-data) | 200 (application/json) |
| `POST` | `/api/video/extract-audio` | Extract Audio From Video | `Body_extract_audio_from_video_api_video_extract_audio_post` (multipart/form-data) | 200 (application/json) |
| `POST` | `/api/video/info` | Get Video Info | `Body_get_video_info_api_video_info_post` (multipart/form-data) | 200 (application/json) |
| `POST` | `/api/video/merge` | Merge Video | `Body_merge_video_api_video_merge_post` (multipart/form-data) | 200 (application/json) |

---

## Component Schemas Summary

Defined in [`openapi.json`](./openapi.json): `AcceptInviteRequest`, `AnalyticsEventPayload`, `AnalyzeURLRequest`, `AnalyzeURLResponse`, `AskDocumentRequest`, `Body_add_page_numbers_api_pdf_add_page_numbers_post`, `Body_add_pages_api_pdf_add_pages_post`, `Body_add_watermark_api_pdf_watermark_post`, `Body_analyze_invoice_api_invoice_analyze_post`, `Body_analyze_resume_route_api_ai_analyze_resume_post`, `Body_apply_pdf_redactions_api_pdf_apply_redactions_post`, `Body_batch_convert_api_batch_convert_post`, `Body_batch_convert_stream_api_batch_convert_stream_post`, `Body_classify_document_api_ai_classify_post`, `Body_compare_pdfs_api_pdf_compare_post`, `Body_compress_audio_api_audio_compress_post`, `Body_compress_image_api_image_compress_post`, `Body_compress_pdf_api_pdf_compress_post`, `Body_compress_video_api_video_compress_post`, `Body_convert_audio_api_audio_convert_post`, `Body_convert_image_api_image_convert_post`, `Body_convert_pdf_api_pdf_convert_post`, `Body_convert_video_api_video_convert_post`, `Body_create_searchable_pdf_api_ocr_searchable_pdf_post`, `Body_crop_image_api_image_crop_post`, `Body_crop_pdf_api_pdf_crop_post`, `Body_cut_audio_api_audio_cut_post`, `Body_cut_video_api_video_cut_post`, `Body_exam_resize_api_image_exam_resize_post`, `Body_exam_resize_image_api_image_exam_resize_post`, `Body_extract_audio_from_video_api_video_extract_audio_post`, `Body_extract_invoice_alias_api_invoice_extract_invoice_post`, `Body_extract_invoice_route_api_ai_extract_invoice_post`, `Body_extract_ocr_text_api_ocr_extract_post`, `Body_extract_pages_api_pdf_extract_pages_post`, `Body_get_audio_info_api_audio_info_post`, `Body_get_image_info_api_image_info_post`, `Body_get_pdf_info_api_pdf_info_post`, `Body_get_video_info_api_video_info_post`, `Body_images_to_pdf_api_pdf_images_to_pdf_post`, `Body_index_bundle_for_rag_api_ai_index_bundle_post`, `Body_index_document_for_rag_api_ai_index_document_post`, `Body_merge_audio_api_audio_merge_post`, `Body_merge_pdfs_api_pdf_merge_post`, `Body_merge_video_api_video_merge_post`, `Body_organize_pdf_api_pdf_organize_post`, `Body_protect_pdf_api_pdf_protect_post`, `Body_public_v1_convert_api_convert_post`, `Body_public_v1_convert_api_v1_convert_post`, `Body_remove_pages_api_pdf_remove_pages_post`, `Body_render_pdf_preview_api_pdf_render_preview_post`, `Body_repair_pdf_api_pdf_repair_post`, `Body_resize_image_api_image_resize_post`, `Body_rotate_image_api_image_rotate_post`, `Body_rotate_pdf_api_pdf_rotate_post`, `Body_scan_pdf_pii_api_pdf_scan_pii_post`, `Body_sign_and_fill_pdf_api_pdf_sign_and_fill_post`, `Body_split_pdf_api_pdf_split_post`, `Body_summarize_file_api_ai_summarize_file_post`, `Body_transcribe_audio_api_ai_transcribe_post`, `Body_translate_file_api_ai_translate_file_post`, `Body_unlock_pdf_api_pdf_unlock_post`, `Body_upload_direct_local_api_files_upload_direct_post`, `Body_upload_file_api_files_upload_post`, `Body_upload_student_id_api_student_verify_id_post`, `ChangePasswordRequest`, `ChatHistoryItem`, `CollectRequestModel`, `ContactFormRequest`, `CreateApiKeyRequest`, `CreateOrderRequest`, `CreateStripeSessionRequest`, `CreateWebhookRequest`, `CreateWorkspaceRequest`, `DeleteAccountRequest`, `DeveloperWaitlistRequest`, `DownloadMediaRequest`, `DownloadMediaResponse`, `ForgotPasswordRequest`, `HTTPValidationError`, `IPBanRequest`, `InviteMemberRequest`, `LoginResponse`, `LogoutRequest`, `MediaOptionSchema`, `NotifyUsersRequest`, `PresignUploadRequest`, `RatingResponse`, `RefreshRequest`, `RefundPaymentRequest`, `RegisterRequest`, `ResendVerificationRequest`, `ResetPasswordRequest`, `SetMaintenanceRequest`, `ShareFileRequest`, `SocialMediaHistoryItem`, `SocialMediaHistoryResponse`, `StudentReviewRequest`, `SubmitRatingRequest`, `SubscriptionPlan`, `SummarizeRequest`, `SystemSettingsUpdate`, `TicketReplyRequest`, `TicketStatusUpdate`, `ToolBatchUpdateRequest`, `ToolMaintenanceUpdateRequest`, `ToolUpdateRequest`, `TranslateRequest`, `TranslateTranscriptRequest`, `UpdateMemberRoleRequest`, `UpdateProfileRequest`, `UpdateWorkspaceRequest`, `UserResponse`, `UserUsageResponse`, `ValidateURLRequest`, `ValidateURLResponse`, `ValidationError`, `VerifyPaymentRequest`, `VerifyStripeSessionRequest`, `WebVitalPayload`, `WorkspaceCommentRequest`

