@echo off
chcp 65001 >nul
title 单人枪战训练场
node "%~dp0serve.mjs" --open
pause
