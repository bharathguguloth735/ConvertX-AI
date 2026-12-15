"""
ConvertXAI — PDF Service Facade
Decomposed into modular domain engines under app/services/pdf/operations/:
- PDFConverterEngine: High-performance format conversions (PDF, Office, Images, HTML, Markdown)
- PDFAssemblyEngine: Multi-page document manipulation (Merge, Split, Extract, Organize, Delete, Add)
- PDFEditorEngine: Visual editing & optimization (Crop, Rotate, Compress, Repair, Watermarks, Numbers, Metadata)
- PDFSecurityEngine: Cryptographic protection (AES-256 Protect, Unlock)
- PDFSignatureEngine: Signatures, form fields, redactions, and typography rendering

This Facade class inherits from all domain sub-engines, guaranteeing 100% backward compatibility
with zero breaking changes for all existing API routes, Celery workers, and test suites.
"""

from app.services.pdf.operations.assembly import PDFAssemblyEngine
from app.services.pdf.operations.converter import PDFConverterEngine
from app.services.pdf.operations.editor import PDFEditorEngine
from app.services.pdf.operations.security import PDFSecurityEngine
from app.services.pdf.operations.signature import PDFSignatureEngine


class PDFService(
    PDFConverterEngine,
    PDFAssemblyEngine,
    PDFEditorEngine,
    PDFSecurityEngine,
    PDFSignatureEngine,
):
    """Unified Facade for all PDF operations.
    Maintains 100% backward compatibility with all existing service callers.
    """

    pass


__all__ = [
    "PDFService",
    "PDFConverterEngine",
    "PDFAssemblyEngine",
    "PDFEditorEngine",
    "PDFSecurityEngine",
    "PDFSignatureEngine",
]
