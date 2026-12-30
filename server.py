"""
خادم محلي 100% لتطبيق تغيير خلفية الفيديوهات العمودية 9:16.
- يخدم ملفات التطبيق وMediaPipe WASM/Models محليًا بدون إنترنت.
- يحوّل التسجيلات (WebM/MP4) محليًا عبر FFmpeg إلى ملف MP4 (1080x1920 H.264 + AAC).
- لا يتم رفع أي فيديو إلى أي خادم خارجي نهائيًا.
"""
import concurrent.futures
import json
import mimetypes
import os
import re
import shutil
import subprocess
import tempfile
import urllib.parse
import wave
import webbrowser
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

try:
    import speech_recognition as sr
except Exception:
    sr = None

PORT = 8788
BASE_DIR = os.path.dirname(os.path.abspath(__file__))

mimetypes.add_type("application/javascript", ".mjs")
mimetypes.add_type("application/javascript", ".js")
mimetypes.add_type("application/wasm", ".wasm")
mimetypes.add_type("application/octet-stream", ".tflite")
mimetypes.add_type("image/svg+xml", ".svg")
mimetypes.add_type("font/ttf", ".ttf")
mimetypes.add_type("font/woff2", ".woff2")


def find_ffmpeg():
    return shutil.which("ffmpeg")


def has_audio_stream(filepath):
    ffprobe_bin = shutil.which("ffprobe")
    if not ffprobe_bin:
        return True
    try:
        out = subprocess.check_output(
            [ffprobe_bin, "-v", "error", "-select_streams", "a:0",
             "-show_entries", "stream=codec_type", "-of", "csv=p=0", filepath],
            timeout=10,
        ).decode("utf-8", errors="ignore").strip()
        return bool(out)
    except Exception:
        return False


def build_audio_filter(denoise=True, enhance=True, strength=75, boost=115):
    filters = []
    strength = max(0, min(100, int(strength)))
    boost = max(50, min(250, int(boost)))

    if denoise and strength > 0:
        # Map 0..100 strength -> gentle-to-strong FFT noise reduction (nr: 6..26 dB)
        nr = round(6 + (strength / 100.0) * 20, 1)
        nf = round(-20 - (1 - strength / 100.0) * 18, 1)
        filters.append("highpass=f=85")
        filters.append(f"afftdn=nr={nr}:nf={nf}:tn=1")
        if strength >= 60:
            filters.append("lowpass=f=11500")

    if enhance:
        # Broadcast anchor warmth + crisp Arabic voice presence + smooth compression
        filters.append("equalizer=f=160:t=q:w=1.2:g=2.5")
        filters.append("equalizer=f=3000:t=q:w=1.4:g=3.5")
        filters.append("acompressor=threshold=-20dB:ratio=3.5:attack=15:release=180:makeup=2dB")

    if abs(boost - 100) >= 3:
        filters.append(f"volume={boost / 100.0:.2f}")

    if enhance:
        # YouTube / Reels / TikTok broadcast loudness standard (-14 LUFS)
        filters.append("loudnorm=I=-14:TP=-1.5:LRA=11")

    return ",".join(filters)


def detect_speech_segments(ffmpeg_bin, wav_path, total_dur):
    """Detect speech segments via ffmpeg silencedetect and cap each chunk for Reels-style pacing."""
    silences = []
    try:
        proc = subprocess.run(
            [ffmpeg_bin, "-i", wav_path, "-af", "silencedetect=noise=-32dB:d=0.35", "-f", "null", "-"],
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            timeout=60,
        )
        stderr = proc.stderr.decode("utf-8", errors="ignore")
        cur_start = None
        for line in stderr.splitlines():
            m_start = re.search(r"silence_start:\s*([0-9.]+)", line)
            if m_start:
                cur_start = float(m_start.group(1))
            m_end = re.search(r"silence_end:\s*([0-9.]+)", line)
            if m_end:
                s_end = float(m_end.group(1))
                s_start = cur_start if cur_start is not None else 0.0
                silences.append((s_start, s_end))
                cur_start = None
        if cur_start is not None:
            silences.append((cur_start, total_dur))
    except Exception:
        silences = []

    raw_segments = []
    cursor = 0.0
    for s_start, s_end in silences:
        if s_start - cursor >= 0.28:
            raw_segments.append((max(0.0, cursor - 0.08), min(total_dur, s_start + 0.08)))
        cursor = max(cursor, s_end)
    if total_dur - cursor >= 0.28:
        raw_segments.append((max(0.0, cursor - 0.08), total_dur))

    if not raw_segments and total_dur > 0.25:
        raw_segments = [(0.0, total_dur)]

    # Subdivide long unbroken speech into ~4.2s phrases for clean 2-line captions
    max_chunk = 4.2
    final_segments = []
    for seg_s, seg_e in raw_segments:
        dur = seg_e - seg_s
        if dur <= max_chunk + 0.8:
            final_segments.append((round(seg_s, 2), round(seg_e, 2)))
        else:
            t = seg_s
            while t < seg_e - 0.25:
                nxt = min(seg_e, t + max_chunk)
                final_segments.append((round(t, 2), round(nxt, 2)))
                t = nxt
    return final_segments


