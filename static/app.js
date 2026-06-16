// ==================== 全局状态 ====================
let currentPage = 'dashboard';
let subscribers = [];
let templates = [];
let selectedSubscribers = new Set();
let selectedTemplate = null;
let editingTemplateId = null;
let isHtmlMode = false;

// ==================== 初始化 ====================

document.addEventListener('DOMContentLoaded', function() {
    console.log('应用启动...');
    initApp();
});

async function initApp() {
    await Promise.all([
        loadStats(),
        loadSubscribers(),
        loadTemplates(),
        loadSendLogs()
    ]);

    loadSettings();
    updateConfigStatus();
    showPage('dashboard');
}

// ==================== 页面导航 ====================

function showPage(pageName) {
    document.querySelectorAll('.nav-item[data-page]').forEach(item => {
        item.classList.remove('active');
    });
    const navItem = document.querySelector(`.nav-item[data-page="${pageName}"]`);
    if (navItem) navItem.classList.add('active');

    document.querySelectorAll('.page').forEach(page => {
        page.classList.remove('active');
    });
    const page = document.getElementById(`page-${pageName}`);
    if (page) page.classList.add('active');

    currentPage = pageName;

    if (pageName === 'compose') loadComposePage();
    else if (pageName === 'dashboard') loadStats();
}

// ==================== Toast 提示 ====================

function showToast(message, type = 'info') {
    const container = document.getElementById('toast-container');
    const icons = {
        success: 'fas fa-check-circle',
        error: 'fas fa-exclamation-circle',
        info: 'fas fa-info-circle',
        warning: 'fas fa-exclamation-triangle'
    };

    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.innerHTML = `<i class="${icons[type]}"></i><span>${message}</span>`;
    container.appendChild(toast);

    setTimeout(() => {
        toast.style.animation = 'toastSlideIn 0.3s ease reverse';
        setTimeout(() => toast.remove(), 300);
    }, 3000);
}

// ==================== 弹窗管理 ====================

function openModal(modalId) {
    const modal = document.getElementById(modalId);
    if (modal) modal.classList.add('active');
}

function closeModal(modalId) {
    const modal = document.getElementById(modalId);
    if (modal) modal.classList.remove('active');
}

// ==================== 自定义确认弹窗 ====================

let confirmCallback = null;

function showConfirm(message, options = {}) {
    return new Promise((resolve) => {
        const defaults = {
            title: '确认操作', type: 'question',
            confirmText: '确定', cancelText: '取消'
        };
        const config = { ...defaults, ...options };

        const iconMap = {
            warning: 'fas fa-exclamation-triangle', danger: 'fas fa-times-circle',
            info: 'fas fa-info-circle', success: 'fas fa-check-circle', question: 'fas fa-question-circle'
        };
        const btnClassMap = {
            warning: 'btn-warning', danger: 'btn-danger',
            info: 'btn-primary', success: 'btn-success', question: 'btn-primary'
        };

        document.getElementById('confirm-icon').className = `confirm-icon ${config.type}`;
        document.getElementById('confirm-icon').innerHTML = `<i class="${iconMap[config.type] || iconMap.question}"></i>`;
        document.getElementById('confirm-title').textContent = config.title;
        document.getElementById('confirm-message').textContent = message;

        const confirmBtn = document.getElementById('confirm-btn');
        const cancelBtn = document.querySelector('.confirm-footer .btn-secondary');
        confirmBtn.textContent = config.confirmText;
        confirmBtn.className = `btn ${btnClassMap[config.type] || 'btn-primary'}`;
        cancelBtn.textContent = config.cancelText;

        confirmCallback = resolve;
        openModal('modal-confirm');

        const escHandler = function(e) {
            if (e.key === 'Escape') { closeConfirm(); document.removeEventListener('keydown', escHandler); }
        };
        document.addEventListener('keydown', escHandler);
    });
}

function closeConfirm() {
    closeModal('modal-confirm');
    if (confirmCallback) { confirmCallback(false); confirmCallback = null; }
}

function confirmAction() {
    closeModal('modal-confirm');
    if (confirmCallback) { confirmCallback(true); confirmCallback = null; }
}

// ==================== 数据统计 ====================

async function loadStats() {
    try {
        const response = await fetch('/api/stats');
        const data = await response.json();
        document.getElementById('stat-subscribers').textContent = data.subscriber_count;
        document.getElementById('stat-sent').textContent = data.total_sent;
        document.getElementById('stat-success').textContent = data.total_success;
        document.getElementById('stat-templates').textContent = data.template_count;
    } catch (error) {
        console.error('加载统计失败:', error);
    }
}

// ==================== 订阅者管理 ====================

