"""FFmpeg rendering for 1080×1920 / 30 fps shorts: real footage per scene, cross-fade transitions,
Urdu RTL captions (libass + HarfBuzz/FriBiDi shape Nastaliq correctly when the font is installed),
voiceover, optional licensed music and transition sound effect. Runs only from the sequential job queue."""
from __future__ import annotations

import json
import shlex
import shutil
import subprocess
import threading
import time
from pathlib import Path

from .. import config, settings_store

VIDEO_EXT = (".mp4", ".mov", ".m4v", ".webm", ".mkv")
IMAGE_EXT = (".jpg", ".jpeg", ".png", ".webp")
AUDIO_EXT = (".mp3", ".wav", ".m4a", ".aac", ".ogg")


def tools() -> dict:
    ff, fp = shutil.which("ffmpeg"), shutil.which("ffprobe")
    ver = None
    if ff:
        try:
            ver = subprocess.run([ff, "-version"], capture_output=True, text=True, timeout=10).stdout.splitlines()[0]
        except Exception:  # noqa: BLE001
            pass
    return {"ffmpeg": ff, "ffprobe": fp, "version": ver, "available": bool(ff and fp)}


def production_dir(pid: int) -> Path:
    d = config.PRODUCTIONS_DIR / f"production_{pid:04d}"
    (d / "assets").mkdir(parents=True, exist_ok=True)
    (d / "render").mkdir(parents=True, exist_ok=True)
    return d


def assets_dir(pid: int) -> Path:
    return production_dir(pid) / "assets"


def find_asset(folder: Path, stem: str) -> Path | None:
    for ext in VIDEO_EXT + IMAGE_EXT + AUDIO_EXT:
        p = folder / f"{stem}{ext}"
        if p.exists():
            return p
    return None


def probe(path) -> dict:
    t = tools()
    if not t["ffprobe"]:
        raise RuntimeError("ffprobe not found — install FFmpeg and add it to PATH")
    out = subprocess.run([t["ffprobe"], "-v", "error", "-show_streams", "-show_format", "-of", "json", str(path)],
                         capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=60)
    if out.returncode != 0:
        raise RuntimeError(f"ffprobe failed: {out.stderr[-300:]}")
    data = json.loads(out.stdout)
    info = {"duration": float(data.get("format", {}).get("duration") or 0),
            "size_bytes": int(data.get("format", {}).get("size") or 0), "has_audio": False}
    for s in data.get("streams", []):
        if s.get("codec_type") == "video" and "width" not in info:
            num, _, den = (s.get("avg_frame_rate") or s.get("r_frame_rate") or "0/1").partition("/")
            fps = float(num) / float(den or 1) if float(den or 1) else 0
            info.update(width=s.get("width"), height=s.get("height"), fps=round(fps, 2), video_codec=s.get("codec_name"))
        if s.get("codec_type") == "audio":
            info.update(has_audio=True, audio_codec=s.get("codec_name"))
    return info


def run_voice_command(template: str, text_file: Path, out_file: Path):
    """User-configured local TTS command, e.g.  piper --model ur.onnx --output_file {out} < {text}"""
    cmd = template.replace("{text}", str(text_file)).replace("{out}", str(out_file))
    res = subprocess.run(cmd, shell=True, capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=600)  # noqa: S602 (user's own command)
    if res.returncode != 0 or not out_file.exists():
        raise RuntimeError(f"Voice command failed: {res.stderr[-400:]}")


def _ass_time(t: float) -> str:
    h, rem = divmod(max(0, t), 3600)
    m, s = divmod(rem, 60)
    return f"{int(h)}:{int(m):02d}:{s:05.2f}"


def caption_chunks(text: str, total: float, words_per_chunk: int = 5) -> list[tuple[float, float, str]]:
    words = text.split()
    chunks = [" ".join(words[i:i + words_per_chunk]) for i in range(0, len(words), words_per_chunk)]
    if not chunks:
        return []
    weights = [max(1, len(c)) for c in chunks]
    scale = total / sum(weights)
    out, t = [], 0.0
    for c, w in zip(chunks, weights):
        d = w * scale
        out.append((t, t + d, c))
        t += d
    return out


def write_ass(path: Path, text: str, total: float, v: dict, rtl: bool = True):
    font = v.get("caption_font") or "Noto Nastaliq Urdu"
    size = int(v.get("caption_font_size") or 62)
    margin = int(v.get("caption_margin_v") or 360)
    lines = [
        "[Script Info]", "ScriptType: v4.00+", f"PlayResX: {v['width']}", f"PlayResY: {v['height']}",
        "WrapStyle: 0", "ScaledBorderAndShadow: yes", "",
        "[V4+ Styles]",
        "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, "
        "Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, "
        "MarginR, MarginV, Encoding",
        f"Style: Urdu,{font},{size},&H00FFFFFF,&H00FFFFFF,&H00140A1E,&H96000000,-1,0,0,0,100,100,0,0,1,4,2,2,80,80,{margin},1",
        "", "[Events]", "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text",
    ]
    for a, b, c in caption_chunks(text, total):
        c = c.replace("{", "(").replace("}", ")")
        if rtl:
            c = "\u202b" + c + "\u202c"   # RTL embedding so punctuation sits on the correct side
        lines.append(f"Dialogue: 0,{_ass_time(a)},{_ass_time(b)},Urdu,,0,0,0,,{{\\fad(120,120)}}{c}")
    path.write_text("\n".join(lines) + "\n", encoding="utf-8")


