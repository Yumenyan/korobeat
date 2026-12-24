@echo off
chcp 65001 >nul
title KOROBEAT
cd /d "%~dp0"
node tools\admin.mjs
pause
