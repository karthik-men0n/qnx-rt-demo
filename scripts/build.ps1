# Build rt-demo on a Windows host with QNX SDP 8.0.
#   .\scripts\build.ps1                 # x86_64 (QEMU)
#   .\scripts\build.ps1 -Arch aarch64   # Raspberry Pi 5
#   .\scripts\build.ps1 -SdpPath D:\qnx800
param(
    [ValidateSet("x86_64", "aarch64")] [string]$Arch = "x86_64",
    [string]$SdpPath = "$env:USERPROFILE\qnx800"
)
$ErrorActionPreference = "Stop"

# Load the SDP environment (QNX_HOST, QNX_TARGET, PATH) if it is not set yet.
if (-not $env:QNX_HOST) {
    $envBat = Join-Path $SdpPath "qnxsdp-env.bat"
    if (-not (Test-Path $envBat)) {
        throw "QNX SDP not found at $SdpPath. Install it via QNX Software Center, or pass -SdpPath."
    }
    cmd /c "`"$envBat`" > nul && set" | ForEach-Object {
        if ($_ -match "^([^=]+)=(.*)$") { Set-Item -Path "env:$($matches[1])" -Value $matches[2] }
    }
}

$variant = if ($Arch -eq "aarch64") { "gcc_ntoaarch64le" } else { "gcc_ntox86_64" }
$root = Split-Path -Parent $PSScriptRoot
$out = "build/$Arch"

# Use relative paths: the QNX linker rejects absolute Windows paths containing
# spaces or parentheses (e.g. "D:\New folder (12)").
Push-Location $root
try {
    New-Item -ItemType Directory -Force $out | Out-Null
    $srcs = @(Get-ChildItem "src" -Filter *.c | ForEach-Object { "src/$($_.Name)" })
    & qcc "-V$variant" -Wall -Wextra -O2 -std=gnu11 -o "$out/rt-demo" @srcs
    if ($LASTEXITCODE -ne 0) { throw "qcc failed ($LASTEXITCODE)" }
} finally {
    Pop-Location
}
Write-Host "Built $root\$out\rt-demo for $Arch (QNX_TARGET=$env:QNX_TARGET)"