def build_command(scenes: list[dict], voice: Path, total: float, v: dict, music: Path | None,
                  sfx: Path | None, out: Path) -> list[str]:
    W, H, FPS = v["width"], v["height"], v["fps"]
    T = float(v.get("transition_seconds") or 0.4)
    n = len(scenes)
    raw = sum(s["duration"] for s in scenes)
    # each clip is d_i + T long; chained xfades overlap by T, so the result is sum(d_i) + T long
    k = max(0.1, total - T) / raw
    durs = [max(1.0, s["duration"] * k) for s in scenes]
    args, filt = [], []
    for i, (sc, d) in enumerate(zip(scenes, durs)):
        p = Path(sc["path"])
        clip = d + T
        if p.suffix.lower() in IMAGE_EXT:
            args += ["-loop", "1", "-t", f"{clip:.3f}", "-i", str(p)]
            frames = int(clip * FPS)
            filt.append(f"[{i}:v]scale={int(W * 1.12)}:{int(H * 1.12)}:force_original_aspect_ratio=increase,"
                        f"crop={int(W * 1.12)}:{int(H * 1.12)},zoompan=z='min(zoom+0.0007,1.10)':d={frames}"
                        f":x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':s={W}x{H}:fps={FPS},"
                        f"format=yuv420p,setsar=1,trim=duration={clip:.3f},setpts=PTS-STARTPTS[v{i}]")
        else:
            args += ["-stream_loop", "-1", "-t", f"{clip:.3f}", "-i", str(p)]
            filt.append(f"[{i}:v]scale={W}:{H}:force_original_aspect_ratio=increase,crop={W}:{H},fps={FPS},"
                        f"format=yuv420p,setsar=1,trim=duration={clip:.3f},setpts=PTS-STARTPTS[v{i}]")
    last = "v0"
    trans = v.get("transition") or "fade"
    offsets, acc = [], 0.0
    for i in range(1, n):
        acc += durs[i - 1]
        offsets.append(acc)
        filt.append(f"[{last}][v{i}]xfade=transition={trans}:duration={T}:offset={acc:.3f}[x{i}]")
        last = f"x{i}"
    filt.append(f"[{last}]subtitles=captions.ass,format=yuv420p[vout]")
    ai = n
    args += ["-i", str(voice)]
    audio = [f"[{ai}:a]aresample=48000,volume=1.0[vo]"]
    mix = ["[vo]"]
    if music:
        args += ["-stream_loop", "-1", "-i", str(music)]
        audio.append(f"[{ai + 1}:a]aresample=48000,volume={float(v.get('music_volume') or 0.12)}[mu]")
        mix.append("[mu]")
    if sfx and offsets:
        idx = ai + 1 + (1 if music else 0)
        args += ["-i", str(sfx)]
        audio.append(f"[{idx}:a]aresample=48000,asplit={len(offsets)}" + "".join(f"[s{j}]" for j in range(len(offsets))))
        for j, off in enumerate(offsets):
            ms = int(off * 1000)
            audio.append(f"[s{j}]adelay={ms}|{ms},volume=0.5[sd{j}]")
            mix.append(f"[sd{j}]")
    audio.append("".join(mix) + f"amix=inputs={len(mix)}:duration=first:normalize=0,"
                 "loudnorm=I=-14:TP=-1.5:LRA=11[aout]")
    threads = str(int(v.get("ffmpeg_threads") or 0))
    return [tools()["ffmpeg"], "-y", "-hide_banner", "-loglevel", "error", *args,
            "-filter_complex", ";".join(filt + audio), "-map", "[vout]", "-map", "[aout]",
            "-t", f"{total:.3f}", "-r", str(FPS), "-c:v", "libx264", "-preset", v.get("preset") or "medium",
            "-crf", str(v.get("crf") or 20), "-pix_fmt", "yuv420p", "-threads", threads,
            "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", str(out)]


def render(pid: int, script: dict, plan: dict, assets: dict, voice: dict, cancel_check=None) -> dict:
    t = tools()
    if not t["available"]:
        raise RuntimeError("FFmpeg/ffprobe not found. Install FFmpeg (e.g. `winget install Gyan.FFmpeg`) and restart.")
    v = settings_store.get("video")
    lang = settings_store.get("language")
    d = production_dir(pid)
    rdir = d / "render"
    by_scene = {a["scene"]: a["path"] for a in assets["assets"]}
    scenes = [{"path": by_scene[s["scene"]], "duration": float(s.get("duration") or 5)} for s in plan["scenes"]]
    total = min(float(v["max_seconds"]), float(voice["duration"]) + 0.6)
    write_ass(rdir / "captions.ass", script["full_text"], total - 0.3, v, rtl=bool(lang.get("captions_rtl", True)))
    music = Path(assets["music"]) if assets.get("music") else None
    sfx = find_asset(assets_dir(pid), "sfx_transition")
    out = rdir / "final.mp4"
    tmp = rdir / "final.partial.mp4"
    cmd = build_command(scenes, Path(voice["voiceover"]), total, v, music, sfx, tmp)
    (rdir / "ffmpeg_command.txt").write_text(" ".join(shlex.quote(c) for c in cmd), "utf-8")
    proc = subprocess.Popen(cmd, cwd=rdir, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE, text=True,
                            encoding="utf-8", errors="replace")
    started = time.time()
    res: dict = {}
    reader = threading.Thread(target=lambda: res.update(err=proc.communicate()[1]), daemon=True)
    reader.start()
    while reader.is_alive():
        if cancel_check and cancel_check():
            proc.kill()
            raise RuntimeError("Render stopped by user")
        reader.join(0.5)
    err = res.get("err") or ""
    if proc.returncode != 0:
        raise RuntimeError(f"FFmpeg failed: {err[-800:]}")
    tmp.replace(out)
    info = probe(out)
    return {"path": str(out), "seconds_to_render": round(time.time() - started, 1), "probe": info,
            "music_used": bool(music), "sfx_used": bool(sfx)}
