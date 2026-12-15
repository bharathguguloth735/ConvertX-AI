"""
ConvertXAI — Audio Service
Robust, high-performance audio processing powered directly by FFmpeg.
Compatible with Python 3.13+ (no pyaudioop/audioop/ffprobe failures).
"""

import os
import re
import shutil
import subprocess
import sys
import tempfile
from typing import List, Optional

# ─── Python 3.13+ pyaudioop / audioop compatibility polyfill ─────────────────
try:
    import audioop

    if "pyaudioop" not in sys.modules:
        sys.modules["pyaudioop"] = audioop
except ImportError:
    import importlib

    for _name in ("audioop_lts", "pyaudioop"):
        try:
            _mod = importlib.import_module(_name)
            sys.modules["audioop"] = _mod
            sys.modules["pyaudioop"] = _mod
            break
        except ImportError:
            pass


class AudioService:
    """Handles all audio processing operations using direct, robust FFmpeg."""

    @staticmethod
    def _get_ffmpeg() -> str:
        """Locate ffmpeg executable from imageio_ffmpeg, PATH, or environment."""
        try:
            import imageio_ffmpeg

            exe = imageio_ffmpeg.get_ffmpeg_exe()
            if exe and os.path.exists(exe):
                # Ensure directory is in PATH and ffmpeg.exe alias exists
                bin_dir = os.path.dirname(exe)
                if bin_dir not in os.environ.get("PATH", ""):
                    os.environ["PATH"] = bin_dir + os.pathsep + os.environ.get("PATH", "")
                alias_exe = os.path.join(bin_dir, "ffmpeg.exe")
                if not os.path.exists(alias_exe):
                    try:
                        shutil.copy2(exe, alias_exe)
                    except Exception:
                        pass
                return exe
        except Exception:
            pass

        which_path = shutil.which("ffmpeg")
        if which_path:
            return which_path
        return "ffmpeg"

    @staticmethod
    def _get_codec_flags(output_format: str, bitrate: Optional[str] = None) -> List[str]:
        """Return optimal FFmpeg audio encoder flags for given format."""
        fmt = output_format.lower().lstrip(".")
        flags = []
        if fmt == "mp3":
            flags.extend(["-c:a", "libmp3lame"])
            if bitrate:
                flags.extend(["-b:a", bitrate])
            else:
                flags.extend(["-q:a", "2"])
        elif fmt == "wav":
            flags.extend(["-c:a", "pcm_s16le"])
        elif fmt in ("aac", "m4a"):
            flags.extend(["-c:a", "aac"])
            if bitrate:
                flags.extend(["-b:a", bitrate])
            else:
                flags.extend(["-b:a", "192k"])
        elif fmt == "ogg":
            flags.extend(["-c:a", "libvorbis"])
            if bitrate:
                flags.extend(["-b:a", bitrate])
            else:
                flags.extend(["-q:a", "5"])
        elif fmt == "flac":
            flags.extend(["-c:a", "flac"])
        elif fmt == "opus":
            flags.extend(["-c:a", "libopus"])
            if bitrate:
                flags.extend(["-b:a", bitrate])
        elif bitrate:
            flags.extend(["-b:a", bitrate])
        return flags

    @staticmethod
    def _run_ffmpeg(args: List[str], input_bytes: bytes, input_ext: str = ".mp3", output_ext: str = ".mp3") -> bytes:
        """Run an FFmpeg command on input bytes, return output bytes."""
        ffmpeg_bin = AudioService._get_ffmpeg()
        if not input_ext.startswith("."):
            input_ext = f".{input_ext}"
        if not output_ext.startswith("."):
            output_ext = f".{output_ext}"

        with tempfile.TemporaryDirectory() as tmpdir:
            in_path = os.path.join(tmpdir, f"input{input_ext}")
            out_path = os.path.join(tmpdir, f"output{output_ext}")

            with open(in_path, "wb") as f:
                f.write(input_bytes)

            cmd = [ffmpeg_bin, "-y", "-i", in_path] + args + [out_path]
            result = subprocess.run(cmd, capture_output=True, timeout=300)
            if result.returncode != 0:
                err = result.stderr.decode("utf-8", errors="replace")[:600]
                raise RuntimeError(f"FFmpeg audio processing failed: {err}")

            if not os.path.exists(out_path) or os.path.getsize(out_path) == 0:
                raise RuntimeError("FFmpeg completed but output audio file is empty.")

            with open(out_path, "rb") as f:
                return f.read()

    @staticmethod
    def cut_audio(
        audio_bytes: bytes,
        start_seconds: float,
        end_seconds: float,
        input_format: str = "mp3",
        output_format: str = "mp3",
    ) -> bytes:
        """Cut audio from start to end time with accurate timing."""
        in_fmt = input_format.lower().lstrip(".")
        out_fmt = output_format.lower().lstrip(".")
        start = max(0.0, float(start_seconds))
        end = max(start + 0.1, float(end_seconds))
        duration = end - start

        ffmpeg_bin = AudioService._get_ffmpeg()
        with tempfile.TemporaryDirectory() as tmpdir:
            in_path = os.path.join(tmpdir, f"input.{in_fmt}")
            out_path = os.path.join(tmpdir, f"output.{out_fmt}")
            with open(in_path, "wb") as f:
                f.write(audio_bytes)

            codec_flags = AudioService._get_codec_flags(out_fmt)
            cmd = (
                [
                    ffmpeg_bin,
                    "-y",
                    "-ss",
                    f"{start:.3f}",
                    "-i",
                    in_path,
                    "-t",
                    f"{duration:.3f}",
                ]
                + codec_flags
                + [out_path]
            )

            result = subprocess.run(cmd, capture_output=True, timeout=300)
            if result.returncode != 0:
                err = result.stderr.decode("utf-8", errors="replace")[:500]
                raise RuntimeError(f"FFmpeg audio cut failed: {err}")

            with open(out_path, "rb") as f:
                return f.read()

    @staticmethod
    def merge_audio(
        audio_bytes_list: List[bytes], formats: Optional[List[str]] = None, output_format: str = "mp3"
    ) -> bytes:
        """Merge multiple audio files into one."""
        if not audio_bytes_list:
            raise ValueError("No audio files provided")
        out_fmt = output_format.lower().lstrip(".")
        formats = formats or ["mp3"] * len(audio_bytes_list)

        ffmpeg_bin = AudioService._get_ffmpeg()
        with tempfile.TemporaryDirectory() as tmpdir:
            inputs_cmd = []
            filter_inputs = []
            for i, (b, fmt) in enumerate(zip(audio_bytes_list, formats)):
                f_ext = fmt.lower().lstrip(".")
                p = os.path.join(tmpdir, f"input_{i}.{f_ext}")
                with open(p, "wb") as f:
                    f.write(b)
                inputs_cmd.extend(["-i", p])
                filter_inputs.append(f"[{i}:a]")

            filter_complex = f"{''.join(filter_inputs)}concat=n={len(audio_bytes_list)}:v=0:a=1[out]"
            out_path = os.path.join(tmpdir, f"output.{out_fmt}")
            codec_flags = AudioService._get_codec_flags(out_fmt)

            cmd = (
                [ffmpeg_bin, "-y"]
                + inputs_cmd
                + ["-filter_complex", filter_complex, "-map", "[out]"]
                + codec_flags
                + [out_path]
            )

            result = subprocess.run(cmd, capture_output=True, timeout=300)
            if result.returncode != 0:
                err = result.stderr.decode("utf-8", errors="replace")[:500]
                raise RuntimeError(f"FFmpeg audio merge failed: {err}")

            with open(out_path, "rb") as f:
                return f.read()

    @staticmethod
    def split_audio(
        audio_bytes: bytes, input_format: str = "mp3", segment_seconds: float = 60, output_format: str = "mp3"
    ) -> List[bytes]:
        """Split audio into segments of given duration."""
        info = AudioService.get_audio_info(audio_bytes, input_format)
        total_duration = info.get("duration_seconds", 0)
        if total_duration <= 0:
            total_duration = 300.0
        segments = []
        current = 0.0
        while current < total_duration:
            end = min(current + segment_seconds, total_duration)
            seg = AudioService.cut_audio(audio_bytes, current, end, input_format, output_format)
            segments.append(seg)
            current = end
        return segments

    @staticmethod
    def compress_audio(audio_bytes: bytes, input_format: str = "mp3", bitrate: str = "128k") -> bytes:
        """Compress audio by reducing bitrate."""
        in_fmt = input_format.lower().lstrip(".")
        codec_flags = ["-c:a", "libmp3lame", "-b:a", bitrate]
        return AudioService._run_ffmpeg(codec_flags, audio_bytes, f".{in_fmt}", ".mp3")

    @staticmethod
    def convert_format(audio_bytes: bytes, input_format: str, output_format: str, bitrate: str = "192k") -> bytes:
        """Convert audio from one format to another."""
        in_fmt = input_format.lower().lstrip(".")
        out_fmt = output_format.lower().lstrip(".")
        codec_flags = AudioService._get_codec_flags(out_fmt, bitrate)
        return AudioService._run_ffmpeg(codec_flags, audio_bytes, f".{in_fmt}", f".{out_fmt}")

    @staticmethod
    def change_speed(audio_bytes: bytes, speed: float = 1.5, input_format: str = "mp3") -> bytes:
        """Change audio playback speed without changing pitch using atempo filter."""
        in_fmt = input_format.lower().lstrip(".")
        speed = max(0.5, min(2.0, float(speed)))
        codec_flags = ["-filter:a", f"atempo={speed}"] + AudioService._get_codec_flags(in_fmt)
        return AudioService._run_ffmpeg(codec_flags, audio_bytes, f".{in_fmt}", f".{in_fmt}")

    @staticmethod
    def change_volume(audio_bytes: bytes, db_change: float = 6.0, input_format: str = "mp3") -> bytes:
        """Change audio volume by decibels."""
        in_fmt = input_format.lower().lstrip(".")
        codec_flags = ["-filter:a", f"volume={db_change}dB"] + AudioService._get_codec_flags(in_fmt)
        return AudioService._run_ffmpeg(codec_flags, audio_bytes, f".{in_fmt}", f".{in_fmt}")

    @staticmethod
    def fade_in(audio_bytes: bytes, duration_ms: int = 3000, input_format: str = "mp3") -> bytes:
        """Apply fade in effect."""
        in_fmt = input_format.lower().lstrip(".")
        dur_s = max(0.1, duration_ms / 1000.0)
        codec_flags = ["-filter:a", f"afade=t=in:ss=0:d={dur_s:.3f}"] + AudioService._get_codec_flags(in_fmt)
        return AudioService._run_ffmpeg(codec_flags, audio_bytes, f".{in_fmt}", f".{in_fmt}")

    @staticmethod
    def fade_out(audio_bytes: bytes, duration_ms: int = 3000, input_format: str = "mp3") -> bytes:
        """Apply fade out effect."""
        in_fmt = input_format.lower().lstrip(".")
        info = AudioService.get_audio_info(audio_bytes, in_fmt)
        total_dur = max(0.5, info.get("duration_seconds", 5.0))
        dur_s = max(0.1, min(total_dur, duration_ms / 1000.0))
        start_s = max(0.0, total_dur - dur_s)
        codec_flags = ["-filter:a", f"afade=t=out:st={start_s:.3f}:d={dur_s:.3f}"] + AudioService._get_codec_flags(
            in_fmt
        )
        return AudioService._run_ffmpeg(codec_flags, audio_bytes, f".{in_fmt}", f".{in_fmt}")

    @staticmethod
    def extract_from_video(video_bytes: bytes, video_format: str = "mp4", output_format: str = "mp3") -> bytes:
        """Extract audio track from a video file."""
        v_fmt = video_format.lower().lstrip(".")
        out_fmt = output_format.lower().lstrip(".")
        ffmpeg_bin = AudioService._get_ffmpeg()
        with tempfile.TemporaryDirectory() as tmpdir:
            in_path = os.path.join(tmpdir, f"input.{v_fmt}")
            out_path = os.path.join(tmpdir, f"output.{out_fmt}")
            with open(in_path, "wb") as f:
                f.write(video_bytes)

            codec_flags = AudioService._get_codec_flags(out_fmt)
            cmd = [ffmpeg_bin, "-y", "-i", in_path, "-vn"] + codec_flags + [out_path]
            result = subprocess.run(cmd, capture_output=True, timeout=600)
            if result.returncode != 0:
                err = result.stderr.decode("utf-8", errors="replace")[:500]
                raise RuntimeError(f"FFmpeg audio extraction failed: {err}")

            with open(out_path, "rb") as f:
                return f.read()

    @staticmethod
    def get_audio_info(audio_bytes: bytes, input_format: str = "mp3") -> dict:
        """Get audio metadata: duration, channels, sample rate, bitrate using FFmpeg."""
        in_fmt = input_format.lower().lstrip(".")
        ffmpeg_bin = AudioService._get_ffmpeg()
        with tempfile.TemporaryDirectory() as tmpdir:
            in_path = os.path.join(tmpdir, f"input.{in_fmt}")
            with open(in_path, "wb") as f:
                f.write(audio_bytes)

            cmd = [ffmpeg_bin, "-i", in_path]
            result = subprocess.run(cmd, capture_output=True, text=True, timeout=30)
            err = result.stderr or ""

            dur = 0.0
            dur_m = re.search(r"Duration:\s*(\d+):(\d+):([\d\.]+)", err)
            if dur_m:
                dur = float(dur_m.group(1)) * 3600 + float(dur_m.group(2)) * 60 + float(dur_m.group(3))

            sample_rate = 44100
            rate_m = re.search(r"(\d+)\s*Hz", err)
            if rate_m:
                sample_rate = int(rate_m.group(1))

            channels = 2 if ("stereo" in err or "2 channels" in err) else 1

            bitrate = 128000
            br_m = re.search(r"bitrate:\s*(\d+)\s*kb/s", err)
            if br_m:
                bitrate = int(br_m.group(1)) * 1000

            return {
                "duration_seconds": round(dur, 2),
                "channels": channels,
                "sample_rate": sample_rate,
                "sample_width": 2,
                "bitrate_estimate": bitrate,
            }
