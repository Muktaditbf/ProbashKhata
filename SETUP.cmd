@echo off
cd /d "%~dp0"
python scripts\setup.py
if errorlevel 1 (pause & exit /b 1)
call START.cmd
