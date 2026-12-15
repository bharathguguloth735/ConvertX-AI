"""
ConvertX AI — Real Integration Tests for PDF and FFmpeg Media Processing
Executes actual, real PyMuPDF, ReportLab, and FFmpeg processing with ZERO mocks.
Verifies real byte transformations, format conversions, cryptographic operations, and media pipelines.
"""

import io
import subprocess

import fitz  # PyMuPDF
import pytest
from app.services.audio.audio_service import AudioService
from app.services.pdf.pdf_service import PDFService
from app.services.pdf.pii_redaction_service import PIIRedactionService
from app.services.video.video_service import VideoService

# ─────────────────────────────────────────────────────────────────────────────
# Real Media & Document Fixture Generators (Zero Mocks)
# ─────────────────────────────────────────────────────────────────────────────


def create_real_test_pdf(pages_text: list[str]) -> bytes:
    """Create a real valid multi-page PDF document in memory using PyMuPDF."""
    doc = fitz.open()
    for idx, text in enumerate(pages_text, start=1):
        page = doc.new_page(width=595, height=842)  # A4 standard
        # Insert heading and body text
        page.insert_text(fitz.Point(50, 72), f"Page {idx} Document Header", fontsize=16)
        page.insert_text(fitz.Point(50, 120), text, fontsize=12)
    buf = io.BytesIO()
    doc.save(buf)
    doc.close()
    return buf.getvalue()


def create_real_audio_bytes(duration_sec: int = 1, fmt: str = "wav") -> bytes:
    """Synthesize real audio using FFmpeg sine wave generator."""
    ffmpeg_bin = AudioService._get_ffmpeg()
    cmd = [ffmpeg_bin, "-y", "-f", "lavfi", "-i", f"sine=frequency=440:duration={duration_sec}", "-f", fmt, "-"]
    res = subprocess.run(cmd, capture_output=True, check=True)
    return res.stdout


def create_real_video_bytes(duration_sec: int = 1) -> bytes:
    """Synthesize real MP4 video with video and audio streams using FFmpeg."""
    ffmpeg_bin = AudioService._get_ffmpeg()
    cmd = [
        ffmpeg_bin,
        "-y",
        "-f",
        "lavfi",
        "-i",
        f"testsrc=duration={duration_sec}:size=160x120:rate=10",
        "-f",
        "lavfi",
        "-i",
        f"sine=frequency=440:duration={duration_sec}",
        "-c:v",
        "libx264",
        "-preset",
        "ultrafast",
        "-pix_fmt",
        "yuv420p",
        "-c:a",
        "aac",
        "-f",
        "mp4",
        "-movflags",
        "frag_keyframe+empty_moov",
        "-",
    ]
    res = subprocess.run(cmd, capture_output=True, check=True)
    return res.stdout


# ─────────────────────────────────────────────────────────────────────────────
# 1. Real PDF Processing Integration Tests (PyMuPDF & PDFService)
# ─────────────────────────────────────────────────────────────────────────────


