export interface TextSpan {
  id: string;
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;
  origin_x: number;
  origin_y: number;
  font_size: number;
  font_name: string;
  font_family?: 'sans' | 'serif' | 'monospace';
  is_bold?: boolean;
  is_italic?: boolean;
  color: string;
}

export interface PlacedElement {
  id: string;
  type: 'text_edit' | 'text' | 'signature' | 'date' | 'checkbox' | 'cross' | 'whiteout' | 'highlight';
  page: number;
  x: number; // in PDF points
  y: number; // in PDF points
  width: number;
  height: number;
  orig_x?: number;
  orig_y?: number;
  orig_width?: number;
  orig_height?: number;
  origin_x?: number;
  origin_y?: number;
  is_edit?: boolean;
  is_word?: boolean;
  original_text?: string;
  text?: string;
  font_size?: number;
  font_name?: string;
  font_family?: 'sans' | 'serif' | 'monospace';
  is_bold?: boolean;
  is_italic?: boolean;
  color?: string;
  bg_color?: string;
  opaque?: boolean; // whiteout background so old text is completely covered
  checked?: boolean;
  data?: string; // base64 for signatures or images
}

export interface PagePreview {
  page_number: number;
  width: number;
  height: number;
  image_data: string;
  text_spans?: TextSpan[];
  text_words?: TextSpan[];
}

export type ActiveToolMode =
  | 'edit_text'
  | 'add_text'
  | 'signature'
  | 'date'
  | 'checkbox'
  | 'cross'
  | 'whiteout'
  | 'highlight';

export interface PDFSignatureStudioPageProps {
  /** The active tool to pre-select when the page loads. Determines the focused mode:
   *  - 'edit_text' → Edit PDF (text editing, annotations)
   *  - 'checkbox'  → PDF Forms (form filling focused)
   *  - 'signature' → Sign & Fill PDF (signature + fill)
   */
  defaultMode?: ActiveToolMode;
}
