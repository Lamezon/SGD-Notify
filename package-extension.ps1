# Empacota a extensão em um ZIP limpo pronto para envio na Chrome Web Store
$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$extDir = Join-Path $root 'extension'
$distDir = Join-Path $root 'dist'

$manifestPath = Join-Path $extDir 'manifest.json'
$manifest = Get-Content -Raw -Encoding UTF8 $manifestPath | ConvertFrom-Json
$version = $manifest.version

if ($manifest.description.Length -gt 132) {
  throw "Erro: manifest.json description excede 132 caracteres ($($manifest.description.Length))."
}

New-Item -ItemType Directory -Force -Path $distDir | Out-Null
Get-ChildItem -Path $distDir -Filter 'sgd-monitor-v*.zip' -File -ErrorAction SilentlyContinue | Remove-Item -Force
$zipPath = Join-Path $distDir "sgd-monitor-v$version.zip"

Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem

$zip = [System.IO.Compression.ZipFile]::Open($zipPath, [System.IO.Compression.ZipArchiveMode]::Create)
try {
  $excludePatterns = @('*.map', '*.md', '.DS_Store', 'Thumbs.db', '*.test.*', '*.spec.*')
  $files = Get-ChildItem -Path $extDir -Recurse -File
  foreach ($f in $files) {
    $skip = $false
    foreach ($pat in $excludePatterns) {
      if ($f.Name -like $pat) { $skip = $true; break }
    }
    if ($skip) { continue }

    $rel = $f.FullName.Substring($extDir.Length + 1).Replace('\', '/')
    [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile(
      $zip,
      $f.FullName,
      $rel,
      [System.IO.Compression.CompressionLevel]::Optimal
    ) | Out-Null
  }
} finally {
  $zip.Dispose()
}

$sizeKb = [Math]::Round((Get-Item $zipPath).Length / 1KB, 1)
Write-Output "Empacotado com sucesso: $zipPath ($sizeKb KB)"

$versionJsonPath = Join-Path $root 'version.json'
$existingNotes = 'Nova versão disponível no GitHub.'
if (Test-Path $versionJsonPath) {
  try {
    $prev = Get-Content -Raw -Encoding UTF8 $versionJsonPath | ConvertFrom-Json
    if ($prev.notes) { $existingNotes = [string]$prev.notes }
  } catch {}
}
$versionPayload = [ordered]@{
  version     = $version
  releasedAt  = (Get-Date -Format 'yyyy-MM-dd')
  downloadUrl = "https://github.com/Lamezon/SGD-Notify/raw/main/dist/sgd-monitor-v$version.zip"
  notesUrl    = 'https://github.com/Lamezon/SGD-Notify'
  notes       = $existingNotes
}
$versionPayload | ConvertTo-Json -Depth 3 | Set-Content -Path $versionJsonPath -Encoding UTF8
Write-Output "version.json atualizado para v$version"
