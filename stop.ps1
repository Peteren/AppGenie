# MyAppMG · 我的工具箱 一键关闭脚本（停止工具箱、全部托管工具及穿透隧道）
$Port = if ($env:MYAPPMG_PORT) { [int]$env:MYAPPMG_PORT } else { 9000 }
$LocalUrl = "http://127.0.0.1:$Port"

Write-Host "正在停止所有托管的子工具服务与穿透隧道..." -ForegroundColor Yellow
try {
    Invoke-RestMethod -Method Post -Uri "$LocalUrl/api/plugins/stop-all" -TimeoutSec 5 -ErrorAction SilentlyContinue | Out-Null
    Invoke-RestMethod -Method Post -Uri "$LocalUrl/api/tunnel/disable" -TimeoutSec 3 -ErrorAction SilentlyContinue | Out-Null
} catch {}

# 停止占用 9000 端口的工具箱主进程
$conns = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue
if ($conns) {
    foreach ($c in $conns) {
        if ($c.OwningProcess -gt 0) {
            Write-Host "正在关闭工具箱主进程 (PID $($c.OwningProcess))..." -ForegroundColor Cyan
            Stop-Process -Id $c.OwningProcess -Force -ErrorAction SilentlyContinue
        }
    }
    Write-Host "MyAppMG · 我的工具箱已全部关闭！" -ForegroundColor Green
} else {
    Write-Host "工具箱当前未在运行。" -ForegroundColor Gray
}
