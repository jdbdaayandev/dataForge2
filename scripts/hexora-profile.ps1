param([int]$RootId=0,[ValidateRange(1,60)][int]$Interval=1,[ValidateRange(1,3600)][int]$Seconds=60,[string]$Label='idle',[string]$Output='',[string]$WebViewDataDir=(Join-Path $env:LOCALAPPDATA 'com.jdbdaayan.dataforge2\EBWebView'))
$ErrorActionPreference='Stop'
if (!$Output) { $Output = "hexora-profile-$Label.csv" }
if (!$RootId) {
  $candidates = @(Get-Process -Name hexora,dataforge2 -ErrorAction SilentlyContinue)
  if ($candidates.Count -ne 1) { throw 'Start Hexora and specify -RootId with its PID from Get-Process.' }
  $RootId=$candidates[0].Id
}
$null=Get-Process -Id $RootId
if (Test-Path -LiteralPath $Output) { throw "Output already exists: $Output" }
$clock=[Diagnostics.Stopwatch]::StartNew()
$previous=@{}; $last=0.0; $samples=@()
Write-Host "Profiling PID $RootId ($Label) for $Seconds seconds. Perform the operation now."
while ($clock.Elapsed.TotalSeconds -lt $Seconds) {
  $tree=@(Get-CimInstance Win32_Process -Property ProcessId,ParentProcessId,Name,CommandLine)
  if (!(Get-Process -Id $RootId -ErrorAction SilentlyContinue)) { Write-Warning 'Root process exited'; break }
  $ids=[System.Collections.Generic.HashSet[int]]::new(); [void]$ids.Add($RootId)
  # WebView2 may retain an earlier host PID. Match the exact app profile path.
  $profilePattern = '(?i)(?:^|\s)"?--user-data-dir=(?:"' + [regex]::Escape($WebViewDataDir) + '"|' + [regex]::Escape($WebViewDataDir) + ')(?:"|\s|$)'
  foreach ($entry in $tree) {
    if ($entry.Name -eq 'msedgewebview2.exe' -and $entry.CommandLine -match $profilePattern) {
      [void]$ids.Add([int]$entry.ProcessId)
    }
  }
  do { $changed=$false; foreach($p in $tree) { if ($ids.Contains([int]$p.ParentProcessId) -and $ids.Add([int]$p.ProcessId)) {$changed=$true} } } while($changed)
  $procs=@(Get-Process -Id @($ids) -ErrorAction SilentlyContinue)
  $now=$clock.Elapsed.TotalSeconds; $cpu=0.0; $next=@{}; $ws=0L; $private=0L; $web=0L; $webPrivate=0L; $webCount=0; $backendPrivate=0L; $backendWs=0L
  foreach($p in $procs) {
    try { $key="$($p.Id):$($p.StartTime.Ticks)"; $v=[double]$p.CPU; $w=$p.WorkingSet64; $pr=$p.PrivateMemorySize64 } catch { continue }
    $next[$key]=$v; if($previous.ContainsKey($key)) {$cpu += [Math]::Max(0,$v-$previous[$key])}
    $ws+=$w; $private+=$pr; if($p.ProcessName -eq 'msedgewebview2') {$web+=$w; $webPrivate+=$pr; $webCount++}; if($p.Id -eq $RootId) {$backendPrivate=$pr; $backendWs=$w}
  }
  $pct=$null; if($samples.Count -gt 0 -and $now -gt $last) {$pct=[Math]::Round(100*$cpu/($now-$last)/[Environment]::ProcessorCount,2)}
  $row=[pscustomobject]@{Label=$Label;ElapsedSeconds=[Math]::Round($now,2);Processes=$next.Count;WorkingSetMiB=[Math]::Round($ws/1MB,2);PrivateMiB=[Math]::Round($private/1MB,2);WebViewWorkingSetMiB=[Math]::Round($web/1MB,2);CPUPercent=$pct;WebViewProcesses=$webCount;WebViewPrivateMiB=[Math]::Round($webPrivate/1MB,2);BackendWorkingSetMiB=[Math]::Round($backendWs/1MB,2);BackendPrivateMiB=[Math]::Round($backendPrivate/1MB,2)}
  if ($webCount -eq 0) { Write-Warning 'No WebView2 processes detected; sample is incomplete.' }
  $row | Export-Csv -LiteralPath $Output -NoTypeInformation -Append
  $samples+= $row; $previous=$next; $last=$now
  Write-Host ("{0,6}s  WS {1,8} MiB  Private {2,8} MiB  CPU {3}%" -f $row.ElapsedSeconds,$row.WorkingSetMiB,$row.PrivateMiB,$pct)
  Write-Host ("  Processes: {0} (WebView2: {1}) | WebView2 private: {2} MiB" -f $row.Processes,$webCount,$row.WebViewPrivateMiB)
  Start-Sleep -Seconds $Interval
}
if($samples.Count) { Write-Host "Peak sampled working set: $(($samples | Measure-Object WorkingSetMiB -Maximum).Maximum) MiB"; Write-Host "Peak sampled private memory: $(($samples | Measure-Object PrivateMiB -Maximum).Maximum) MiB"; Write-Host "CSV: $Output" }
