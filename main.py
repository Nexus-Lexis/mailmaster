from fastapi import FastAPI, HTTPException
from fastapi.staticfiles import StaticFiles
from fastapi.responses import HTMLResponse, FileResponse
from pydantic import BaseModel, EmailStr
from typing import Optional, List
import database as db
import email_sender
import asyncio
from contextlib import asynccontextmanager

@asynccontextmanager
async def lifespan(app: FastAPI):
    await db.init_db()
    yield

app = FastAPI(title="群发邮件助手", version="3.0.0", lifespan=lifespan)

app.mount("/static", StaticFiles(directory="static"), name="static")

# ==================== 数据模型 ====================

class SubscriberCreate(BaseModel):
    email: EmailStr
    name: Optional[str] = ""

class SendRequest(BaseModel):
    template_id: str
    subscriber_ids: List[int]
    subject: Optional[str] = None
    content: Optional[str] = None
    custom_variables: Optional[dict] = None

class SettingsUpdate(BaseModel):
    smtp_host: Optional[str] = None
    smtp_port: Optional[str] = None
    smtp_username: Optional[str] = None
    smtp_password: Optional[str] = None
    smtp_use_ssl: Optional[bool] = None
    site_name: Optional[str] = None

class TemplateCreate(BaseModel):
    name: str
    subject: str
    html: str

class TemplateUpdate(BaseModel):
    name: Optional[str] = None
    subject: Optional[str] = None
    html: Optional[str] = None

class SmtpTestRequest(BaseModel):
    smtp_host: str
    smtp_port: str
    smtp_username: str
    smtp_password: str
    smtp_use_ssl: bool = True

# ==================== 页面路由 ====================

@app.get("/", response_class=HTMLResponse)
async def read_root():
    return FileResponse("static/index.html")

# ==================== 订阅者 API ====================

@app.post("/api/subscribers")
async def add_subscriber(subscriber: SubscriberCreate):
    success = await db.add_subscriber(subscriber.email, subscriber.name or "")
    if success:
        return {"message": "添加成功", "email": subscriber.email}
    raise HTTPException(status_code=400, detail="该邮箱已订阅")

@app.get("/api/subscribers")
async def list_subscribers():
    subscribers = await db.get_subscribers(active_only=True)
    return {
        "subscribers": [
            {"id": s[0], "email": s[1], "name": s[2], "subscribed_at": s[3]}
            for s in subscribers
        ]
    }

@app.delete("/api/subscribers/{subscriber_id}")
async def remove_subscriber(subscriber_id: int):
    await db.delete_subscriber(subscriber_id)
    return {"message": "删除成功"}

# ==================== 模板 API ====================

@app.get("/api/templates")
async def get_templates():
    templates = await db.get_all_templates()
    return {"templates": templates}

@app.get("/api/templates/{template_id}")
async def get_template(template_id: str):
    template = await db.get_template(template_id)
    if not template:
        raise HTTPException(status_code=404, detail="模板不存在")
    return template

@app.post("/api/templates")
async def create_template(template: TemplateCreate):
    template_id = f"custom_{int(asyncio.get_event_loop().time() * 1000)}"
    await db.add_template(template_id, template.name, template.subject, template.html)
    return {"message": "模板创建成功", "id": template_id}

@app.put("/api/templates/{template_id}")
async def update_template(template_id: str, template: TemplateUpdate):
    existing = await db.get_template(template_id)
    if not existing:
        raise HTTPException(status_code=404, detail="模板不存在")
    if existing['is_system']:
        raise HTTPException(status_code=400, detail="系统模板不允许修改")

    update_data = {}
    if template.name is not None: update_data['name'] = template.name
    if template.subject is not None: update_data['subject'] = template.subject
    if template.html is not None: update_data['html'] = template.html

    if update_data:
        await db.update_template(template_id, **update_data)
    return {"message": "模板更新成功"}

@app.delete("/api/templates/{template_id}")
async def delete_template(template_id: str):
    existing = await db.get_template(template_id)
    if not existing:
        raise HTTPException(status_code=404, detail="模板不存在")
    if existing['is_system']:
        raise HTTPException(status_code=400, detail="系统模板不允许删除")
    await db.delete_template(template_id)
    return {"message": "模板删除成功"}

# ==================== 发送邮件 API ====================