async function loadSubscribers() {
    try {
        const response = await fetch('/api/subscribers');
        const data = await response.json();
        subscribers = data.subscribers;
        renderSubscribers(subscribers);
    } catch (error) {
        console.error('加载订阅者失败:', error);
    }
}

function renderSubscribers(list) {
    const tbody = document.getElementById('subscribers-list');
    if (!tbody) return;

    if (list.length === 0) {
        tbody.innerHTML = `<tr><td colspan="5" style="text-align: center; padding: 40px; color: var(--text-light);">
            <i class="fas fa-inbox" style="font-size: 48px; opacity: 0.3; display: block; margin-bottom: 16px;"></i>暂无订阅者</td></tr>`;
        return;
    }

    tbody.innerHTML = list.map(sub => `
        <tr class="${selectedSubscribers.has(sub.id) ? 'selected' : ''}" data-id="${sub.id}">
            <td><input type="checkbox" ${selectedSubscribers.has(sub.id) ? 'checked' : ''} onchange="toggleSubscriber(${sub.id})"></td>
            <td>${escapeHtml(sub.name || '未命名')}</td>
            <td>${escapeHtml(sub.email)}</td>
            <td>${formatDate(sub.subscribed_at)}</td>
            <td><button class="btn-icon danger" onclick="deleteSubscriber(${sub.id})" title="删除"><i class="fas fa-trash"></i></button></td>
        </tr>
    `).join('');

    updateSelectedCount();
}

function filterSubscribers() {
    const search = document.getElementById('search-subscribers').value.toLowerCase();
    const filtered = subscribers.filter(sub =>
        sub.name.toLowerCase().includes(search) || sub.email.toLowerCase().includes(search)
    );
    renderSubscribers(filtered);
}

function toggleSubscriber(id) {
    if (selectedSubscribers.has(id)) selectedSubscribers.delete(id);
    else selectedSubscribers.add(id);
    updateSelectedCount();
    renderSubscribers(subscribers);
}

function toggleSelectAll() {
    const selectAll = document.getElementById('select-all').checked;
    if (selectAll) subscribers.forEach(sub => selectedSubscribers.add(sub.id));
    else selectedSubscribers.clear();
    updateSelectedCount();
    renderSubscribers(subscribers);
}

function updateSelectedCount() {
    const count = selectedSubscribers.size;
    const countEl = document.getElementById('selected-count');
    const btnEl = document.getElementById('btn-compose-selected');
    if (countEl) countEl.textContent = count;
    if (btnEl) btnEl.disabled = count === 0;
}

function composeToSelected() {
    if (selectedSubscribers.size === 0) { showToast('请先选择订阅者', 'warning'); return; }
    showPage('compose');
}

function showAddSubscriberModal() {
    document.getElementById('new-sub-name').value = '';
    document.getElementById('new-sub-email').value = '';
    openModal('modal-add-subscriber');
}

async function addSubscriber() {
    const name = document.getElementById('new-sub-name').value.trim();
    const email = document.getElementById('new-sub-email').value.trim();
    if (!email) { showToast('请输入邮箱地址', 'error'); return; }
    if (!isValidEmail(email)) { showToast('请输入有效的邮箱地址', 'error'); return; }

    try {
        const response = await fetch('/api/subscribers', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email, name })
        });

        if (response.ok) {
            showToast('添加成功', 'success');
            closeModal('modal-add-subscriber');
            await loadSubscribers();
            await loadStats();
        } else {
            const data = await response.json();
            showToast(data.detail || '添加失败', 'error');
        }
    } catch (error) {
        showToast('网络错误', 'error');
    }
}

async function deleteSubscriber(id) {
    const confirmed = await showConfirm('确定要删除这个订阅者吗？删除后无法恢复。', {
        title: '删除订阅者', type: 'danger', confirmText: '删除'
    });
    if (!confirmed) return;

    try {
        await fetch(`/api/subscribers/${id}`, { method: 'DELETE' });
        selectedSubscribers.delete(id);
        showToast('删除成功', 'success');
        await loadSubscribers();
        await loadStats();
    } catch (error) {
        showToast('删除失败', 'error');
    }
}

function showImportModal() {
    document.getElementById('batch-emails').value = '';
    openModal('modal-import');
}

