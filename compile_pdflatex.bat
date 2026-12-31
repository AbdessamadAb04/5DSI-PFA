@echo off
set "PDFSOURCE=BlitzForce/documentation/latex/latex.md"
set "OUTDIR=BlitzForce/documentation/latex"
for /L %%i in (1,1,3) do (
    call "C:\Users\Dell\scoop\apps\miktex\current\texmfs\install\miktex\bin\x64\pdflatex.exe" -interaction=nonstopmode -output-dir "%OUTDIR%" "%PDFSOURCE%"
)
echo PDF generation complete