@app.post("/api/send")
async def send_emails(request: SendRequest):
    smtp_username = await db.get_setting('smtp_username', '')
    smtp_password = await db.get_setting('smtp_password', '')
    if not smtp_username or not smtp_password:
        raise HTTPException(status_code=400, detail="请先在设置中配置邮箱信息")

    template = await db.get_template(request.template_id)
    if not template:
        raise HTTPException(status_code=400, detail="模板不存在")

    if not request.subscriber_ids:
        raise HTTPException(status_code=400, detail="请至少选择一个订阅者")

    subscribers = await db.get_subscribers_by_ids(request.subscriber_ids)
    if not subscribers:
        raise HTTPException(status_code=400, detail="未找到有效的订阅者")

    from datetime import datetime
    variables = {"date": datetime.now().strftime("%Y年%m月%d日"), "unsubscribe_url": "#unsubscribe"}
    if request.custom_variables:
        variables.update(request.custom_variables)

    html_content = request.content if request.content else template['html']
    subject = request.subject or template['subject']

    subscriber_list = [{"email": s[1], "name": s[2]} for s in subscribers]

    result = await email_sender.send_batch_emails(
        subscribers=subscriber_list, subject=subject, html_content=html_content, variables=variables
    )

    await db.log_send(
        subject=email_sender.replace_template_vars(subject, variables),
        template_id=request.template_id,
        total=len(subscriber_list),
        success=result['success'],
        failed=result['failed']
    )

    return {
        "message": f"发送完成: 成功 {result['success']} 封, 失败 {result['failed']} 封",
        "success": result['success'], "failed": result['failed'],
        "errors": result['errors'][:10]
    }

@app.get("/api/send-logs")
async def get_send_logs():
    logs = await db.get_send_logs(limit=100)
    return {
        "logs": [
            {"id": l[0], "subject": l[1], "template_id": l[2],
             "total_count": l[3], "success_count": l[4], "failed_count": l[5], "sent_at": l[6]}
            for l in logs
        ]
    }

@app.get("/api/stats")
async def get_stats():
    return await db.get_stats()

# ==================== 配置管理 API ====================

@app.get("/api/settings")
async def get_settings():
    settings = await db.get_all_settings()
    if settings.get('smtp_password'):
        settings['smtp_password'] = '********'
    settings['is_configured'] = bool(
        await db.get_setting('smtp_username', '') and await db.get_setting('smtp_password', '')
    )
    return settings

@app.post("/api/settings")
async def save_settings(settings: SettingsUpdate):
    update_data = {}
    if settings.smtp_host is not None: update_data['smtp_host'] = settings.smtp_host
    if settings.smtp_port is not None: update_data['smtp_port'] = settings.smtp_port
    if settings.smtp_username is not None: update_data['smtp_username'] = settings.smtp_username
    if settings.smtp_password is not None and settings.smtp_password != '********':
        update_data['smtp_password'] = settings.smtp_password
    if settings.smtp_use_ssl is not None: update_data['smtp_use_ssl'] = str(settings.smtp_use_ssl).lower()
    if settings.site_name is not None: update_data['site_name'] = settings.site_name
    if update_data:
        await db.update_settings(update_data)
    return {"message": "配置保存成功"}

@app.post("/api/settings/test-smtp")
async def test_smtp_connection():
    try:
        smtp_config = {
            "host": await db.get_setting('smtp_host', ''),
            "port": int(await db.get_setting('smtp_port', '465')),
            "username": await db.get_setting('smtp_username', ''),
            "password": await db.get_setting('smtp_password', ''),
            "use_ssl": (await db.get_setting('smtp_use_ssl', 'true')).lower() == 'true'
        }
        if not smtp_config['username'] or not smtp_config['password']:
            return {"success": False, "message": "请先填写邮箱配置"}
        return await check_smtp_connection(smtp_config)
    except Exception as e:
        return {"success": False, "message": f"连接失败: {str(e)}"}

@app.post("/api/settings/test-smtp-with-config")
async def test_smtp_connection_with_config(config: SmtpTestRequest):
    try:
        smtp_config = {
            "host": config.smtp_host,
            "port": int(config.smtp_port),
            "username": config.smtp_username,
            "password": config.smtp_password,
            "use_ssl": config.smtp_use_ssl
        }
        if not smtp_config['username'] or not smtp_config['password']:
            return {"success": False, "message": "请填写邮箱地址和授权码"}
        return await check_smtp_connection(smtp_config)
    except Exception as e:
        return {"success": False, "message": f"连接失败: {str(e)}"}

async def check_smtp_connection(smtp_config: dict):
    import smtplib
    try:
        if smtp_config['use_ssl']:
            server = smtplib.SMTP_SSL(smtp_config['host'], smtp_config['port'])
        else:
            server = smtplib.SMTP(smtp_config['host'], smtp_config['port'])
            server.starttls()
        server.login(smtp_config['username'], smtp_config['password'])
        server.quit()
        return {"success": True, "message": "SMTP 连接测试成功！"}
    except Exception as e:
        return {"success": False, "message": f"连接失败: {str(e)}"}

# ==================== 启动 ====================

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)
