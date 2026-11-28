@echo off
chcp 65001 >nul
title ComfyUI 无限画布 v1.0 - 统一控制台
cd /d "%~dp0"

echo ============================================
echo   ComfyUI 无限画布 v1.0 - 统一控制台
echo ============================================
echo.

REM M 版不自带 node，复用隔壁定制版的便携 Node 22
set "NODE_EXE=%~dp0..\ComfyUI-Canvas\node\node.exe"
if not exist "%NODE_EXE%" (
    echo [错误] 未找到便携 Node：%NODE_EXE%
    echo         请确认 D:\ComfyUI-Easy\ComfyUI-Canvas\node\node.exe 存在
    pause
    exit /b 1
)

if not exist "%~dp0gateway\console.js" (
    echo [错误] 未找到 gateway\console.js
    pause
    exit /b 1
)

if not exist "%~dp0apps\cli\dist\index.js" (
    echo [错误] 未找到 v1.0 CLI 构建产物 apps\cli\dist\index.js
    echo         请先执行：pnpm build:cli
    pause
    exit /b 1
)

REM 单窗口启动：ComfyUI(8188) / 网关(8190) / 画布 v1.0(17371)
REM 快捷键：0/A 全部日志  1/2/3 筛选  R 重启  S 停止  B 浏览器  H 帮助  Q 退出
"%NODE_EXE%" "%~dp0gateway\console.js" %*

if errorlevel 1 (
    echo.
    echo [错误] 控制台异常退出，请查看上方日志
    pause
)