async function batchImport() {
    const text = document.getElementById('batch-emails').value.trim();
    if (!text) { showToast('请输入邮箱地址', 'error'); return; }

    const lines = text.split('\n').filter(line => line.trim());
    let successCount = 0, failCount = 0;
    const errors = [];

    for (const line of lines) {
        if (!line.trim()) continue;

                // 支持: 逗号 中文逗号 顿号 分号 冒号 竖线 短横 下划线 点 空格 Tab 等
        const parts = line.split(/[,，、;；：:|｜_·\s\t-]+/).filter(p => p.trim());

        let email = '';
        let name = '';

        if (parts.length === 1) {
            // 只有一段，整段当邮箱
            email = parts[0].trim();
        } else {
            // 多段：找出包含 @ 的那段当邮箱，其余拼成姓名
            let emailPart = null;
            let nameParts = [];

            for (const part of parts) {
                const trimmed = part.trim();
                if (trimmed.includes('@')) {
                    emailPart = trimmed;
                } else {
                    nameParts.push(trimmed);
                }
            }

            if (emailPart) {
                email = emailPart;
                name = nameParts.join(' ');
            } else {
                // 没有任何一段含 @，把最后一段当邮箱，前面的当姓名（容错）
                email = parts[parts.length - 1].trim();
                name = parts.slice(0, -1).join(' ').trim();
            }
        }

        if (!isValidEmail(email)) {
            failCount++;
            errors.push(email);
            continue;
        }

        try {
            const response = await fetch('/api/subscribers', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email, name })
            });
            if (response.ok) successCount++;
            else { failCount++; errors.push(email); }
        } catch (error) { failCount++; errors.push(email); }
    }

    const msg = `导入完成: 成功 ${successCount}, 失败 ${failCount}`;
    showToast(msg, successCount > 0 ? 'success' : 'warning');

    if (errors.length > 0) {
        console.log('导入失败的邮箱:', errors);
    }

    closeModal('modal-import');
    await loadSubscribers();
    await loadStats();
}

// ==================== 模板管理 ====================

async function loadTemplates() {
    try {
        const response = await fetch('/api/templates');
        const data = await response.json();
        templates = data.templates;
        renderTemplates();
    } catch (error) { console.error('加载模板失败:', error); }
}

function renderTemplates() {
    const container = document.getElementById('templates-list');
    if (!container) return;

    if (templates.length === 0) {
        container.innerHTML = `<div class="empty-state" style="grid-column: 1 / -1;"><i class="fas fa-palette"></i><p>暂无模板</p></div>`;
        return;
    }

    container.innerHTML = templates.map(t => `
        <div class="template-card">
            <div class="template-preview"><i class="fas fa-envelope"></i></div>
            <div class="template-info">
                <div class="template-name">${escapeHtml(t.name)}</div>
                <div class="template-subject">${escapeHtml(t.subject)}</div>
                <div class="template-actions">
                    <button class="btn btn-small btn-secondary" onclick="editTemplate('${t.id}')"><i class="fas fa-edit"></i> 编辑</button>
                    <button class="btn btn-small btn-secondary" onclick="previewTemplateById('${t.id}')"><i class="fas fa-eye"></i> 预览</button>
                    ${!['welcome', 'newsletter', 'product'].includes(t.id) ? `
                        <button class="btn btn-small btn-danger" onclick="deleteTemplate('${t.id}')"><i class="fas fa-trash"></i></button>
                    ` : ''}
                </div>
            </div>
        </div>
    `).join('');
}

function showCreateTemplateModal() {
    editingTemplateId = null;
    document.getElementById('template-modal-title').textContent = '创建新模板';
    document.getElementById('template-name').value = '';
    document.getElementById('template-subject').value = '';
    document.getElementById('template-html').value = '';
    openModal('modal-template');
}

async function editTemplate(templateId) {
    try {
        const response = await fetch(`/api/templates/${templateId}`);
        const template = await response.json();
        editingTemplateId = templateId;
        document.getElementById('template-modal-title').textContent = '编辑模板';
        document.getElementById('template-name').value = template.name;
        document.getElementById('template-subject').value = template.subject;
        document.getElementById('template-html').value = template.html;
        openModal('modal-template');
    } catch (error) { showToast('加载模板失败', 'error'); }
}

async function saveTemplate() {
    const name = document.getElementById('template-name').value.trim();
    const subject = document.getElementById('template-subject').value.trim();
    const html = document.getElementById('template-html').value.trim();
    if (!name || !subject || !html) { showToast('请填写完整的模板信息', 'error'); return; }

    try {
        let response;
        if (editingTemplateId) {
            response = await fetch(`/api/templates/${editingTemplateId}`, {
                method: 'PUT', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ name, subject, html })
            });
        } else {
            response = await fetch('/api/templates', {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ name, subject, html })
            });
        }

        if (response.ok) {
            showToast(editingTemplateId ? '模板更新成功' : '模板创建成功', 'success');
            closeModal('modal-template');
            await loadTemplates();
            await loadStats();
        } else {
            const data = await response.json();
            showToast(data.detail || '保存失败', 'error');
        }
    } catch (error) { showToast('网络错误', 'error'); }
}

