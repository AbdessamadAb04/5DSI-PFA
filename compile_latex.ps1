$ErrorActionPreference = "Stop"

$dir = Join-Path $PSScriptRoot "BlitzForce\documentation\latex"
$source = Join-Path $dir "latex.md"
$pdflatex = "C:\Users\Dell\scoop\apps\miktex\current\texmfs\install\miktex\bin\x64\pdflatex.exe"

Push-Location -LiteralPath $dir
try {
  for ($i = 1; $i -le 2; $i++) {
    $previousPreference = $ErrorActionPreference
    $ErrorActionPreference = "Continue"
    try {
      & $pdflatex --miktex-disable-installer -interaction=nonstopmode -halt-on-error -file-line-error "latex.md"
    } finally {
      $ErrorActionPreference = $previousPreference
    }
    if ($LASTEXITCODE -ne 0) {
      throw "pdflatex pass $i failed with exit code $LASTEXITCODE"
    }
  }
} finally {
  Pop-Location
}

$pdfPath = Join-Path $dir "latex.pdf"
if (-not (Test-Path -LiteralPath $pdfPath)) {
  throw "PDF not produced: $pdfPath"
}
Write-Host "PDF generated: $pdfPath"
