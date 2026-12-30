@echo off
chcp 65001 >nul
title Studio 9x16 Background Changer (Local)
cd /d "%~dp0"
echo Starting 9:16 Studio Background Changer on http://127.0.0.1:8788 ...
python server.py
pause
