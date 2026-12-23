# MyAppMG · 我的工具箱 一键启动脚本
$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$Py = Join-Path $Root ".venv\Scripts\python.exe"
if (-not (Test-Path $Py)) {
    Write-Host "[错误] 未找到虚拟环境 .venv" -ForegroundColor Red
    exit 1
}

$Port = if ($env:MYAPPMG_PORT) { [int]$env:MYAPPMG_PORT } else { 9000 }
$LocalUrl = "http://127.0.0.1:$Port"

# 如果已经在运行，直接打开界面而不再报错冲突
$alreadyRunning = $false
try {
    $resp = Invoke-RestMethod -Uri "$LocalUrl/api/health" -TimeoutSec 1 -ErrorAction Stop
    if ($resp.service -eq "myappmg") { $alreadyRunning = $true }
} catch {}

if ($alreadyRunning) {
    Write-Host "==================================================" -ForegroundColor Green
    Write-Host "  MyAppMG · 我的工具箱 已在后台运行！" -ForegroundColor Green
    Write-Host "  正在直接为你打开界面: $LocalUrl" -ForegroundColor Yellow
    Write-Host "  提示: 如需关闭服务，请双击 stop.bat" -ForegroundColor Gray
    Write-Host "==================================================" -ForegroundColor Green
    Start-Process $LocalUrl
    exit 0
}

Write-Host "==================================================" -ForegroundColor Cyan
Write-Host "  MyAppMG · 我的工具箱 正在启动..." -ForegroundColor Cyan
Write-Host "  电脑端地址: $LocalUrl" -ForegroundColor Yellow
Write-Host "  正在自动建立手机 HTTPS 穿透隧道（约 3~5 秒）" -ForegroundColor Gray
Write-Host "  提示: 关闭此窗口或双击 stop.bat 可停止全部服务" -ForegroundColor Gray
Write-Host "==================================================" -ForegroundColor Cyan

Start-Job -ScriptBlock {
    param($u)
    Start-Sleep -Seconds 2
    Start-Process $u
} -ArgumentList $LocalUrl | Out-Null

Set-Location $Root
& $Py -m uvicorn backend.main:app --host 0.0.0.0 --port $Port
