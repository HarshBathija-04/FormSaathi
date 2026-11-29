# Starts everything FormSaathi needs on this computer:
#   Ollama (local LLM), the two demo websites, and the FormSaathi helper on http://127.0.0.1:8765
$root = $PSScriptRoot
$ollama = Get-Command ollama -ErrorAction SilentlyContinue
$ollamaExe = if ($ollama) { $ollama.Source } else { Join-Path $env:LOCALAPPDATA 'Programs\Ollama\ollama.exe' }
if (-not (Get-Process ollama -ErrorAction SilentlyContinue)) {
    Start-Process $ollamaExe -ArgumentList 'serve' -WindowStyle Hidden
}

$py = Join-Path $root 'server\.venv\Scripts\python.exe'
foreach ($site in @(@{ Port = 5501; Dir = 'gramin-bank' }, @{ Port = 5502; Dir = 'city-hospital' })) {
    Start-Process $py -ArgumentList '-m', 'http.server', $site.Port, '--bind', '127.0.0.1', '--directory', (Join-Path $root "demo-sites\$($site.Dir)") -WindowStyle Minimized
}
Write-Host 'Demo sites: http://localhost:5501/open-account.html (with context file)'
Write-Host '            http://localhost:5502/register.html (without context file)'
Write-Host 'Starting the FormSaathi helper (first start loads the models, about 20 seconds)...'
& $py (Join-Path $root 'server\app.py')
