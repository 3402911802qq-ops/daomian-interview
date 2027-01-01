[CmdletBinding()]
param(
  [switch]$RemoveUserData
)

$ErrorActionPreference = 'SilentlyContinue'
$installDir = $PSScriptRoot

Get-CimInstance Win32_Process -Filter "Name='Daomian.exe'" | ForEach-Object {
  $processPath = $_.ExecutablePath
  if ($processPath -and $processPath.StartsWith($installDir, [System.StringComparison]::OrdinalIgnoreCase)) {
    Stop-Process -Id $_.ProcessId -Force
  }
}
Start-Sleep -Milliseconds 800

$desktop = [Environment]::GetFolderPath('Desktop')
$programs = [Environment]::GetFolderPath('Programs')
$shortcutName = '到面 - O2O 面试模拟器.lnk'
Remove-Item -LiteralPath (Join-Path $desktop $shortcutName) -Force
Remove-Item -LiteralPath (Join-Path $programs $shortcutName) -Force
Remove-Item -Path 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\Daomian' -Recurse -Force

if ($RemoveUserData) {
  Remove-Item -LiteralPath (Join-Path $env:APPDATA '到面') -Recurse -Force
}

# 安装目录包含正在运行的脚本本身，交给一个隐藏的后台进程稍后删除。
$escapedDir = $installDir.Replace("'", "''")
$cleanup = "Start-Sleep -Milliseconds 900; Remove-Item -LiteralPath '$escapedDir' -Recurse -Force"
$encoded = [Convert]::ToBase64String([Text.Encoding]::Unicode.GetBytes($cleanup))
Start-Process -FilePath 'powershell.exe' -WindowStyle Hidden -ArgumentList @('-NoProfile', '-WindowStyle', 'Hidden', '-EncodedCommand', $encoded)

Write-Output '到面已卸载。面试记忆仍保留在用户目录；如需一并清除，请使用 -RemoveUserData 参数。'