async function deleteTemplate(templateId) {
    const confirmed = await showConfirm('确定要删除这个模板吗？删除后无法恢复。', {
        title: '删除模板', type: 'danger', confirmText: '删除'
    });
    if (!confirmed) return;

    try {
        const response = await fetch(`/api/templates/${templateId}`, { method: 'DELETE' });
        if (response.ok) {
            showToast('模板删除成功', 'success');
            await loadTemplates();
            await loadStats();
        } else {
            const data = await response.json();
            showToast(data.detail || '删除失败', 'error');
        }
    } catch (error) { showToast('删除失败', 'error'); }
}

async function previewTemplateById(templateId) {
    try {
        const response = await fetch(`/api/templates/${templateId}`);
        const template = await response.json();
        showPreview(template.html);
    } catch (error) { showToast('加载模板失败', 'error'); }
}

function previewTemplate() {
    const html = document.getElementById('template-html').value;
    if (!html) { showToast('请先输入模板内容', 'warning'); return; }
    showPreview(html);
}

function showPreview(html) {
    const iframe = document.getElementById('preview-iframe');
    openModal('modal-preview');
    const previewHtml = html
        .replace(/\{\{name\}\}/g, '张三')
        .replace(/\{\{date\}\}/g, new Date().toLocaleDateString('zh-CN'))
        .replace(/\{\{unsubscribe_url\}\}/g, '#');
    iframe.srcdoc = previewHtml;
}

// ==================== 写邮件 ====================

async function loadComposePage() {
    renderTemplateSelector();
    renderRecipientList();
    const editor = document.getElementById('email-editor');
    editor.addEventListener('input', updateCharCount);
    updateComposeSelectedCount();
}

function renderTemplateSelector() {
    const container = document.getElementById('template-selector');
    if (!container) return;
    container.innerHTML = templates.map(t => `
        <div class="template-option ${selectedTemplate === t.id ? 'selected' : ''}" onclick="selectTemplate('${t.id}')">
            <div class="name">${escapeHtml(t.name)}</div>
            <div class="desc">${escapeHtml(t.subject)}</div>
        </div>
    `).join('');
}

async function selectTemplate(templateId) {
    selectedTemplate = templateId;
    try {
        const response = await fetch(`/api/templates/${templateId}`);
        const template = await response.json();
        document.getElementById('email-subject').value = template.subject;
        document.getElementById('email-editor').innerHTML = template.html;
    } catch (error) { showToast('加载模板失败', 'error'); }
    renderTemplateSelector();
    updateCharCount();
}

function renderRecipientList() {
    const container = document.getElementById('recipient-list');
    if (!container) return;

    if (subscribers.length === 0) {
        container.innerHTML = `<div style="padding: 20px; text-align: center; color: var(--text-light); font-size: 13px;">暂无订阅者</div>`;
        return;
    }

    container.innerHTML = subscribers.map(sub => `
        <div class="recipient-item ${selectedSubscribers.has(sub.id) ? 'selected' : ''}" onclick="toggleRecipient(${sub.id})">
            <input type="checkbox" ${selectedSubscribers.has(sub.id) ? 'checked' : ''} onclick="event.stopPropagation(); toggleRecipient(${sub.id})">
            <div class="recipient-info">
                <div class="recipient-name">${escapeHtml(sub.name || '未命名')}</div>
                <div class="recipient-email">${escapeHtml(sub.email)}</div>
            </div>
        </div>
    `).join('');
}

function toggleRecipient(id) {
    if (selectedSubscribers.has(id)) selectedSubscribers.delete(id);
    else selectedSubscribers.add(id);
    renderRecipientList();
    updateComposeSelectedCount();
}

function selectAllRecipients() {
    subscribers.forEach(sub => selectedSubscribers.add(sub.id));
    renderRecipientList();
    updateComposeSelectedCount();
}

function deselectAllRecipients() {
    selectedSubscribers.clear();
    renderRecipientList();
    updateComposeSelectedCount();
}

function updateComposeSelectedCount() {
    const countEl = document.getElementById('compose-selected-count');
    if (countEl) countEl.textContent = selectedSubscribers.size;
}

function formatText(command) {
    document.execCommand(command, false, null);
    document.getElementById('email-editor').focus();
}

function insertLink() {
    const url = prompt('请输入链接地址:', 'https://');
    if (url) document.execCommand('createLink', false, url);
}

function insertImage() {
    const url = prompt('请输入图片地址:', 'https://');
    if (url) document.execCommand('insertImage', false, url);
}

