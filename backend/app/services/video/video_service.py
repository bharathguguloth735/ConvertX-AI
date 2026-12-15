"""
ConvertXAI — Video Service
All video processing using FFmpeg.
"""

import os
import subprocess
import tempfile
from typing import List, Optional

from app.services.audio.audio_service import AudioService


class VideoService:
    """Handles all video processing operations using FFmpeg."""

    @staticmethod
    def _ffmpeg(args: List[str], timeout: int = 600) -> None:
        """Run an FFmpeg command, raise on failure."""
        ffmpeg_bin = AudioService._get_ffmpeg()
        result = subprocess.run([ffmpeg_bin, "-y"] + args, capture_output=True, timeout=timeout)
        if result.returncode != 0:
            raise RuntimeError(f"FFmpeg error: {result.stderr.decode('utf-8', errors='replace')[:500]}")

    @staticmethod
    def cut_video(video_bytes: bytes, start_seconds: float, end_seconds: float, video_format: str = "mp4") -> bytes:
        """Cut video between start and end time."""
        with tempfile.TemporaryDirectory() as tmpdir:
            in_path = os.path.join(tmpdir, f"input.{video_format}")
            out_path = os.path.join(tmpdir, f"output.{video_format}")
            with open(in_path, "wb") as f:
                f.write(video_bytes)
            duration = end_seconds - start_seconds
            VideoService._ffmpeg(
                ["-ss", str(start_seconds), "-i", in_path, "-t", str(duration), "-c", "copy", out_path]
            )
            with open(out_path, "rb") as f:
                return f.read()

    @staticmethod
    def merge_videos(video_bytes_list: List[bytes], video_format: str = "mp4") -> bytes:
        """Merge multiple videos into one, with fallback to re-encoding concat if streams differ."""
        if not video_bytes_list:
            raise ValueError("No video files provided")
        if len(video_bytes_list) == 1:
            return video_bytes_list[0]

        out_fmt = video_format.lower().lstrip(".")
        with tempfile.TemporaryDirectory() as tmpdir:
            concat_list = os.path.join(tmpdir, "concat.txt")
            out_path = os.path.join(tmpdir, f"output.{out_fmt}")
            lines = []
            inputs = []
            for i, vb in enumerate(video_bytes_list):
                path = os.path.join(tmpdir, f"input_{i}.{out_fmt}")
                with open(path, "wb") as f:
                    f.write(vb)
                lines.append(f"file '{path}'")
                inputs.append(path)
            with open(concat_list, "w") as f:
                f.write("\n".join(lines))

            # First try stream copy
            try:
                VideoService._ffmpeg(["-f", "concat", "-safe", "0", "-i", concat_list, "-c", "copy", out_path])
                if os.path.exists(out_path) and os.path.getsize(out_path) > 0:
                    with open(out_path, "rb") as f:
                        return f.read()
            except Exception:
                pass

            # Fallback to re-encoding filter_complex concat
            cmd_inputs = []
            filter_segments = []
            for i, p in enumerate(inputs):
                cmd_inputs.extend(["-i", p])
                filter_segments.append(f"[{i}:v][{i}:a]")

            filter_complex = f"{''.join(filter_segments)}concat=n={len(inputs)}:v=1:a=1[v][a]"
            VideoService._ffmpeg(
                cmd_inputs
                + [
                    "-filter_complex",
                    filter_complex,
                    "-map",
                    "[v]",
                    "-map",
                    "[a]",
                    "-c:v",
                    "libx264",
                    "-c:a",
                    "aac",
                    out_path,
                ]
            )
            with open(out_path, "rb") as f:
                return f.read()

    @staticmethod
    def convert_video(video_bytes: bytes, input_format: str, output_format: str) -> bytes:
        """Convert video from input format to target output format."""
        in_fmt = input_format.lower().lstrip(".")
        out_fmt = output_format.lower().lstrip(".")
        with tempfile.TemporaryDirectory() as tmpdir:
            in_path = os.path.join(tmpdir, f"input.{in_fmt}")
            out_path = os.path.join(tmpdir, f"output.{out_fmt}")
            with open(in_path, "wb") as f:
                f.write(video_bytes)

            args = ["-i", in_path]
            if out_fmt == "webm":
                args.extend(["-c:v", "libvpx-vp9", "-c:a", "libopus"])
            elif out_fmt == "avi":
                args.extend(["-c:v", "mpeg4", "-c:a", "mp3"])
            elif out_fmt == "mov":
                args.extend(["-c:v", "libx264", "-c:a", "aac"])
            elif out_fmt == "mkv":
                args.extend(["-c:v", "libx264", "-c:a", "aac"])
            else:
                args.extend(["-c:v", "libx264", "-c:a", "aac", "-movflags", "+faststart"])

            args.append(out_path)
            VideoService._ffmpeg(args)
            with open(out_path, "rb") as f:
                return f.read()

    @staticmethod
    def compress_video(
        video_bytes: bytes, crf: int = 28, video_format: str = "mp4", resolution: Optional[str] = None
    ) -> bytes:
        """Compress video using H.264 with given CRF (lower = better quality)."""
        with tempfile.TemporaryDirectory() as tmpdir:
            in_path = os.path.join(tmpdir, f"input.{video_format}")
            out_path = os.path.join(tmpdir, f"output.{video_format}")
            with open(in_path, "wb") as f:
                f.write(video_bytes)
            args = ["-i", in_path, "-vcodec", "libx264", "-crf", str(crf)]
            if resolution:
                args += ["-vf", f"scale={resolution}"]
            args += ["-preset", "fast", "-movflags", "+faststart", out_path]
            VideoService._ffmpeg(args)
            with open(out_path, "rb") as f:
                return f.read()

    @staticmethod
    def extract_audio(video_bytes: bytes, video_format: str = "mp4", audio_format: str = "mp3") -> bytes:
        """Extract audio from video."""
        with tempfile.TemporaryDirectory() as tmpdir:
            in_path = os.path.join(tmpdir, f"input.{video_format}")
            out_path = os.path.join(tmpdir, f"output.{audio_format}")
            with open(in_path, "wb") as f:
                f.write(video_bytes)
            VideoService._ffmpeg(["-i", in_path, "-vn", "-acodec", "libmp3lame", out_path])
            with open(out_path, "rb") as f:
                return f.read()

    @staticmethod
    def video_to_gif(video_bytes: bytes, video_format: str = "mp4", fps: int = 10, width: int = 480) -> bytes:
        """Convert video to GIF."""
        with tempfile.TemporaryDirectory() as tmpdir:
            in_path = os.path.join(tmpdir, f"input.{video_format}")
            out_path = os.path.join(tmpdir, "output.gif")
            palette_path = os.path.join(tmpdir, "palette.png")
            with open(in_path, "wb") as f:
                f.write(video_bytes)
            # Generate palette for better quality
            VideoService._ffmpeg(
                ["-i", in_path, "-vf", f"fps={fps},scale={width}:-1:flags=lanczos,palettegen", palette_path]
            )
            VideoService._ffmpeg(
                [
                    "-i",
                    in_path,
                    "-i",
                    palette_path,
                    "-filter_complex",
                    f"fps={fps},scale={width}:-1:flags=lanczos[x];[x][1:v]paletteuse",
                    out_path,
                ]
            )
            with open(out_path, "rb") as f:
                return f.read()

    @staticmethod
    def extract_frames(video_bytes: bytes, video_format: str = "mp4", fps: float = 1.0) -> List[bytes]:
        """Extract frames from video at given FPS."""
        with tempfile.TemporaryDirectory() as tmpdir:
            in_path = os.path.join(tmpdir, f"input.{video_format}")
            frame_pattern = os.path.join(tmpdir, "frame_%04d.jpg")
            with open(in_path, "wb") as f:
                f.write(video_bytes)
            VideoService._ffmpeg(["-i", in_path, "-vf", f"fps={fps}", frame_pattern])
            frames = []
            for fname in sorted(os.listdir(tmpdir)):
                if fname.startswith("frame_") and fname.endswith(".jpg"):
                    with open(os.path.join(tmpdir, fname), "rb") as f:
                        frames.append(f.read())
            return frames

    @staticmethod
    def remove_audio(video_bytes: bytes, video_format: str = "mp4") -> bytes:
        """Remove audio track from video."""
        with tempfile.TemporaryDirectory() as tmpdir:
            in_path = os.path.join(tmpdir, f"input.{video_format}")
            out_path = os.path.join(tmpdir, f"output.{video_format}")
            with open(in_path, "wb") as f:
                f.write(video_bytes)
            VideoService._ffmpeg(["-i", in_path, "-an", "-c:v", "copy", out_path])
            with open(out_path, "rb") as f:
                return f.read()

    @staticmethod
    def change_speed(video_bytes: bytes, speed: float = 2.0, video_format: str = "mp4") -> bytes:
        """Change video playback speed."""
        with tempfile.TemporaryDirectory() as tmpdir:
            in_path = os.path.join(tmpdir, f"input.{video_format}")
            out_path = os.path.join(tmpdir, f"output.{video_format}")
            with open(in_path, "wb") as f:
                f.write(video_bytes)
            audio_tempo = speed
            video_pts = 1 / speed
            VideoService._ffmpeg(
                [
                    "-i",
                    in_path,
                    "-filter_complex",
                    f"[0:v]setpts={video_pts:.2f}*PTS[v];[0:a]atempo={audio_tempo:.2f}[a]",
                    "-map",
                    "[v]",
                    "-map",
                    "[a]",
                    out_path,
                ]
            )
            with open(out_path, "rb") as f:
                return f.read()

    @staticmethod
    def get_video_info(video_bytes: bytes, video_format: str = "mp4") -> dict:
        """Get video metadata using ffprobe or ffmpeg fallback."""
        import json
        import re

        with tempfile.TemporaryDirectory() as tmpdir:
            in_path = os.path.join(tmpdir, f"input.{video_format}")
            with open(in_path, "wb") as f:
                f.write(video_bytes)
            try:
                result = subprocess.run(
                    ["ffprobe", "-v", "quiet", "-print_format", "json", "-show_streams", "-show_format", in_path],
                    capture_output=True,
                    timeout=30,
                )
                if result.returncode == 0:
                    data = json.loads(result.stdout)
                    fmt = data.get("format", {})
                    streams = data.get("streams", [])
                    video_stream = next((s for s in streams if s.get("codec_type") == "video"), {})
                    audio_stream = next((s for s in streams if s.get("codec_type") == "audio"), {})
                    from fractions import Fraction

                    raw_fps = str(video_stream.get("r_frame_rate", "") or "")
                    try:
                        fps_val = float(Fraction(raw_fps)) if raw_fps else 24.0
                    except (ValueError, ZeroDivisionError):
                        fps_val = 24.0
                    return {
                        "duration": float(fmt.get("duration", 0)),
                        "size": int(fmt.get("size", 0)),
                        "width": int(video_stream.get("width", 0)),
                        "height": int(video_stream.get("height", 0)),
                        "fps": fps_val,
                        "video_codec": video_stream.get("codec_name"),
                        "audio_codec": audio_stream.get("codec_name"),
                        "bitrate": int(fmt.get("bit_rate", 0)),
                    }
            except Exception:
                pass

            # Fallback to ffmpeg -i parsing
            try:
                ffmpeg_bin = AudioService._get_ffmpeg()
                res = subprocess.run([ffmpeg_bin, "-i", in_path], capture_output=True, text=True, timeout=30)
                err = res.stderr or ""
                dur = 0.0
                dur_m = re.search(r"Duration:\s*(\d+):(\d+):([\d\.]+)", err)
                if dur_m:
                    dur = float(dur_m.group(1)) * 3600 + float(dur_m.group(2)) * 60 + float(dur_m.group(3))
                w, h = 0, 0
                res_m = re.search(r"(\d{3,4})x(\d{3,4})", err)
                if res_m:
                    w, h = int(res_m.group(1)), int(res_m.group(2))
                return {
                    "duration": round(dur, 2),
                    "size": len(video_bytes),
                    "width": w,
                    "height": h,
                    "fps": 24.0,
                    "video_codec": "h264",
                    "audio_codec": "aac",
                    "bitrate": 0,
                }
            except Exception:
                return {}
