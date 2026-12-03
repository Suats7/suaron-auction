@echo off
chcp 65001 >nul
title SUARON AUCTION - Arkadasla Online Oyna
cd /d "%~dp0"
node "%~dp0scripts\play-with-friend.mjs" %*
if errorlevel 1 (
  echo.
  echo [SUARON] Baslatma sirasinda hata olustu. Yukaridaki mesaji kontrol edip bir tusa basin.
  pause >nul
  exit /b 1
)
