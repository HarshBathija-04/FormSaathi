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

Write-Host '2/4 Local voices (sherpa-onnx)'
New-Item -ItemType Directory -Force $models | Out-Null
foreach ($m in 'vits-piper-hi_IN-priyamvada-medium', 'vits-piper-en_GB-cori-medium', 'vits-coqui-bn-custom_female', 'vits-mimic3-gu_IN-cmu-indic_low') {
    if (-not (Test-Path (Join-Path $models $m))) {
        $tar = Join-Path $models "$m.tar.bz2"
        Invoke-WebRequest "https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/$m.tar.bz2" -OutFile $tar
        tar -xjf $tar -C $models
        Remove-Item $tar
    }
}

Write-Host '3/4 Whisper large-v3-turbo'
& $py -c "from faster_whisper import download_model; download_model('large-v3-turbo', cache_dir=r'$models\whisper')"

Write-Host '4/4 Local LLM (Ollama gemma3:4b)'
if (-not (Get-Command ollama -ErrorAction SilentlyContinue)) { winget install --id Ollama.Ollama -e --accept-source-agreements --accept-package-agreements }
$ollama = Get-Command ollama -ErrorAction SilentlyContinue
$ollamaExe = if ($ollama) { $ollama.Source } else { Join-Path $env:LOCALAPPDATA 'Programs\Ollama\ollama.exe' }
if (-not (Get-Process ollama -ErrorAction SilentlyContinue)) { Start-Process $ollamaExe -ArgumentList 'serve' -WindowStyle Hidden; Start-Sleep 3 }
& $ollamaExe pull gemma3:4b

Write-Host 'Done. Run .\start.ps1, then load the "extension" folder in chrome://extensions (Developer mode > Load unpacked).'