function toggleHtmlMode() {
    const editor = document.getElementById('email-editor');
    const htmlEditor = document.getElementById('html-editor');
    const toolbarBtn = document.querySelector('[onclick="toggleHtmlMode()"]');

    isHtmlMode = !isHtmlMode;
    if (isHtmlMode) {
        htmlEditor.value = editor.innerHTML;
        editor.style.display = 'none';
        htmlEditor.style.display = 'block';
        toolbarBtn.classList.add('active');
    } else {
        editor.innerHTML = htmlEditor.value;
        editor.style.display = 'block';
        htmlEditor.style.display = 'none';
        toolbarBtn.classList.remove('active');
    }
    updateCharCount();
}

function updateCharCount() {
    const editor = document.getElementById('email-editor');
    const htmlEditor = document.getElementById('html-editor');
    const countEl = document.getElementById('char-count');
    const content = isHtmlMode ? htmlEditor.value : editor.textContent;
    countEl.textContent = content.length;
}

function previewEmail() {
    const editor = document.getElementById('email-editor');
    const htmlEditor = document.getElementById('html-editor');
    const html = isHtmlMode ? htmlEditor.value : editor.innerHTML;
    if (!html) { showToast('请先输入邮件内容', 'warning'); return; }
    showPreview(html);
}

function saveDraft() {
    const subject = document.getElementById('email-subject').value;
    const editor = document.getElementById('email-editor');
    const htmlEditor = document.getElementById('html-editor');
    const content = isHtmlMode ? htmlEditor.value : editor.innerHTML;
    localStorage.setItem('draft_subject', subject);
    localStorage.setItem('draft_content', content);
    localStorage.setItem('draft_template', selectedTemplate || '');
    showToast('草稿已保存', 'success');
}

async function sendEmail() {
    const subject = document.getElementById('email-subject').value.trim();
    const editor = document.getElementById('email-editor');
    const htmlEditor = document.getElementById('html-editor');
    const content = isHtmlMode ? htmlEditor.value : editor.innerHTML;

    if (!subject) { showToast('请输入邮件主题', 'error'); return; }
    if (!content || content === '<br>') { showToast('请输入邮件内容', 'error'); return; }
    if (selectedSubscribers.size === 0) { showToast('请至少选择一个收件人', 'error'); return; }

    const sendConfirmed = await showConfirm(`确定要向 ${selectedSubscribers.size} 位订阅者发送邮件吗？`, {
        title: '确认发送', type: 'info', confirmText: '发送邮件'
    });
    if (!sendConfirmed) return;

    try {
        const response = await fetch('/api/send', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                template_id: selectedTemplate || 'custom',
                subscriber_ids: Array.from(selectedSubscribers),
                subject: subject,
                content: content
            })
        });

        const data = await response.json();

        if (response.ok) {
            showToast(`发送完成: 成功 ${data.success} 封, 失败 ${data.failed} 封`, data.failed > 0 ? 'warning' : 'success');
            localStorage.removeItem('draft_subject');
            localStorage.removeItem('draft_content');
            await loadStats();
            await loadSendLogs();
        } else {
            showToast(data.detail || '发送失败', 'error');
        }
    } catch (error) {
        showToast('网络错误', 'error');
    }
}

// ==================== 发送记录 ====================

let allLogs = [];
let filteredLogs = [];
let currentLogPage = 1;
const logsPerPage = 10;

async function loadSendLogs() {
    try {
        const response = await fetch('/api/send-logs');
        const data = await response.json();
        allLogs = data.logs;
        filteredLogs = [...allLogs];
        renderSendLogs();
        renderRecentLogs(allLogs.slice(0, 5));
        updateLogsCount();
    } catch (error) { console.error('加载发送记录失败:', error); }
}

function filterLogs() {
    const search = document.getElementById('search-logs').value.toLowerCase();
    filteredLogs = allLogs.filter(log =>
        log.subject.toLowerCase().includes(search) ||
        getTemplateName(log.template_id).toLowerCase().includes(search)
    );
    currentLogPage = 1;
    renderSendLogs();
    updateLogsCount();
}

function updateLogsCount() {
    const countEl = document.getElementById('total-logs-count');
    const totalEl = document.getElementById('logs-total');
    if (countEl) countEl.textContent = filteredLogs.length;
    if (totalEl) totalEl.textContent = filteredLogs.length;
}

