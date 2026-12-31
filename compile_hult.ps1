$ErrorActionPreference = "Stop"

$dir = Split-Path -Parent $MyInvocation.MyCommand.Path
$html = Join-Path $dir "hult_onepager.html"
$pdf = Join-Path $dir "hult_onepager.pdf"
$edge = "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"
$uri = ([System.Uri]$html).AbsoluteUri

$edgeArgs = @(
  "--headless",
  "--disable-gpu",
  "--no-sandbox",
  "--no-pdf-header-footer",
  "--print-to-pdf=`"$pdf`"",
  "`"$uri`""
)

$proc = Start-Process -FilePath $edge -ArgumentList $edgeArgs -Wait -PassThru -NoNewWindow
if ($proc.ExitCode -ne 0) {
  throw "PDF export failed with exit code $($proc.ExitCode)"
}
Write-Host "PDF generated: $pdf"