class TestRealPDFProcessing:
    """Verifies actual PDF document manipulation without mocks."""

    def test_merge_real_pdfs(self):
        pdf1 = create_real_test_pdf(["Content of Document 1"])
        pdf2 = create_real_test_pdf(["Content of Document 2"])
        pdf3 = create_real_test_pdf(["Content of Document 3"])

        merged_bytes = PDFService.merge_pdfs([pdf1, pdf2, pdf3])
        assert merged_bytes.startswith(b"%PDF"), "Merged document must start with %PDF magic bytes"

        doc = fitz.open(stream=merged_bytes, filetype="pdf")
        assert len(doc) == 3, "Merged document must contain 3 pages"
        assert "Document 1" in doc[0].get_text()
        assert "Document 2" in doc[1].get_text()
        assert "Document 3" in doc[2].get_text()
        doc.close()

    def test_split_real_pdf_into_chunks(self):
        pdf = create_real_test_pdf(["P1", "P2", "P3", "P4"])
        chunks = PDFService.split_pdf(pdf, pages_per_split=1)
        assert len(chunks) == 4, "Must split 4-page PDF into 4 single-page PDFs"

        for idx, chunk in enumerate(chunks, start=1):
            doc = fitz.open(stream=chunk, filetype="pdf")
            assert len(doc) == 1
            assert f"P{idx}" in doc[0].get_text()
            doc.close()

    def test_split_real_pdf_by_page_ranges(self):
        pdf = create_real_test_pdf(["Page 1", "Page 2", "Page 3", "Page 4"])
        chunks = PDFService.split_pdf_by_ranges(pdf, [(1, 2), (3, 4)])
        assert len(chunks) == 2

        doc1 = fitz.open(stream=chunks[0], filetype="pdf")
        assert len(doc1) == 2
        assert "Page 1" in doc1[0].get_text()
        assert "Page 2" in doc1[1].get_text()
        doc1.close()

    def test_split_real_pdf_even_odd(self):
        pdf = create_real_test_pdf(["Odd 1", "Even 2", "Odd 3", "Even 4"])
        results = PDFService.split_pdf_even_odd(pdf)
        assert len(results) == 2
        assert results[0][0] == "odd"
        assert results[1][0] == "even"

        doc_odd = fitz.open(stream=results[0][1], filetype="pdf")
        assert len(doc_odd) == 2
        assert "Odd 1" in doc_odd[0].get_text()
        assert "Odd 3" in doc_odd[1].get_text()
        doc_odd.close()

    def test_extract_specific_pages_from_real_pdf(self):
        # 0-indexed page numbers [0, 2] extracts Page 1 and Page 3
        pdf = create_real_test_pdf(["First Page", "Second Page", "Third Page"])
        extracted_bytes = PDFService.extract_pages(pdf, [0, 2])

        doc = fitz.open(stream=extracted_bytes, filetype="pdf")
        assert len(doc) == 2
        assert "First Page" in doc[0].get_text()
        assert "Third Page" in doc[1].get_text()
        assert "Second Page" not in doc[0].get_text() and "Second Page" not in doc[1].get_text()
        doc.close()

    def test_organize_and_reorder_real_pdf_pages(self):
        pdf = create_real_test_pdf(["Alpha", "Beta", "Gamma"])
        # Reorder to Gamma (3), Alpha (1), Beta (2) using 1-indexed organize_pdf specs
        reordered_bytes = PDFService.organize_pdf(pdf, [{"page": 3}, {"page": 1}, {"page": 2}])

        doc = fitz.open(stream=reordered_bytes, filetype="pdf")
        assert len(doc) == 3
        assert "Gamma" in doc[0].get_text()
        assert "Alpha" in doc[1].get_text()
        assert "Beta" in doc[2].get_text()
        doc.close()

    def test_rotate_real_pdf_pages(self):
        pdf = create_real_test_pdf(["Rotate me 90 degrees"])
        rotated_bytes = PDFService.rotate_pdf(pdf, rotation=90)

        doc = fitz.open(stream=rotated_bytes, filetype="pdf")
        assert doc[0].rotation == 90
        doc.close()

    def test_crop_real_pdf_margins(self):
        pdf = create_real_test_pdf(["Crop this document margin"])
        cropped_bytes = PDFService.crop_pdf(pdf, margin_pt=36.0)

        doc_orig = fitz.open(stream=pdf, filetype="pdf")
        doc_crop = fitz.open(stream=cropped_bytes, filetype="pdf")

        rect_orig = doc_orig[0].rect
        rect_crop = doc_crop[0].rect

        assert rect_crop.width < rect_orig.width
        assert rect_crop.height < rect_orig.height
        doc_orig.close()
        doc_crop.close()

    def test_watermark_real_pdf(self):
        pdf = create_real_test_pdf(["Proprietary Document"])
        watermarked_bytes = PDFService.add_watermark(pdf, "TOP SECRET CONFIDENTIAL")

        doc = fitz.open(stream=watermarked_bytes, filetype="pdf")
        text = doc[0].get_text()
        assert "TOP SECRET CONFIDENTIAL" in text
        doc.close()

    def test_password_protect_and_unlock_real_pdf(self):
        pdf = create_real_test_pdf(["Highly Sensitive Financial Audit"])
        password = "SecureProdPassword123!"

        # 1. Protect
        protected_bytes = PDFService.protect_pdf(pdf, password)
        doc_locked = fitz.open(stream=protected_bytes, filetype="pdf")
        assert doc_locked.is_encrypted is True
        doc_locked.close()

        # 2. Unlock with correct password
        unlocked_bytes = PDFService.unlock_pdf(protected_bytes, password)
        doc_unlocked = fitz.open(stream=unlocked_bytes, filetype="pdf")
        assert doc_unlocked.is_encrypted is False
        assert "Financial Audit" in doc_unlocked[0].get_text()
        doc_unlocked.close()

        # 3. Invalid password raises ValueError
        with pytest.raises(ValueError):
            PDFService.unlock_pdf(protected_bytes, "WrongPassword!")

    def test_pdf_to_images_and_images_to_pdf_roundtrip(self):
        pdf = create_real_test_pdf(["Page One Images", "Page Two Images"])

        # 1. Convert PDF pages to real PNG images
        images = PDFService.pdf_to_images(pdf, dpi=150, fmt="PNG")
        assert len(images) == 2
        for img_bytes in images:
            assert img_bytes.startswith(b"\x89PNG\r\n\x1a\n"), "Must output valid PNG magic bytes"

        # 2. Convert images back into PDF
        reconstructed_pdf = PDFService.images_to_pdf(images)
        doc = fitz.open(stream=reconstructed_pdf, filetype="pdf")
        assert len(doc) == 2
        doc.close()

    def test_pdf_to_text_extraction(self):
        pdf = create_real_test_pdf(["Extracted Header and Paragraph Content"])
        text = PDFService.pdf_to_text(pdf)
        assert "Extracted Header" in text
        assert "Page 1" in text

    def test_real_pii_redaction_on_pdf(self):
        sensitive_text = "Customer SSN is 987-65-4321 and contact email is alice@enterprise.org"
        pdf = create_real_test_pdf([sensitive_text])

        # Scan and locate exact bounding boxes
        detected = PIIRedactionService.scan_pdf_for_pii(pdf)
        assert len(detected) >= 1

        # Execute real PII permanent redaction
        redacted_bytes = PIIRedactionService.apply_redactions(pdf, detected)

        doc = fitz.open(stream=redacted_bytes, filetype="pdf")
        page_text = doc[0].get_text()
        assert "987-65-4321" not in page_text, "SSN must be permanently redacted from text"
        assert "alice@enterprise.org" not in page_text, "Email must be permanently redacted from text"
        doc.close()


