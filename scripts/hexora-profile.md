# Hexora resource profiling (Windows PowerShell 5.1+)
Run from the project root with Hexora open. Prefer a release build for comparisons. Use a fresh output filename for each run.

    powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts/hexora-profile.ps1 -Label idle -Seconds 30
    powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts/hexora-profile.ps1 -Label query100k -Seconds 60
    powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts/hexora-profile.ps1 -Label export -Seconds 60
    powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts/hexora-profile.ps1 -Label cleanup -Seconds 60

For query100k execute SELECT * FROM benchmark_records LIMIT 100000 with Max rows 100000 during sampling; leave the result open. For export, export all rows. For cleanup, start with the result open, close the tab after 10 seconds and wait. If automatic detection fails, use Get-Process in PowerShell and pass -RootId PID.

Working set includes shared pages and may double-count them; private memory is committed private bytes, not necessarily resident RAM. Only descendants of the selected process are counted; shared or detached WebView2 processes may be missed. CPU is normalized across logical processors and may undercount short-lived processes. First CPU sample is blank. One-second sampling can miss short peaks. Retained allocator caches are not proof of a leak. Repeat on the same machine with identical workload. No database contents are recorded. The script is not executed or validated on Windows in the authoring environment.
