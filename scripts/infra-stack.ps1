param([Parameter(ValueFromRemainingArguments = $true)][string[]]$StackArgs)
$ErrorActionPreference = 'Stop'
$repoRoot = Split-Path -Parent $PSScriptRoot
$wslArgs = @()
if ($env:FLIP7_WSL_DISTRO) { $wslArgs += @('--distribution', $env:FLIP7_WSL_DISTRO) }
$wslArgs += @('--cd', $repoRoot)

$action = 'up'
foreach ($argument in $StackArgs) {
    if ($argument -in @('up', 'stop', 'down', 'restart', 'status', 'logs', 'url')) { $action = $argument }
}
if ($action -in @('up', 'restart') -and -not ($StackArgs -contains '--help' -or $StackArgs -contains '-h')) {
    # A systemd Docker service alone does not prevent WSL idle shutdown.
    # The helper takes a file lock, so repeated launches keep only one process.
    $helperArgs = $wslArgs + @('--', 'bash', 'scripts/wsl-keepalive.sh')
    $quotedArgs = ($helperArgs | ForEach-Object {
        if ($_ -match '\s') { '"' + $_ + '"' } else { $_ }
    }) -join ' '
    $logDirectory = Join-Path $repoRoot 'tmp'
    New-Item -ItemType Directory -Path $logDirectory -Force | Out-Null
    $logPrefix = Join-Path $logDirectory ('wsl-keepalive-' + [guid]::NewGuid().ToString('N'))
    # Independent output handles let the helper survive the launcher's console.
    Start-Process -FilePath 'wsl.exe' -ArgumentList $quotedArgs -WindowStyle Hidden `
        -RedirectStandardOutput ($logPrefix + '.out.log') `
        -RedirectStandardError ($logPrefix + '.err.log') | Out-Null
}

& wsl.exe @wslArgs -- bash scripts/local-stack.sh @StackArgs
$result = $LASTEXITCODE
if ($result -eq 0 -and $action -in @('stop', 'down')) {
    & wsl.exe @wslArgs -- bash scripts/wsl-keepalive.sh stop
}
exit $result
