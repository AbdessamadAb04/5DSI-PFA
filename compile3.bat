@echo off
set "PDFSOURCE=BlitzForce/documentation/latex/latex.md"
set "OUTDIR=BlitzForce/documentation/latex"
setlocal EnableDelayedExpansion
for /L %%i in (1,1,3) do (
    set "cmd=pdflatex -interaction=nonstopmode -output-dir !OUTDIR! !PDFSOURCE!"
    cmd /c "!cmd!"
)
echo Done