"""
ConvertXAI — PDF Domain Operation Engines
Modular, single-responsibility sub-engines for PDF processing:
- PDFConverterEngine: conversions between PDF, Office documents, Images, HTML, and Markdown
- PDFAssemblyEngine: merge, split, extract, organize, delete, even/odd, and page insertion
- PDFEditorEngine: crop, rotate, compress, repair, watermarks, page numbers, and metadata
- PDFSecurityEngine: AES-256 encryption and password unlocking
- PDFSignatureEngine: digital signatures, redactions, typography mapping, and form field stamping
"""

from app.services.pdf.operations.assembly import PDFAssemblyEngine
from app.services.pdf.operations.converter import PDFConverterEngine
from app.services.pdf.operations.editor import PDFEditorEngine
from app.services.pdf.operations.security import PDFSecurityEngine
from app.services.pdf.operations.signature import PDFSignatureEngine

__all__ = [
    "PDFConverterEngine",
    "PDFAssemblyEngine",
    "PDFEditorEngine",
    "PDFSecurityEngine",
    "PDFSignatureEngine",
]
