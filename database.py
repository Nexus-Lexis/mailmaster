import aiosqlite
import os
from datetime import datetime
from typing import List

DB_PATH = "email_sender.db"

async def init_db():
    """初始化数据库"""
    async with aiosqlite.connect(DB_PATH) as db:
        # 系统配置表
        await db.execute("""
            CREATE TABLE IF NOT EXISTS settings (
                key TEXT PRIMARY KEY,
                value TEXT NOT NULL
            )
        """)

        # 订阅者表
        await db.execute("""
            CREATE TABLE IF NOT EXISTS subscribers (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                email TEXT UNIQUE NOT NULL,
                name TEXT DEFAULT '',
                subscribed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                is_active BOOLEAN DEFAULT 1
            )
        """)

        # 邮件模板表
        await db.execute("""
            CREATE TABLE IF NOT EXISTS templates (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                subject TEXT NOT NULL,
                html TEXT NOT NULL,
                is_system BOOLEAN DEFAULT 0,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        """)

        # 发送记录表
        await db.execute("""
            CREATE TABLE IF NOT EXISTS send_logs (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                subject TEXT NOT NULL,
                template_id TEXT NOT NULL,
                total_count INTEGER DEFAULT 0,
                success_count INTEGER DEFAULT 0,
                failed_count INTEGER DEFAULT 0,
                sent_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        """)

        # 初始化默认配置
        default_settings = {
            'smtp_host': 'smtp.qq.com',
            'smtp_port': '465',
            'smtp_username': '',
            'smtp_password': '',
            'smtp_use_ssl': 'true',
            'site_name': '群发邮件助手'
        }
        for key, value in default_settings.items():
            await db.execute(
                "INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)",
                (key, value)
            )

        # 初始化系统模板
        await init_system_templates(db)

        await db.commit()

