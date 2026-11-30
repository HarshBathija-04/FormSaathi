# One-time setup: Python packages, local voices and Whisper models (about 2.5 GB). The LLM is Groq: put
# GROQ_API_KEY=... in .env (copy .env.example).
$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
$server = Join-Path $root 'server'
$models = Join-Path $server 'models'

Write-Host '1/2 Python environment'
if (Get-Command uv -ErrorAction SilentlyContinue) {
    uv venv --python 3.12 (Join-Path $server '.venv')
    uv pip install --python (Join-Path $server '.venv') -r (Join-Path $server 'requirements.txt')
} else {
    py -3.12 -m venv (Join-Path $server '.venv')
    & (Join-Path $server '.venv\Scripts\python.exe') -m pip install -r (Join-Path $server 'requirements.txt')
}
$py = Join-Path $server '.venv\Scripts\python.exe'

Write-Host '2/2 Voices (Kokoro) and Whisper (Hinglish Apex + multilingual turbo)'
& $py (Join-Path $server 'get_models.py')

if (-not (Test-Path (Join-Path $root '.env'))) { Copy-Item (Join-Path $root '.env.example') (Join-Path $root '.env'); Write-Host 'Created .env: add your GROQ_API_KEY to it.' }

Write-Host 'Done. Run .\start.ps1, then load the "extension" folder in chrome://extensions (Developer mode > Load unpacked).'
