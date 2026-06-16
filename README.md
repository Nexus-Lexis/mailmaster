# 📧 MailMaster - 群发邮件助手

一款轻量级的群发邮件桌面工具。基于 FastAPI 构建，数据存储在本地 SQLite，开箱即用。

## ✨ 功能特性

| 功能 | 说明 |
|------|------|
| 📬 **订阅者管理** | 单个添加、批量导入（支持多种分隔符） |
| 🎨 **邮件模板** | 3 个精美内置模板，支持自定义创建和编辑 |
| ✉️ **群发邮件** | 富文本编辑器，勾选订阅者发送 |
| 📊 **发送记录** | 成功率进度条、分页、搜索、CSV导出 |
| ⚙️ **SMTP 配置** | 支持 QQ/163/Gmail 等主流邮箱，页面配置 |
| 💾 **本地存储** | 所有数据保存在本地 SQLite |

## 🚀 快速开始

### 方式一：运行 exe（推荐）

从 [Releases](https://github.com/yourusername/mailmaster/releases) 下载最新版本，解压后双击 `MailMaster.exe` 即可运行。

程序会自动打开浏览器访问 `http://localhost:8000`。

### 方式二：源码运行

```bash
# 1. 安装依赖
pip install -r requirements.txt

# 2. 启动服务
python main.py

# 3. 打开浏览器访问
# http://localhost:8000
```

## 📖 使用指南

### 第一步：配置邮箱

1. 点击左侧「系统设置」
2. 选择邮箱类型（如 QQ邮箱）
3. 填写发件人邮箱和授权码
4. 点击「测试连接」验证
5. 点击「保存配置」

> 💡 **授权码获取方式**：
> - **QQ邮箱**: 设置 → 账户 → POP3/SMTP服务 → 生成授权码
> - **163邮箱**: 设置 → POP3/SMTP/IMAP → 开启 → 设置授权码

### 第二步：添加订阅者

支持以下格式批量导入：
```
zhangsan@example.com                 # 纯邮箱
张三,zhangsan@example.com            # 逗号分隔
张三 zhangsan@example.com            # 空格分隔
张三;zhangsan@example.com            # 分号分隔
张三|zhangsan@example.com            # 竖线分隔
张三-zhangsan@example.com            # 短横分隔
```

### 第三步：发送邮件

1. 选择模板（或自定义编辑）
2. 勾选收件人
3. 编辑邮件内容
4. 点击「发送邮件」

## 📁 项目结构

```
email-sender/
├── main.py              # FastAPI 主程序
├── database.py          # SQLite 数据库操作
├── email_sender.py      # 邮件发送引擎
├── launcher.py          # 桌面启动器
├── requirements.txt     # Python 依赖
├── mail_icon.ico        # 应用图标
├── mail_icon.png        # PNG 图标
├── MailMaster.spec      # PyInstaller 打包配置
├── README.md            # 说明文档
├── static/              # 前端静态文件
│   ├── index.html       # 主页面
│   ├── style.css        # 样式
│   └── app.js           # 前端逻辑
└── dist/                # 打包输出
    └── MailMaster/
        └── MailMaster.exe
```

## 🔧 技术栈

- **后端**: Python + FastAPI
- **前端**: HTML + CSS + JavaScript（原生）
- **数据库**: SQLite（`email_sender.db`）
- **桌面打包**: PyInstaller
- **模板**: Font Awesome 图标

## 🖥️ 系统要求

- **操作系统**: Windows 10/11
- **运行环境**: Python 3.8+（源码运行）
- **依赖**: 见 `requirements.txt`

## 💡 常见问题

**Q: 端口被占用怎么办？**
A: 修改 `main.py` 中的 `port=8000` 为其他端口。

**Q: 数据存在哪里？**
A: 所有数据存储在运行目录下的 `email_sender.db` 文件。

**Q: 如何备份数据？**
A: 备份 `email_sender.db` 文件即可。

## 📄 许可证

MIT License

## 🤝 贡献

欢迎提交 Issue 和 Pull Request！