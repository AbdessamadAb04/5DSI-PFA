@echo off
set "PDFSOURCE=BlitzForce/documentation/latex_utf8.md"
set "OUTDIR=BlitzForce/documentation"
setlocal EnableDelayedExpansion
for /L %%i in (1,1,3) do (
    set "cmd=pdflatex -interaction=nonstopmode -output-dir !OUTDIR! !PDFSOURCE!"
    cmd /c "!cmd!"
)
echo Done