async def init_system_templates(db):
    """初始化系统模板"""
    cursor = await db.execute("SELECT COUNT(*) FROM templates WHERE is_system = 1")
    count = (await cursor.fetchone())[0]
    if count > 0:
        return

    templates = [
        {
            "id": "welcome",
            "name": "欢迎邮件",
            "subject": "欢迎加入我们！",
            "html": """<!DOCTYPE html>
<html>
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <style>
        * { margin: 0; padding: 0; box-sizing: border-box; }
        body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background: #f5f5f5; }
        .email-wrapper { max-width: 600px; margin: 0 auto; background: #ffffff; }
        .header { background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); padding: 40px 30px; text-align: center; }
        .header h1 { color: #ffffff; font-size: 28px; font-weight: 600; margin-bottom: 10px; }
        .header p { color: rgba(255,255,255,0.9); font-size: 16px; }
        .content { padding: 40px 30px; }
        .greeting { font-size: 18px; color: #333; margin-bottom: 20px; }
        .text { font-size: 15px; color: #666; line-height: 1.8; margin-bottom: 15px; }
        .cta-button { display: inline-block; background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); color: #ffffff; text-decoration: none; padding: 14px 32px; border-radius: 6px; font-size: 16px; font-weight: 500; margin: 20px 0; }
        .footer { background: #f8f9fa; padding: 30px; text-align: center; }
        .footer p { font-size: 13px; color: #999; margin-bottom: 8px; }
        .footer a { color: #667eea; text-decoration: none; }
    </style>
</head>
<body>
    <div class="email-wrapper">
        <div class="header">
            <h1>欢迎加入我们！</h1>
            <p>感谢您的信任与支持</p>
        </div>
        <div class="content">
            <p class="greeting">亲爱的 {{name}}，</p>
            <p class="text">感谢您订阅我们的邮件列表！我们很高兴与您建立联系。</p>
            <p class="text">我们会定期为您发送最新的资讯和实用内容。</p>
            <a href="#" class="cta-button">了解更多详情</a>
        </div>
        <div class="footer">
            <p>感谢您的订阅！</p>
            <p><a href="{{unsubscribe_url}}">退订</a></p>
        </div>
    </div>
</body>
</html>"""
        },
        {
            "id": "newsletter",
            "name": "资讯周报",
            "subject": "本周精选资讯 - {{date}}",
            "html": """<!DOCTYPE html>
<html>
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <style>
        * { margin: 0; padding: 0; box-sizing: border-box; }
        body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background: #f5f5f5; }
        .email-wrapper { max-width: 600px; margin: 0 auto; background: #ffffff; }
        .header { background: #1a1a2e; padding: 40px 30px; text-align: center; }
        .header h1 { color: #ffffff; font-size: 24px; font-weight: 600; }
        .header .date { color: rgba(255,255,255,0.7); font-size: 14px; margin-top: 8px; }
        .content { padding: 40px 30px; }
        .article { background: #f8f9fa; border-radius: 12px; padding: 24px; margin-bottom: 20px; border-left: 4px solid #667eea; }
        .article-tag { display: inline-block; background: #667eea; color: white; padding: 4px 12px; border-radius: 20px; font-size: 12px; margin-bottom: 12px; }
        .article h3 { font-size: 18px; color: #333; margin-bottom: 8px; }
        .article p { font-size: 14px; color: #666; line-height: 1.6; margin-bottom: 16px; }
        .read-more { display: inline-block; color: #667eea; text-decoration: none; font-size: 14px; font-weight: 500; }
        .footer { background: #f8f9fa; padding: 30px; text-align: center; }
        .footer p { font-size: 13px; color: #999; margin-bottom: 8px; }
        .footer a { color: #667eea; text-decoration: none; }
    </style>
</head>
<body>
    <div class="email-wrapper">
        <div class="header">
            <h1>📰 本周精选资讯</h1>
            <p class="date">{{date}}</p>
        </div>
        <div class="content">
            <p>亲爱的 {{name}}，</p>
            <p>以下是本周为您精选的内容：</p>
            <div class="article">
                <span class="article-tag">行业洞察</span>
                <h3>行业发展趋势分析</h3>
                <p>深入了解当前市场动态，把握未来发展方向...</p>
                <a href="#" class="read-more">阅读全文 →</a>
            </div>
            <div class="article">
                <span class="article-tag">实用技巧</span>
                <h3>提升工作效率的方法</h3>
                <p>分享一些实用的工作技巧，帮助您提高生产力...</p>
                <a href="#" class="read-more">阅读全文 →</a>
            </div>
        </div>
        <div class="footer">
            <p>感谢您的阅读！</p>
            <p><a href="{{unsubscribe_url}}">退订</a></p>
        </div>
    </div>
</body>
</html>"""
        },
        {
            "id": "product",
            "name": "产品推广",
            "subject": "新品发布 - 为您精心打造",
            "html": """<!DOCTYPE html>
<html>
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <style>
        * { margin: 0; padding: 0; box-sizing: border-box; }
        body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background: #f5f5f5; }
        .email-wrapper { max-width: 600px; margin: 0 auto; background: #ffffff; }
        .hero { background: linear-gradient(135deg, #FF6B6B 0%, #FF8E53 100%); padding: 60px 30px; text-align: center; color: white; }
        .hero h1 { font-size: 32px; font-weight: 700; margin-bottom: 12px; }
        .hero p { font-size: 16px; opacity: 0.9; }
        .content { padding: 40px 30px; }
        .price-box { background: #fff3f3; border: 2px dashed #FF6B6B; border-radius: 12px; padding: 20px; margin: 24px 0; text-align: center; }
        .price { font-size: 36px; color: #FF6B6B; font-weight: 700; }
        .price .original { font-size: 16px; color: #999; text-decoration: line-through; margin-left: 10px; }
        .features-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin: 30px 0; }
        .feature-card { background: #f8f9fa; padding: 20px; border-radius: 12px; text-align: center; }
        .feature-icon { font-size: 32px; margin-bottom: 12px; }
        .feature-title { font-size: 14px; color: #333; font-weight: 600; }
        .cta-button { display: inline-block; background: linear-gradient(135deg, #FF6B6B 0%, #FF8E53 100%); color: #ffffff; text-decoration: none; padding: 16px 48px; border-radius: 8px; font-size: 18px; font-weight: 600; }
        .footer { background: #f8f9fa; padding: 30px; text-align: center; }
        .footer p { font-size: 13px; color: #999; margin-bottom: 8px; }
        .footer a { color: #FF6B6B; text-decoration: none; }
    </style>
</head>
<body>
    <div class="email-wrapper">
        <div class="hero">
            <h1>全新产品震撼上市</h1>
            <p>为您精心打造，超乎想象的体验</p>
        </div>
        <div class="content">
            <p>亲爱的 {{name}}，</p>
            <p>我们非常高兴地向您介绍我们的最新产品！</p>
            <div class="price-box">
                <p>限时特惠价</p>
                <p class="price">¥299 <span class="original">¥599</span></p>
            </div>
            <div class="features-grid">
                <div class="feature-card"><div class="feature-icon">⚡</div><div class="feature-title">极速体验</div></div>
                <div class="feature-card"><div class="feature-icon">🛡️</div><div class="feature-title">安全可靠</div></div>
                <div class="feature-card"><div class="feature-icon">🎨</div><div class="feature-title">精美设计</div></div>
                <div class="feature-card"><div class="feature-icon">💎</div><div class="feature-title">优质品质</div></div>
            </div>
            <div style="text-align: center;"><a href="#" class="cta-button">立即抢购</a></div>
        </div>
        <div class="footer"><p>如有疑问，请联系我们：support@example.com</p><p><a href="{{unsubscribe_url}}">退订</a></p></div>
    </div>
</body>
</html>"""
        }
    ]

    for template in templates:
        await db.execute(
            "INSERT OR IGNORE INTO templates (id, name, subject, html, is_system) VALUES (?, ?, ?, ?, 1)",
            (template['id'], template['name'], template['subject'], template['html'])
        )

# ==================== 订阅者操作 ====================

async def add_subscriber(email: str, name: str = ""):
    async with aiosqlite.connect(DB_PATH) as db:
        try:
            await db.execute("INSERT INTO subscribers (email, name) VALUES (?, ?)", (email, name))
            await db.commit()
            return True
        except aiosqlite.IntegrityError:
            return False

