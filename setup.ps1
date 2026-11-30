# One-time setup: Python packages, local voices, Whisper and the LLM. About 5 GB of downloads.
$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
$server = Join-Path $root 'server'
$models = Join-Path $server 'models'

Write-Host '1/4 Python environment'
if (Get-Command uv -ErrorAction SilentlyContinue) {
    uv venv --python 3.12 (Join-Path $server '.venv')
    uv pip install --python (Join-Path $server '.venv') -r (Join-Path $server 'requirements.txt')
} else {
    py -3.12 -m venv (Join-Path $server '.venv')
    & (Join-Path $server '.venv\Scripts\python.exe') -m pip install -r (Join-Path $server 'requirements.txt')
}
$py = Join-Path $server '.venv\Scripts\python.exe'

Write-Host '2/4 Voices (Kokoro, sherpa-onnx) and 3/4 Whisper (Hinglish Apex + multilingual turbo)'
& $py (Join-Path $server 'get_models.py')

Write-Host '4/4 Local LLM (Ollama gemma3:4b)'
if (-not (Get-Command ollama -ErrorAction SilentlyContinue)) { winget install --id Ollama.Ollama -e --accept-source-agreements --accept-package-agreements }
$ollama = Get-Command ollama -ErrorAction SilentlyContinue
$ollamaExe = if ($ollama) { $ollama.Source } else { Join-Path $env:LOCALAPPDATA 'Programs\Ollama\ollama.exe' }
if (-not (Get-Process ollama -ErrorAction SilentlyContinue)) { Start-Process $ollamaExe -ArgumentList 'serve' -WindowStyle Hidden; Start-Sleep 3 }
& $ollamaExe pull gemma3:4b

Write-Host 'Done. Run .\start.ps1, then load the "extension" folder in chrome://extensions (Developer mode > Load unpacked).'
