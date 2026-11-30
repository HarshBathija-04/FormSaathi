# FormSaathi local helper (CPU). Models download on first start into the "models" volume (~1 GB).
FROM python:3.12-slim
WORKDIR /app
COPY requirements.txt .
# The nvidia-* wheels are only for Windows GPU installs; this image runs Whisper and Kokoro on the CPU.
RUN grep -v '^nvidia' requirements.txt > /tmp/req.txt && pip install --no-cache-dir -r /tmp/req.txt
COPY app.py get_models.py ./
ENV FS_HOST=0.0.0.0 PYTHONUNBUFFERED=1
EXPOSE 8765
CMD ["sh", "-c", "python get_models.py --cpu && python app.py"]
