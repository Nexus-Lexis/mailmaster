import smtplib
from email.mime.text import MIMEText
from email.mime.multipart import MIMEMultipart
from typing import List, Dict
import asyncio
from datetime import datetime
import database as db

# 邮件模板（用于变量替换）
def replace_template_vars(template: str, variables: Dict) -> str:
    """替换模板变量"""
    result = template
    for key, value in variables.items():
        result = result.replace("{{" + key + "}}", str(value))
    return result

async def send_single_email(to_email: str, subject: str, html_content: str) -> bool:
    """发送单封邮件"""
    try:
        # 从数据库读取 SMTP 配置
        smtp_config = {
            "host": await db.get_setting('smtp_host', 'smtp.qq.com'),
            "port": int(await db.get_setting('smtp_port', '465')),
            "username": await db.get_setting('smtp_username', ''),
            "password": await db.get_setting('smtp_password', ''),
            "use_ssl": (await db.get_setting('smtp_use_ssl', 'true')).lower() == 'true'
        }

        # 检查配置是否完整
        if not smtp_config['username'] or not smtp_config['password']:
            print("错误：SMTP 配置不完整，请先在设置中配置邮箱信息")
            return False

        msg = MIMEMultipart('alternative')
        msg['Subject'] = subject
        msg['From'] = smtp_config['username']
        msg['To'] = to_email

        html_part = MIMEText(html_content, 'html', 'utf-8')
        msg.attach(html_part)

        if smtp_config['use_ssl']:
            server = smtplib.SMTP_SSL(smtp_config['host'], smtp_config['port'])
        else:
            server = smtplib.SMTP(smtp_config['host'], smtp_config['port'])
            server.starttls()

        server.login(smtp_config['username'], smtp_config['password'])
        server.sendmail(smtp_config['username'], to_email, msg.as_string())
        server.quit()

        return True
    except Exception as e:
        print(f"发送失败 {to_email}: {str(e)}")
        return False

async def send_batch_emails(
    subscribers: List[Dict],
    subject: str,
    html_content: str,
    variables: Dict = None
) -> Dict:
    """批量发送邮件"""
    if variables is None:
        variables = {
            "date": datetime.now().strftime("%Y年%m月%d日"),
            "unsubscribe_url": "#unsubscribe"
        }

    success_count = 0
    failed_count = 0
    errors = []

    for subscriber in subscribers:
        email = subscriber['email']
        name = subscriber.get('name', '')

        vars_with_name = {**variables, "name": name or "用户"}

        # 替换主题和内容中的变量
        final_subject = replace_template_vars(subject, vars_with_name)
        final_content = replace_template_vars(html_content, vars_with_name)

        # 每次发送间隔 1 秒，避免被封
        await asyncio.sleep(1)

        if await send_single_email(email, final_subject, final_content):
            success_count += 1
        else:
            failed_count += 1
            errors.append(email)

    return {
        "success": success_count,
        "failed": failed_count,
        "errors": errors
    }
