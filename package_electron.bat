@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"

if not exist node_modules (
  echo [XGLayoutKit] 正在安装 npm 依赖...
  call npm install
  if errorlevel 1 (
    echo [XGLayoutKit] npm install 失败，请检查 Node.js 与网络后重试。
    pause
    exit /b 1
  )
)

if not exist node_modules\electron\dist\electron.exe (
  echo [XGLayoutKit] 检查 Electron 二进制...
  call node scripts\ensure-electron.mjs
  if errorlevel 1 (
    pause
    exit /b 1
  )
)

echo [XGLayoutKit] 构建前端（tsc + vite）...
call npm run build
if errorlevel 1 (
  echo [XGLayoutKit] 前端构建失败。
  pause
  exit /b 1
)

echo [XGLayoutKit] 打包 Electron 应用（Windows 安装包 + 便携版）...
call npx electron-builder --win
if errorlevel 1 (
  echo [XGLayoutKit] Electron 打包失败，请检查网络/镜像设置。
  pause
  exit /b 1
)

echo.
echo [XGLayoutKit] 打包完成，产物位于 release\ 目录：
dir /b release\*.exe 2>nul
echo.
pause
endlocal