function renderSendLogs() {
    const tbody = document.getElementById('logs-list');
    if (!tbody) return;

    if (filteredLogs.length === 0) {
        tbody.innerHTML = `<tr><td colspan="7"><div class="el-empty">
            <div class="el-empty__image"><i class="fas fa-inbox"></i></div>
            <div class="el-empty__description">暂无发送记录</div>
            <div class="el-empty__bottom">
                <button class="el-button el-button--primary el-button--small" onclick="showPage('compose')"><i class="fas fa-paper-plane"></i> 去发送邮件</button>
            </div></div></td></tr>`;
        document.getElementById('logs-pager').innerHTML = '';
        return;
    }

    const startIndex = (currentLogPage - 1) * logsPerPage;
    const endIndex = startIndex + logsPerPage;
    const pageData = filteredLogs.slice(startIndex, endIndex);

    tbody.innerHTML = pageData.map(log => {
        const successRate = log.total_count > 0 ? ((log.success_count / log.total_count) * 100).toFixed(1) : 0;
        return `<tr class="log-row" data-id="${log.id}">
            <td><span class="el-tag el-tag--info el-tag--mini">#${log.id}</span></td>
            <td><div class="cell"><i class="fas fa-envelope" style="color: #409eff;"></i><span title="${escapeHtml(log.subject)}">${escapeHtml(log.subject)}</span></div></td>
            <td><span class="el-tag el-tag--primary el-tag--small">${escapeHtml(getTemplateName(log.template_id))}</span></td>
            <td><div class="cell"><i class="fas fa-users" style="color: #909399;"></i><span>${log.total_count}</span></div></td>
            <td>
                <div class="el-progress"><div class="el-progress-bar"><div class="el-progress-bar__inner" style="width: ${successRate}%"></div></div><span class="el-progress__text">${successRate}%</span></div>
                <div style="display: flex; gap: 8px; margin-top: 4px;">
                    <span class="el-tag el-tag--success el-tag--mini"><i class="fas fa-check"></i> ${log.success_count}</span>
                    ${log.failed_count > 0 ? `<span class="el-tag el-tag--danger el-tag--mini"><i class="fas fa-times"></i> ${log.failed_count}</span>` : ''}
                </div>
            </td>
            <td><div class="cell"><i class="fas fa-clock" style="color: #c0c4cc;"></i><span>${formatDateTime(log.sent_at)}</span></div></td>
            <td><div class="cell"><button class="el-button el-button--text el-button--small" onclick="viewLogDetail(${log.id})"><i class="fas fa-eye"></i> 详情</button></div></td>
        </tr>
        <tr class="log-detail-row" id="log-detail-${log.id}" style="display: none;">
            <td colspan="7" class="log-detail-cell"><div class="log-detail-card"><div class="log-detail-grid">
                <div class="log-detail-item"><div class="value">${log.total_count}</div><div class="label">总发送量</div></div>
                <div class="log-detail-item success"><div class="value">${log.success_count}</div><div class="label">发送成功</div></div>
                <div class="log-detail-item failed"><div class="value">${log.failed_count}</div><div class="label">发送失败</div></div>
            </div></div></td>
        </tr>`;
    }).join('');

    renderLogsPagination();
}

function viewLogDetail(logId) {
    const detailRow = document.getElementById(`log-detail-${logId}`);
    if (detailRow) {
        const isVisible = detailRow.style.display !== 'none';
        document.querySelectorAll('.log-detail-row').forEach(row => row.style.display = 'none');
        if (!isVisible) detailRow.style.display = 'table-row';
    }
}

function renderLogsPagination() {
    const pager = document.getElementById('logs-pager');
    if (!pager) return;

    const totalPages = Math.ceil(filteredLogs.length / logsPerPage);
    if (totalPages <= 1) { pager.innerHTML = ''; return; }

    let html = `<button onclick="goToLogPage(${currentLogPage - 1})" ${currentLogPage === 1 ? 'disabled' : ''}><i class="fas fa-chevron-left"></i></button>`;

    let startPage = Math.max(1, currentLogPage - 2);
    let endPage = Math.min(totalPages, startPage + 4);
    if (endPage - startPage + 1 < 5) startPage = Math.max(1, endPage - 4);

    if (startPage > 1) { html += `<li onclick="goToLogPage(1)">1</li>`; if (startPage > 2) html += `<li class="disabled">...</li>`; }
    for (let i = startPage; i <= endPage; i++) html += `<li onclick="goToLogPage(${i})" class="${i === currentLogPage ? 'active' : ''}">${i}</li>`;
    if (endPage < totalPages) { if (endPage < totalPages - 1) html += `<li class="disabled">...</li>`; html += `<li onclick="goToLogPage(${totalPages})">${totalPages}</li>`; }

    html += `<button onclick="goToLogPage(${currentLogPage + 1})" ${currentLogPage === totalPages ? 'disabled' : ''}><i class="fas fa-chevron-right"></i></button>`;
    pager.innerHTML = html;
}

function goToLogPage(page) {
    const totalPages = Math.ceil(filteredLogs.length / logsPerPage);
    if (page < 1 || page > totalPages) return;
    currentLogPage = page;
    renderSendLogs();
}

