$ErrorActionPreference = "Stop"
Set-Location -LiteralPath $PSScriptRoot
$config = Join-Path $PSScriptRoot ".env.local"
if (!(Test-Path -LiteralPath $config)) { $config = Join-Path $env:LOCALAPPDATA "MedMate/staging.env" }
if (!(Test-Path -LiteralPath $config)) { throw "Copy .env.example to .env.local and supply the three Supabase settings first." }
if (!(Test-Path -LiteralPath "node_modules/tsx")) {
  pnpm.cmd install --frozen-lockfile
  if ($LASTEXITCODE -ne 0) { throw "Installation failed" }
}
pnpm.cmd run build
if ($LASTEXITCODE -ne 0) { throw "Build failed" }
node --env-file="$config" --import tsx run-local.mjs
