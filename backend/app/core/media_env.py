"""
ConvertXAI — Media Environment & Runtime Dependency Initializer
Configures platform-level binaries (FFmpeg) and audio codecs cleanly with structured logging.
"""

import logging
import os
import shutil
import sys

logger = logging.getLogger("convertxai.media_env")


def configure_media_environment() -> None:
    """
    Initialize runtime audio and video toolchains:
    1. Sets audioop fallback for Python 3.13+.
    2. Registers bundled imageio-ffmpeg executable in system PATH and pydub converter.
    """
    # 1. Ensure audioop compatibility for Python 3.13+
    try:
        import audioop

        if "pyaudioop" not in sys.modules:
            sys.modules["pyaudioop"] = audioop
    except ImportError:
        logger.debug("Native audioop not found; pyaudioop compatibility layer not required.")

    # 3. OpenMP multi-runtime initialization safety guard (e.g. for Windows PyTorch/Pillow/libgomp coexistence)
    if "KMP_DUPLICATE_LIB_OK" not in os.environ:
        os.environ["KMP_DUPLICATE_LIB_OK"] = "TRUE"
    try:
        import imageio_ffmpeg

        ffmpeg_exe = imageio_ffmpeg.get_ffmpeg_exe()
        if ffmpeg_exe and os.path.exists(ffmpeg_exe):
            bin_dir = os.path.dirname(ffmpeg_exe)
            current_path = os.environ.get("PATH", "")
            if bin_dir not in current_path:
                os.environ["PATH"] = bin_dir + os.pathsep + current_path

            # Provide standard 'ffmpeg.exe' alias if named differently in vendor directory
            alias_exe = os.path.join(bin_dir, "ffmpeg.exe")
            if not os.path.exists(alias_exe):
                try:
                    shutil.copy2(ffmpeg_exe, alias_exe)
                except OSError as copy_err:
                    logger.debug("Could not copy ffmpeg alias executable: %s", copy_err)

            # Bind converter directly to pydub if installed
            try:
                from pydub import AudioSegment

                setattr(AudioSegment, "converter", ffmpeg_exe)  # noqa: B010
                setattr(AudioSegment, "ffmpeg", ffmpeg_exe)  # noqa: B010
            except ImportError:
                logger.debug("pydub not installed; skipped AudioSegment ffmpeg binding.")
    except ImportError:
        logger.warning("imageio_ffmpeg package not found. System ffmpeg will be relied upon.")
    except Exception as exc:
        logger.warning("Unexpected error during media toolchain initialization: %s", exc)
