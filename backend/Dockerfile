FROM python:3.15-slim

WORKDIR /app

# Install system dependencies
# - ffmpeg: audio/video processing
# - libsm6, libxext6: OpenCV dependencies
# - tesseract-ocr: OCR engine
# - tesseract-ocr-all: all language packs
# - poppler-utils: PDF utilities (pdfinfo, pdftoppm)
# - libpq-dev, gcc: PostgreSQL client library + C compiler
# - libmagic1: MIME type detection (python-magic)
# - curl: used by HEALTHCHECK
RUN apt-get update && apt-get install -y --no-install-recommends \
    build-essential \
    ffmpeg \
    libsm6 \
    libxext6 \
    tesseract-ocr \
    tesseract-ocr-all \
    poppler-utils \
    libpq-dev \
    gcc \
    libmagic1 \
    curl \
    && rm -rf /var/lib/apt/lists/*

# Copy requirements and install Python dependencies
COPY requirements.txt .
RUN pip install --no-cache-dir --upgrade pip && \
    pip install --no-cache-dir -r requirements.txt

# Copy source code
COPY . .

# Create a non-root user for security
RUN addgroup --system docuflow && \
    adduser --system --ingroup docuflow --no-create-home docuflow && \
    mkdir -p /app/uploads /app/storage && \
    chown -R docuflow:docuflow /app

USER docuflow

EXPOSE 8000

# Healthcheck: poll /health every 30s, fail after 3 consecutive misses
HEALTHCHECK --interval=30s --timeout=10s --retries=3 --start-period=40s \
    CMD curl -f http://127.0.0.1:${PORT:-8000}/health || exit 1

# Default: production uvicorn (no --reload)
# Honor Railway/platform dynamic PORT, WEB_CONCURRENCY (1 worker default fits Railway memory limits), and edge TLS headers.
# Override CMD in docker-compose.yml for development reload behaviour
CMD ["sh", "-c", "uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000} --workers ${WEB_CONCURRENCY:-1} --proxy-headers --forwarded-allow-ips='*'"]
