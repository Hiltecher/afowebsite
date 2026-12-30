@echo off
title AFO Render
cd /d "%~dp0"
set "B="
for /d %%D in ("%ProgramFiles%\Blender Foundation\Blender*") do if exist "%%D\blender.exe" set "B=%%D\blender.exe"
if not defined B if exist "%ProgramFiles(x86)%\Steam\steamapps\common\Blender\blender.exe" set "B=%ProgramFiles(x86)%\Steam\steamapps\common\Blender\blender.exe"
if not defined B (
  echo Blender was not found. Install it from blender.org, then start this again.
  pause
  exit /b 1
)
echo Starting Blender. The first start can take a minute.
"%B%" --background --factory-startup --python-exit-code 1 --python "app\worker.py" 2>&1 | findstr /b /c:"AFO" /c:"Rendering on" /c:"No graphics" /c:"Starting" /c:"   " /c:"Finished" /c:"Waiting" /c:"That one" /c:"Traceback" /c:"Error" /c:"ModuleNotFound"
echo.
echo It has stopped.
pause