# ─────────────────────────────────────────────────────────────────────────────
# 2. Real FFmpeg Audio Processing Integration Tests (Zero Mocks)
# ─────────────────────────────────────────────────────────────────────────────


class TestRealFFmpegAudioProcessing:
    """Verifies actual audio encoding, cutting, compression, and volume via FFmpeg."""

    @pytest.fixture(scope="class")
    def sample_wav(self):
        return create_real_audio_bytes(duration_sec=2, fmt="wav")

    def test_convert_real_audio_format_wav_to_mp3_and_aac(self, sample_wav):
        # WAV -> MP3
        mp3_bytes = AudioService.convert_format(sample_wav, input_format="wav", output_format="mp3")
        assert len(mp3_bytes) > 500
        assert mp3_bytes.startswith(b"ID3") or b"\xff\xfb" in mp3_bytes[:10] or b"\xff\xf3" in mp3_bytes[:10]

        # WAV -> AAC
        aac_bytes = AudioService.convert_format(sample_wav, input_format="wav", output_format="aac")
        assert len(aac_bytes) > 500

    def test_cut_real_audio(self, sample_wav):
        # Cut 0.5s to 1.5s
        cut_bytes = AudioService.cut_audio(
            sample_wav, start_seconds=0.5, end_seconds=1.5, input_format="wav", output_format="wav"
        )
        assert len(cut_bytes) > 0
        # Cut audio should be smaller than original 2-second audio
        assert len(cut_bytes) < len(sample_wav)

    def test_compress_real_audio(self, sample_wav):
        # Convert to high-bitrate MP3 then compress to lower bitrate
        mp3_hi = AudioService.convert_format(sample_wav, input_format="wav", output_format="mp3", bitrate="320k")
        mp3_lo = AudioService.compress_audio(mp3_hi, input_format="mp3", bitrate="64k")
        assert len(mp3_lo) > 0

    def test_adjust_real_audio_volume(self, sample_wav):
        # Adjust volume by -6dB
        adjusted_bytes = AudioService.change_volume(sample_wav, db_change=-6.0, input_format="wav")
        assert len(adjusted_bytes) > 0

    def test_audio_fade_in_and_fade_out(self, sample_wav):
        faded_in = AudioService.fade_in(sample_wav, duration_ms=500, input_format="wav")
        assert len(faded_in) > 0

        faded_out = AudioService.fade_out(sample_wav, duration_ms=500, input_format="wav")
        assert len(faded_out) > 0

    def test_merge_real_audio_clips(self):
        clip1 = create_real_audio_bytes(duration_sec=1, fmt="wav")
        clip2 = create_real_audio_bytes(duration_sec=1, fmt="wav")

        merged = AudioService.merge_audio([clip1, clip2], formats=["wav", "wav"], output_format="wav")
        assert len(merged) > len(clip1), "Merged audio must contain combined stream duration"


