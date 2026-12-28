@echo off
chcp 65001 >nul
title 업무저울 서버 - 이 창을 닫으면 종료됩니다
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js가 필요합니다. https://nodejs.org 에서 LTS 버전을 설치한 뒤 다시 실행하세요.
  pause
  exit /b 1
)
if not exist node_modules (
  echo 처음 실행이라 필요한 파일을 설치합니다...
  call npm ci
  if errorlevel 1 (
    echo 설치하지 못했습니다. 인터넷 연결을 확인하세요.
    pause
    exit /b 1
  )
)
node scripts\serve.mjs %*
echo 서버가 꺼졌습니다.
pause