async function clearLogs() {
    const confirmed = await showConfirm('确定要清空所有发送记录吗？此操作不可恢复。', {
        title: '清空发送记录', type: 'danger', confirmText: '清空记录'
    });
    if (!confirmed) return;
    allLogs = [];
    filteredLogs = [];
    renderSendLogs();
    renderRecentLogs([]);
    updateLogsCount();
    showToast('发送记录已清空', 'success');
}

function exportLogs() {
    if (filteredLogs.length === 0) { showToast('没有可导出的数据', 'warning'); return; }
    let csv = '﻿ID,邮件主题,模板,发送数量,成功数量,失败数量,成功率,发送时间\n';
    filteredLogs.forEach(log => {
        const successRate = log.total_count > 0 ? ((log.success_count / log.total_count) * 100).toFixed(1) + '%' : '0%';
        csv += `${log.id},"${log.subject}","${getTemplateName(log.template_id)}",${log.total_count},${log.success_count},${log.failed_count},${successRate},"${formatDateTime(log.sent_at)}"\n`;
    });
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `发送记录_${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    showToast('导出成功', 'success');
}

function renderRecentLogs(logs) {
    const container = document.getElementById('recent-logs');
    if (!container) return;

    if (logs.length === 0) {
        container.innerHTML = `<div class="el-empty"><div class="el-empty__image"><i class="fas fa-inbox"></i></div><div class="el-empty__description">暂无发送记录</div></div>`;
        return;
    }

    container.innerHTML = logs.map(log => {
        const successRate = log.total_count > 0 ? ((log.success_count / log.total_count) * 100).toFixed(1) : 0;
        return `<div class="log-item" onclick="showPage('logs')" style="cursor: pointer;">
            <div class="log-info">
                <div class="log-subject"><i class="fas fa-envelope" style="color: #409eff; margin-right: 8px;"></i>${escapeHtml(log.subject)}</div>
                <div class="log-meta"><i class="fas fa-clock" style="margin-right: 4px;"></i>${formatDate(log.sent_at)}<span style="margin-left: 12px;"><i class="fas fa-users" style="margin-right: 4px;"></i>${log.total_count} 人</span></div>
            </div>
            <div style="text-align: right;"><div class="el-tag ${log.failed_count > 0 ? 'el-tag--warning' : 'el-tag--success'} el-tag--small"><i class="fas ${log.failed_count > 0 ? 'fa-exclamation-triangle' : 'fa-check-circle'}"></i> ${successRate}%</div></div>
        </div>`;
    }).join('');
}

function getTemplateName(templateId) {
    const template = templates.find(t => t.id === templateId);
    return template ? template.name : templateId;
}

function formatDateTime(dateStr) {
    if (!dateStr) return '';
    const date = new Date(dateStr);
    return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')} ${String(date.getHours()).padStart(2,'0')}:${String(date.getMinutes()).padStart(2,'0')}:${String(date.getSeconds()).padStart(2,'0')}`;
}

// ==================== 系统设置 ====================

async function loadSettings() {
    try {
        const response = await fetch('/api/settings');
        const settings = await response.json();
        document.getElementById('smtp-host').value = settings.smtp_host || '';
        document.getElementById('smtp-port').value = settings.smtp_port || '465';
        document.getElementById('smtp-username').value = settings.smtp_username || '';
        document.getElementById('smtp-password').value = '';
        document.getElementById('smtp-password').placeholder = settings.is_configured ? '已配置（留空则不修改）' : '输入邮箱授权码';
        document.getElementById('smtp-ssl').value = settings.smtp_use_ssl || 'true';
        return settings;
    } catch (error) { console.error('加载设置失败:', error); }
}

async function updateConfigStatus() {
    const settings = await loadSettings();
    const statusIcon = document.querySelector('#config-status .status-icon');
    if (settings && settings.is_configured) {
        statusIcon.classList.remove('unconfigured');
        statusIcon.classList.add('configured');
    } else {
        statusIcon.classList.remove('configured');
        statusIcon.classList.add('unconfigured');
    }
}

function showSettings() {
    openModal('modal-settings');
    loadSettings();
    document.getElementById('smtp-preset').value = '';
    ['smtp-host', 'smtp-port', 'smtp-ssl'].forEach(fieldId => {
        const field = document.getElementById(fieldId);
        field.removeEventListener('input', resetPresetOnInput);
        field.addEventListener('input', resetPresetOnInput);
        field.removeEventListener('change', resetPresetOnInput);
        field.addEventListener('change', resetPresetOnInput);
    });
}

function resetPresetOnInput() { document.getElementById('smtp-preset').value = ''; }

function applySmtpPreset() {
    const select = document.getElementById('smtp-preset');
    const preset = select.value;
    if (!preset) return;
    const [host, port, ssl] = preset.split(':');
    document.getElementById('smtp-host').value = host;
    document.getElementById('smtp-port').value = port;
    document.getElementById('smtp-ssl').value = ssl;
    showToast(`已应用 ${select.options[select.selectedIndex].text} 配置`, 'info');
}

