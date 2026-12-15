"""
ConvertXAI — PDF Security Engine
Modular sub-engine for cryptographic protection and unlocking:
- Protect PDF with AES-256 encryption
- Unlock password-protected PDF
"""

import io

import fitz  # PyMuPDF


class PDFSecurityEngine:
    """Sub-engine handling cryptographic encryption and password unlocking."""

    @staticmethod
    def protect_pdf(pdf_bytes: bytes, password: str) -> bytes:
        """Encrypt PDF with a password using AES-256."""
        doc = fitz.open(stream=pdf_bytes, filetype="pdf")
        buf = io.BytesIO()
        doc.save(
            buf,
            encryption=fitz.PDF_ENCRYPT_AES_256,
            owner_pw=password,
            user_pw=password,
        )
        doc.close()
        return buf.getvalue()

    @staticmethod
    def unlock_pdf(pdf_bytes: bytes, password: str) -> bytes:
        """Decrypt a PDF using the provided password."""
        doc = fitz.open(stream=pdf_bytes, filetype="pdf")
        try:
            if not doc.is_encrypted:
                return pdf_bytes  # Already unlocked

            auth_success = doc.authenticate(password)
            if not auth_success:
                raise ValueError("Invalid password or unable to decrypt.")

            buf = io.BytesIO()
            doc.save(buf)  # Saving without encryption params saves it unencrypted
            return buf.getvalue()
        finally:
            doc.close()
