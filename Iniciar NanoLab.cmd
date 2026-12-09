@echo off
setlocal
cd /d "%~dp0"
where python >nul 2>nul
if errorlevel 1 (
    echo NanoLab requiere Python 3.10 o posterior en PATH.
    pause
    exit /b 1
)
python -B -m nanolab.servidor --abrir
if errorlevel 1 pause