async function saveSettings() {
    const smtpHost = document.getElementById('smtp-host').value.trim();
    const smtpPort = document.getElementById('smtp-port').value.trim();
    const smtpUsername = document.getElementById('smtp-username').value.trim();
    const smtpPassword = document.getElementById('smtp-password').value;
    const smtpSsl = document.getElementById('smtp-ssl').value === 'true';

    if (!smtpHost || !smtpPort || !smtpUsername) { showToast('请填写完整的 SMTP 配置', 'error'); return; }

    const data = { smtp_host: smtpHost, smtp_port: smtpPort, smtp_username: smtpUsername, smtp_use_ssl: smtpSsl };
    if (smtpPassword && smtpPassword !== '已配置（留空则不修改）') data.smtp_password = smtpPassword;

    try {
        const response = await fetch('/api/settings', {
            method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data)
        });
        if (response.ok) {
            showToast('配置保存成功', 'success');
            await updateConfigStatus();
            document.getElementById('smtp-password').value = '';
            document.getElementById('smtp-preset').value = '';
        } else { showToast('保存失败', 'error'); }
    } catch (error) { showToast('网络错误', 'error'); }
}

async function testSmtp() {
    const resultDiv = document.getElementById('smtp-test-result');
    resultDiv.style.display = 'block';
    resultDiv.className = 'test-result';
    resultDiv.innerHTML = '<i class="fas fa-spinner fa-spin"></i> 正在测试连接...';

    const smtpHost = document.getElementById('smtp-host').value.trim();
    const smtpPort = document.getElementById('smtp-port').value.trim();
    const smtpUsername = document.getElementById('smtp-username').value.trim();
    const smtpPassword = document.getElementById('smtp-password').value;
    const smtpSsl = document.getElementById('smtp-ssl').value === 'true';

    if (!smtpHost) { resultDiv.className = 'test-result error'; resultDiv.innerHTML = '<i class="fas fa-times-circle"></i> 请填写 SMTP 服务器'; return; }
    if (!smtpPort) { resultDiv.className = 'test-result error'; resultDiv.innerHTML = '<i class="fas fa-times-circle"></i> 请填写端口号'; return; }
    if (!smtpUsername) { resultDiv.className = 'test-result error'; resultDiv.innerHTML = '<i class="fas fa-times-circle"></i> 请填写发件人邮箱'; return; }
    if (!smtpPassword || smtpPassword === '已配置（留空则不修改）') { resultDiv.className = 'test-result error'; resultDiv.innerHTML = '<i class="fas fa-times-circle"></i> 请填写邮箱授权码'; return; }

    try {
        const response = await fetch('/api/settings/test-smtp-with-config', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ smtp_host: smtpHost, smtp_port: smtpPort, smtp_username: smtpUsername, smtp_password: smtpPassword, smtp_use_ssl: smtpSsl })
        });
        const data = await response.json();
        if (data.success) {
            resultDiv.className = 'test-result success';
            resultDiv.innerHTML = `<i class="fas fa-check-circle"></i> ${data.message}`;
            showToast('SMTP 连接测试成功！', 'success');
        } else {
            resultDiv.className = 'test-result error';
            resultDiv.innerHTML = `<i class="fas fa-times-circle"></i> ${data.message}`;
        }
    } catch (error) { resultDiv.className = 'test-result error'; resultDiv.innerHTML = '<i class="fas fa-times-circle"></i> 网络错误'; }
}

// ==================== 工具函数 ====================

function isValidEmail(email) { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email); }

function escapeHtml(text) {
    if (!text) return '';
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

function formatDate(dateStr) {
    if (!dateStr) return '';
    const date = new Date(dateStr);
    return `${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')} ${String(date.getHours()).padStart(2,'0')}:${String(date.getMinutes()).padStart(2,'0')}`;
}

// ==================== 键盘快捷键 ====================

document.addEventListener('keydown', function(e) {
    if (e.key === 'Escape') {
        document.querySelectorAll('.modal.active').forEach(modal => modal.classList.remove('active'));
    }
    if (e.ctrlKey && e.key === 'Enter' && currentPage === 'compose') sendEmail();
});

// 加载草稿
window.addEventListener('load', function() {
    const draftSubject = localStorage.getItem('draft_subject');
    const draftContent = localStorage.getItem('draft_content');
    const draftTemplate = localStorage.getItem('draft_template');
    if (draftSubject) document.getElementById('email-subject').value = draftSubject;
    if (draftContent) document.getElementById('email-editor').innerHTML = draftContent;
    if (draftTemplate) selectedTemplate = draftTemplate;
});
