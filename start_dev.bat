@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"

if not exist node_modules (
  echo [XGLayoutKit] 首次运行：正在安装 npm 依赖...
  call npm install
  if errorlevel 1 (
    echo [XGLayoutKit] npm install 失败，请检查 Node.js 与网络后重试。
    pause
    exit /b 1
  )
)

if /i "%1"=="electron" (
  echo [XGLayoutKit] 以 Electron 开发模式启动（热更新）...
  call npm run electron:dev
) else (
  echo [XGLayoutKit] 启动 Web 编辑器：http://localhost:5173/ （Ctrl+C 结束）
  echo 提示：start_dev.bat electron 可启动桌面窗口开发模式。
  call npm run dev
)

if errorlevel 1 pause
endlocal
