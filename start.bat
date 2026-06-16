@echo off
echo ========================================
echo   简易群发邮件助手 - 启动脚本
echo ========================================
echo.

:: 检查 Python
python --version >nul 2>&1
if errorlevel 1 (
    echo [错误] 未找到 Python，请先安装 Python 3.8+
    pause
    exit /b 1
)

:: 检查并安装依赖
echo [1/2] 检查依赖...
pip show fastapi >nul 2>&1
if errorlevel 1 (
    echo [信息] 正在安装依赖...
    pip install -r requirements.txt
    if errorlevel 1 (
        echo [错误] 依赖安装失败
        pause
        exit /b 1
    )
) else (
    echo [信息] 依赖已安装
)

:: 启动服务
echo.
echo [2/2] 启动服务...
echo.
echo ========================================
echo   服务已启动！
echo   访问地址: http://localhost:8000
echo   按 Ctrl+C 停止服务
echo ========================================
echo.

python main.py

pause