async def get_subscribers(active_only: bool = True):
    async with aiosqlite.connect(DB_PATH) as db:
        if active_only:
            cursor = await db.execute(
                "SELECT id, email, name, subscribed_at FROM subscribers WHERE is_active = 1 ORDER BY subscribed_at DESC"
            )
        else:
            cursor = await db.execute(
                "SELECT id, email, name, subscribed_at, is_active FROM subscribers ORDER BY subscribed_at DESC"
            )
        return await cursor.fetchall()

async def get_subscribers_by_ids(ids: List[int]):
    async with aiosqlite.connect(DB_PATH) as db:
        placeholders = ','.join('?' * len(ids))
        cursor = await db.execute(
            f"SELECT id, email, name FROM subscribers WHERE id IN ({placeholders}) AND is_active = 1",
            ids
        )
        return await cursor.fetchall()

async def delete_subscriber(subscriber_id: int):
    async with aiosqlite.connect(DB_PATH) as db:
        await db.execute("DELETE FROM subscribers WHERE id = ?", (subscriber_id,))
        await db.commit()

# ==================== 模板操作 ====================

async def get_all_templates():
    async with aiosqlite.connect(DB_PATH) as db:
        db.row_factory = aiosqlite.Row
        cursor = await db.execute("SELECT id, name, subject, created_at FROM templates ORDER BY is_system DESC, created_at DESC")
        rows = await cursor.fetchall()
        return [dict(row) for row in rows]

async def get_template(template_id: str):
    async with aiosqlite.connect(DB_PATH) as db:
        db.row_factory = aiosqlite.Row
        cursor = await db.execute("SELECT * FROM templates WHERE id = ?", (template_id,))
        row = await cursor.fetchone()
        return dict(row) if row else None

async def add_template(template_id: str, name: str, subject: str, html: str):
    async with aiosqlite.connect(DB_PATH) as db:
        await db.execute(
            "INSERT INTO templates (id, name, subject, html, is_system) VALUES (?, ?, ?, ?, 0)",
            (template_id, name, subject, html)
        )
        await db.commit()

async def update_template(template_id: str, **kwargs):
    async with aiosqlite.connect(DB_PATH) as db:
        updates = []
        values = []
        for key, value in kwargs.items():
            if key in ['name', 'subject', 'html']:
                updates.append(f"{key} = ?")
                values.append(value)
        if updates:
            updates.append("updated_at = CURRENT_TIMESTAMP")
            values.append(template_id)
            await db.execute(f"UPDATE templates SET {', '.join(updates)} WHERE id = ? AND is_system = 0", values)
            await db.commit()

async def delete_template(template_id: str):
    async with aiosqlite.connect(DB_PATH) as db:
        await db.execute("DELETE FROM templates WHERE id = ? AND is_system = 0", (template_id,))
        await db.commit()

# ==================== 发送记录 ====================

async def log_send(subject: str, template_id: str, total: int, success: int, failed: int):
    async with aiosqlite.connect(DB_PATH) as db:
        await db.execute(
            "INSERT INTO send_logs (subject, template_id, total_count, success_count, failed_count) VALUES (?, ?, ?, ?, ?)",
            (subject, template_id, total, success, failed)
        )
        await db.commit()

async def get_send_logs(limit: int = 100):
    async with aiosqlite.connect(DB_PATH) as db:
        cursor = await db.execute(
            "SELECT * FROM send_logs ORDER BY sent_at DESC LIMIT ?", (limit,)
        )
        return await cursor.fetchall()

async def get_stats():
    async with aiosqlite.connect(DB_PATH) as db:
        cursor = await db.execute("SELECT COUNT(*) FROM subscribers WHERE is_active = 1")
        subscriber_count = (await cursor.fetchone())[0]

        cursor = await db.execute(
            "SELECT SUM(total_count), SUM(success_count), SUM(failed_count) FROM send_logs"
        )
        row = await cursor.fetchone()

        cursor = await db.execute("SELECT COUNT(*) FROM templates")
        template_count = (await cursor.fetchone())[0]

        return {
            "subscriber_count": subscriber_count,
            "total_sent": row[0] or 0,
            "total_success": row[1] or 0,
            "total_failed": row[2] or 0,
            "template_count": template_count
        }

# ==================== 配置管理 ====================

async def get_setting(key: str, default: str = ""):
    async with aiosqlite.connect(DB_PATH) as db:
        cursor = await db.execute("SELECT value FROM settings WHERE key = ?", (key,))
        row = await cursor.fetchone()
        return row[0] if row else default

async def get_all_settings():
    async with aiosqlite.connect(DB_PATH) as db:
        cursor = await db.execute("SELECT key, value FROM settings")
        rows = await cursor.fetchall()
        return {row[0]: row[1] for row in rows}

async def update_settings(settings: dict):
    async with aiosqlite.connect(DB_PATH) as db:
        for key, value in settings.items():
            await db.execute("INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)", (key, str(value)))
        await db.commit()
