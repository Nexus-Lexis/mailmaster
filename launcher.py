"""
群发邮件助手 - 桌面版启动器
自动启动服务并打开浏览器，带系统托盘功能
"""
import sys
import os
import threading
import webbrowser
import time
import signal

# 获取应用所在目录
if getattr(sys, 'frozen', False):
    # 打包后的 exe 运行
    BASE_DIR = os.path.dirname(sys.executable)
else:
    # 开发环境运行
    BASE_DIR = os.path.dirname(os.path.abspath(__file__))

os.chdir(BASE_DIR)

# ==================== 服务启动 ====================

def start_server():
    """启动 FastAPI 服务"""
    import uvicorn
    from main import app
    # 打印启动信息到控制台
    print(f"📧 MailMaster 群发邮件助手 v3.0")
    print(f"="*40)
    print(f"服务地址: http://localhost:8000")
    print(f"按 Ctrl+C 退出程序")
    print(f"="*40)
    uvicorn.run(app, host="0.0.0.0", port=8000, log_level="warning")

def open_browser():
    """延迟打开浏览器"""
    time.sleep(3)
    webbrowser.open("http://localhost:8000")

# ==================== 系统托盘 ====================

def setup_tray():
    """设置系统托盘图标（可选功能）"""
    try:
        import pystray
        from PIL import Image

        icon_path = os.path.join(BASE_DIR, "mail_icon.png")
        if os.path.exists(icon_path):
            icon_image = Image.open(icon_path)
        else:
            # 没有图标文件时创建一个简单的图标
            icon_image = Image.new('RGBA', (64, 64), (102, 126, 234, 255))

        def on_quit(icon, item):
            icon.stop()
            os._exit(0)

        def on_open(icon, item):
            webbrowser.open("http://localhost:8000")

        menu = (
            pystray.MenuItem("打开 MailMaster", on_open, default=True),
            pystray.Menu.SEPARATOR,
            pystray.MenuItem("退出", on_quit),
        )

        icon = pystray.Icon("MailMaster", icon_image, "MailMaster - 群发邮件助手", menu)
        icon.run()
    except ImportError:
        # pystray 未安装，等待用户按 Ctrl+C
        print("提示: 按 Ctrl+C 退出程序")
        while True:
            time.sleep(1)

# ==================== 主程序 ====================

if __name__ == "__main__":
    # 启动服务线程
    server_thread = threading.Thread(target=start_server, daemon=True)
    server_thread.start()

    # 打开浏览器
    threading.Thread(target=open_browser, daemon=True).start()

    # 设置系统托盘或等待退出
    try:
        setup_tray()
    except KeyboardInterrupt:
        print("\n正在退出...")
        sys.exit(0)
