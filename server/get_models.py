"""Downloads the local speech models into server/models. Safe to run again: it skips what is already there.

  python get_models.py         Hinglish Whisper + multilingual Whisper turbo + Kokoro voices (GPU, ~2.5 GB)
  python get_models.py --cpu   Hinglish Whisper + voices; other languages use Whisper "small" (Docker)
"""
import sys
import urllib.request
from pathlib import Path

M = Path(__file__).parent / "models"
KOKORO = "https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/{}"


def fetch(url, dest):
    print("downloading", url, flush=True)
    part = dest.with_name(dest.name + ".part")
    urllib.request.urlretrieve(url, part)
    part.replace(dest)


def main(cpu):
    M.mkdir(exist_ok=True)
    (M / "kokoro").mkdir(exist_ok=True)
    for f in ("kokoro-v1.0.int8.onnx", "voices-v1.0.bin"):  # natural Hindi/English voices
        if not (M / "kokoro" / f).exists():
            fetch(KOKORO.format(f), M / "kokoro" / f)

    from faster_whisper import download_model
    # Oriserve Whisper-Hindi2Hinglish-Apex, converted to CTranslate2 int8_float16 (Apache-2.0).
    if not (M / "whisper-hinglish-apex" / "model.bin").exists():
        print("downloading Hinglish Whisper (0.8 GB)", flush=True)
        download_model("abhayhadez/anchor-hinglish-apex-ct2", output_dir=str(M / "whisper-hinglish-apex"))
    if not (M / "whisper-hinglish-swift" / "model.bin").exists():  # small CPU version (76 MB)
        download_model("MSpider3/whisper-hindi2hinglish-swift-ct2", output_dir=str(M / "whisper-hinglish-swift"))
    print("downloading multilingual Whisper", flush=True)
    download_model("small" if cpu else "large-v3-turbo", cache_dir=str(M / "whisper"))
    print("models ready", flush=True)


if __name__ == "__main__":
    main("--cpu" in sys.argv)