# ─────────────────────────────────────────────────────────────────────────────
# 3. Real FFmpeg Video Processing Integration Tests (Zero Mocks)
# ─────────────────────────────────────────────────────────────────────────────


class TestRealFFmpegVideoProcessing:
    """Verifies actual video transcoding, audio extraction, trimming, and GIF creation via FFmpeg."""

    @pytest.fixture(scope="class")
    def sample_mp4(self):
        return create_real_video_bytes(duration_sec=2)

    def test_cut_real_video(self, sample_mp4):
        # Cut 0.5s to 1.5s
        cut_video = VideoService.cut_video(sample_mp4, start_seconds=0.5, end_seconds=1.5, video_format="mp4")
        assert len(cut_video) > 500
        assert b"ftyp" in cut_video[:100], "Must be a valid MP4 container"

    def test_extract_audio_from_real_video(self, sample_mp4):
        # Extract MP3 audio track from the synthesized video
        extracted_audio = VideoService.extract_audio(sample_mp4, audio_format="mp3", video_format="mp4")
        assert len(extracted_audio) > 500

    def test_generate_animated_gif_from_real_video(self, sample_mp4):
        # Convert video segment into an animated GIF
        gif_bytes = VideoService.video_to_gif(sample_mp4, video_format="mp4", fps=10, width=160)
        assert gif_bytes.startswith(b"GIF89a") or gif_bytes.startswith(b"GIF87a"), "Must output valid GIF magic bytes"

    def test_compress_real_video(self, sample_mp4):
        compressed_video = VideoService.compress_video(sample_mp4, crf=32, video_format="mp4")
        assert len(compressed_video) > 500
        assert b"ftyp" in compressed_video[:100]

    def test_merge_real_videos(self):
        vid1 = create_real_video_bytes(duration_sec=1)
        vid2 = create_real_video_bytes(duration_sec=1)

        merged_video = VideoService.merge_videos([vid1, vid2], video_format="mp4")
        assert len(merged_video) > 1000
        assert b"ftyp" in merged_video[:100]

    def test_extract_video_frames(self, sample_mp4):
        frames = VideoService.extract_frames(sample_mp4, video_format="mp4", fps=1.0)
        assert len(frames) >= 1
        assert frames[0].startswith(b"\xff\xd8"), "Frame must be valid JPEG image"

    def test_remove_audio_from_video(self, sample_mp4):
        muted_video = VideoService.remove_audio(sample_mp4, video_format="mp4")
        assert len(muted_video) > 500
        assert b"ftyp" in muted_video[:100]