def transcribe_wav_segments(wav_path, segments, lang="ar-DZ"):
    if sr is None:
        return []
    with wave.open(wav_path, "rb") as wf:
        rate = wf.getframerate()
        width = wf.getsampwidth()
        nframes = wf.getnframes()
        pcm_all = wf.readframes(nframes)

    bytes_per_sec = rate * width
    chunks = []
    for idx, (s, e) in enumerate(segments):
        b0 = max(0, int(s * rate) * width)
        b1 = min(len(pcm_all), int(e * rate) * width)
        if b1 - b0 < int(0.2 * bytes_per_sec):
            continue
        chunks.append((idx, s, e, pcm_all[b0:b1]))

    def recognize_one(item):
        idx, s, e, raw = item
        rec = sr.Recognizer()
        audio = sr.AudioData(raw, rate, width)
        try:
            text = rec.recognize_google(audio, language=lang).strip()
            if text:
                return (idx, {"start": s, "end": e, "text": text})
        except Exception:
            pass
        return (idx, None)

    results = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
        for idx, cue in pool.map(recognize_one, chunks):
            if cue:
                results.append((idx, cue))
    results.sort(key=lambda x: x[0])
    return [c for _, c in results]


class StudioHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=BASE_DIR, **kwargs)

    def end_headers(self):
        # Required safe headers for local WASM performance & privacy
        self.send_header("X-Content-Type-Options", "nosniff")
        super().end_headers()

    def do_GET(self):
        if self.path == "/api/health":
            ff = bool(find_ffmpeg())
            stt = bool(ff and sr is not None)
            body = json.dumps({"ok": True, "ffmpeg": ff, "stt": stt}).encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Cache-Control", "no-store")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return
        super().do_GET()

    def handle_transcribe_video(self, qs):
        lang = qs.get("lang", ["ar-DZ"])[0] or "ar-DZ"
        ffmpeg_bin = find_ffmpeg()
        if not ffmpeg_bin or sr is None:
            body = json.dumps({"error": "الخدمة غير متوفرة (تحقق من FFmpeg و speech_recognition)"}, ensure_ascii=False).encode("utf-8")
            self.send_response(503)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return

        length = int(self.headers.get("Content-Length", "0"))
        if length <= 0 or length > 500 * 1024 * 1024:
            body = json.dumps({"error": "حجم الملف غير صالح"}, ensure_ascii=False).encode("utf-8")
            self.send_response(400)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return

        in_path = None
        wav_path = None
        try:
            with tempfile.NamedTemporaryFile(delete=False, suffix=".mp4") as fin:
                in_path = fin.name
                remaining = length
                while remaining > 0:
                    chunk = self.rfile.read(min(65536, remaining))
                    if not chunk:
                        break
                    fin.write(chunk)
                    remaining -= len(chunk)

            if not has_audio_stream(in_path):
                body = json.dumps({"ok": True, "cues": [], "warning": "لا يوجد مسار صوتي في الفيديو"}, ensure_ascii=False).encode("utf-8")
                self.send_response(200)
                self.send_header("Content-Type", "application/json; charset=utf-8")
                self.send_header("Content-Length", str(len(body)))
                self.end_headers()
                self.wfile.write(body)
                return

            wav_path = in_path + ".wav"
            proc = subprocess.run(
                [ffmpeg_bin, "-y", "-v", "error", "-i", in_path, "-vn", "-ac", "1", "-ar", "16000", "-sample_fmt", "s16", wav_path],
                stdout=subprocess.PIPE,
                stderr=subprocess.PIPE,
                timeout=120,
            )
            if proc.returncode != 0 or not os.path.exists(wav_path):
                raise RuntimeError("تعذّر استخراج الصوت من الفيديو")

            with wave.open(wav_path, "rb") as wf:
                total_dur = wf.getnframes() / float(wf.getframerate() or 16000)

            segments = detect_speech_segments(ffmpeg_bin, wav_path, total_dur)
            cues = transcribe_wav_segments(wav_path, segments, lang=lang)
            body = json.dumps({"ok": True, "cues": cues, "duration": round(total_dur, 2)}, ensure_ascii=False).encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Cache-Control", "no-store")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
        except Exception as exc:
            body = json.dumps({"error": str(exc)[:250]}, ensure_ascii=False).encode("utf-8")
            self.send_response(500)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
        finally:
            for p in (in_path, wav_path):
                if p and os.path.exists(p):
                    try:
                        os.remove(p)
                    except OSError:
                        pass

    def do_POST(self):
        parsed = urllib.parse.urlparse(self.path)
        qs = urllib.parse.parse_qs(parsed.query)
        if parsed.path == "/api/transcribe-video":
            self.handle_transcribe_video(qs)
            return
        if parsed.path != "/api/convert-mp4":
            self.send_error(404)
            return
        denoise = qs.get("denoise", ["1"])[0] == "1"
        enhance = qs.get("enhance", ["1"])[0] == "1"
        ext = (qs.get("ext", ["webm"])[0] or "webm").lower().strip(".")
        if ext not in ("webm", "mp4", "mkv", "mov"):
            ext = "webm"
        try:
            out_w = int(qs.get("w", ["1080"])[0])
            out_h = int(qs.get("h", ["1920"])[0])
        except ValueError:
            out_w, out_h = 1080, 1920
        if (out_w, out_h) not in ((1080, 1920), (1920, 1080)):
            out_w, out_h = 1080, 1920
        try:
            strength = int(qs.get("strength", ["75"])[0])
        except ValueError:
            strength = 75
        try:
            boost = int(qs.get("boost", ["115"])[0])
        except ValueError:
            boost = 115

        ffmpeg_bin = find_ffmpeg()
        if not ffmpeg_bin:
            msg = b'{"error":"ffmpeg not installed"}'
            self.send_response(503)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(msg)))
            self.end_headers()
            self.wfile.write(msg)
            return

        length = int(self.headers.get("Content-Length", "0"))
        if length <= 0 or length > 500 * 1024 * 1024:
            msg = b'{"error":"invalid file size"}'
            self.send_response(400)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(msg)))
            self.end_headers()
            self.wfile.write(msg)
            return

        in_path = None
        out_path = None
        try:
            with tempfile.NamedTemporaryFile(delete=False, suffix=f".{ext}") as fin:
                in_path = fin.name
                remaining = length
                while remaining > 0:
                    chunk = self.rfile.read(min(65536, remaining))
                    if not chunk:
                        break
                    fin.write(chunk)
                    remaining -= len(chunk)

            out_path = in_path + ".mp4"
            # Convert cleanly to 1080x1920 (9:16) or 1920x1080 (16:9) MP4 (H.264 + studio-mastered AAC, faststart)
            cmd = [
                ffmpeg_bin, "-y", "-v", "error",
                "-i", in_path,
                "-vf", f"scale={out_w}:{out_h}:force_original_aspect_ratio=decrease,pad={out_w}:{out_h}:(ow-iw)/2:(oh-ih)/2:black,setsar=1",
                "-r", "30",
                "-c:v", "libx264", "-preset", "veryfast", "-crf", "20",
                "-pix_fmt", "yuv420p",
            ]
            if has_audio_stream(in_path):
                af = build_audio_filter(denoise=denoise, enhance=enhance, strength=strength, boost=boost)
                if af:
                    cmd.extend(["-af", af])
                cmd.extend(["-c:a", "aac", "-b:a", "192k", "-ar", "48000"])
            cmd.extend(["-movflags", "+faststart", out_path])
            proc = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, timeout=300)
            if proc.returncode != 0 or not os.path.exists(out_path):
                err = (proc.stderr.decode("utf-8", errors="ignore") or "ffmpeg failed")[:400]
                body = json.dumps({"error": err}, ensure_ascii=False).encode("utf-8")
                self.send_response(500)
                self.send_header("Content-Type", "application/json; charset=utf-8")
                self.send_header("Content-Length", str(len(body)))
                self.end_headers()
                self.wfile.write(body)
                return

            file_size = os.path.getsize(out_path)
            self.send_response(200)
            self.send_header("Content-Type", "video/mp4")
            self.send_header("Content-Disposition", f'attachment; filename="cirta_sport_{out_w}x{out_h}.mp4"')
            self.send_header("Cache-Control", "no-store")
            self.send_header("Content-Length", str(file_size))
            self.end_headers()
            with open(out_path, "rb") as fout:
                while True:
                    buf = fout.read(65536)
                    if not buf:
                        break
                    self.wfile.write(buf)
        except Exception as exc:
            body = json.dumps({"error": str(exc)[:200]}, ensure_ascii=False).encode("utf-8")
            self.send_response(500)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
        finally:
            for p in (in_path, out_path):
                if p and os.path.exists(p):
                    try:
                        os.remove(p)
                    except OSError:
                        pass

    def log_message(self, fmt, *args):
        pass


if __name__ == "__main__":
    url = f"http://127.0.0.1:{PORT}/index.html"
    print("==============================================")
    print("  استوديو الخلفية العمودي 9:16 (محلي 100%)")
    print(f"  {url}")
    print(f"  FFmpeg: {'متوفر للتحويل الفوري إلى MP4' if find_ffmpeg() else 'غير متوفر'}")
    print("==============================================")
    if not os.environ.get("NO_BROWSER"):
        try:
            webbrowser.open(url)
        except Exception:
            pass
    ThreadingHTTPServer(("127.0.0.1", PORT), StudioHandler).serve_forever()
