/* 专业英汉翻译器 - 侧边栏管理模块 */
/* 负责侧边栏的交互功能：折叠/展开、模型选择、API设置等 */

/**
 * 侧边栏管理器类
 */
class SidebarManager {
    constructor() {
        this.sidebar = null;
        this.collapseBtn = null;
        this.modelSelect = null;
        this.apiKeyInput = null;
        this.saveApiBtn = null;
        this.testApiBtn = null;
        this.apiStatus = null;
        this.historyList = null;
        this.clearHistoryBtn = null;
        this.historyCollapseToggleBtn = null;
        this.historySection = null;

        this.currentModel = 'literary';
        this.apiKey = '';
        this.apiStatusTimer = null;
        this.historyCollapsed = true; // 默认折叠状态

        this.init();
    }

    /**
     * 初始化侧边栏
     */
    init() {
        this.cacheElements();
        this.loadState();
        this.bindEvents();
        this.render();

        console.log('侧边栏管理器已初始化');
    }

    /**
     * 缓存DOM元素
     */
    cacheElements() {
        this.sidebar = document.getElementById('sidebar');
        this.collapseBtn = document.getElementById('collapseBtn');
        this.modelSelect = document.getElementById('modelSelect');
        this.apiKeyInput = document.getElementById('apiKeyInput');
        this.saveApiBtn = document.getElementById('saveApiBtn');
        this.testApiBtn = document.getElementById('testApiBtn');
        this.apiStatus = document.getElementById('apiStatus');
        this.historyList = document.getElementById('historyList');
        this.clearHistoryBtn = document.getElementById('clearHistoryBtn');

        // 翻译历史折叠元素
        this.historySection = document.querySelector('.sidebar-section.translation-history');
        if (this.historySection) {
            this.historyCollapseToggleBtn = this.historySection.querySelector('.collapse-toggle-btn');
        }
    }

    /**
     * 绑定事件监听器
     */
    bindEvents() {
        // 折叠按钮 - 由app.js中的toggleSidebar()处理
        // 不在此处添加事件监听器，避免冲突

        // 模型选择
        if (this.modelSelect) {
            this.modelSelect.addEventListener('change', (e) => this.onModelChange(e));
        }

        // API设置
        if (this.saveApiBtn) {
            this.saveApiBtn.addEventListener('click', () => this.saveApiKey());
        }

        if (this.testApiBtn) {
            this.testApiBtn.addEventListener('click', () => this.testApiConnection());
        }

        if (this.apiKeyInput) {
            this.apiKeyInput.addEventListener('focus', () => this.onApiKeyFocus());
            this.apiKeyInput.addEventListener('blur', () => this.onApiKeyBlur());
            this.apiKeyInput.addEventListener('input', () => this.onApiKeyInput());
        }

        // 翻译历史
        if (this.clearHistoryBtn) {
            this.clearHistoryBtn.addEventListener('click', () => this.clearHistory());
        }

        // 翻译历史折叠按钮
        if (this.historyCollapseToggleBtn) {
            this.historyCollapseToggleBtn.addEventListener('click', () => this.toggleHistoryCollapse());
        }

        // 窗口大小变化
        window.addEventListener('resize', () => this.handleResize());

        // 点击外部关闭API状态消息
        document.addEventListener('click', (e) => {
            if (this.apiStatus && !this.apiStatus.contains(e.target) &&
                !this.testApiBtn.contains(e.target) &&
                !this.saveApiBtn.contains(e.target)) {
                this.clearApiStatus();
            }
        });
    }

    /**
     * 加载状态
     */
    loadState() {
        // 从设置管理器加载
        if (window.settingsManager) {
            const settings = window.settingsManager.getAll();
            this.currentModel = settings.translation?.defaultModel || 'literary';
            this.apiKey = window.settingsManager.getDefaultApiKey()?.key || '';

            // 更新UI
            if (this.modelSelect && this.currentModel) {
                this.modelSelect.value = this.currentModel;
            }

            if (this.apiKeyInput && this.apiKey) {
                this.maskApiKey();
            }
        }

        // 从localStorage加载（兼容旧版本）
        try {
            const savedState = localStorage.getItem('sidebar_state');
            if (savedState) {
                const state = JSON.parse(savedState);
            }

            // 加载历史折叠状态
            const savedCollapsed = localStorage.getItem('sidebar_history_collapsed');
            if (savedCollapsed !== null) {
                this.historyCollapsed = savedCollapsed === 'true';
            }

            // 更新UI状态
            if (this.historySection) {
                if (this.historyCollapsed) {
                    this.historySection.classList.add('collapsed');
                } else {
                    this.historySection.classList.remove('collapsed');
                }
            }
        } catch (error) {
            console.error('加载侧边栏状态失败:', error);
        }
    }

    /**
     * 保存状态
     */
    saveState() {
        // 保存到设置管理器
        if (window.settingsManager) {
            window.settingsManager.set('translation.defaultModel', this.currentModel);
        }

        // 保存到localStorage（兼容性）
        try {
            const state = {
                currentModel: this.currentModel,
                lastUpdated: new Date().toISOString()
            };
            localStorage.setItem('sidebar_state', JSON.stringify(state));

            // 保存历史折叠状态
            localStorage.setItem('sidebar_history_collapsed', this.historyCollapsed.toString());
        } catch (error) {
            console.error('保存侧边栏状态失败:', error);
        }
    }

    /**
     * 渲染侧边栏
     */
    render() {
        // 侧边栏折叠状态由app.js控制，此方法不再管理折叠状态
        // 保留方法以避免错误，未来可扩展其他渲染逻辑
    }


    /**
     * 模型选择变化处理
     */
    onModelChange(event) {
        const newModel = event.target.value;
        const oldModel = this.currentModel;

        this.currentModel = newModel;
        this.saveState();

        // 获取模型名称
        const modelNames = {
            'basic': '基础翻译',
            'literary': '文学润色',
            'business': '正式商务',
            'academic': '学术论文'
        };

        const modelName = modelNames[newModel] || newModel;

        // 显示通知
        this.showNotification(`已切换到${modelName}模式`, 'info');

        // 触发自定义事件
        this.emit('modelChanged', {
            oldModel,
            newModel,
            modelName
        });

        // 更新模型说明
        this.updateModelDescription(newModel);
    }

    /**
     * 更新模型说明
     */
    updateModelDescription(model) {
        const descriptions = {
            'basic': '快速准确的翻译，适合日常使用',
            'literary': '优美文雅的表达，适合文学作品',
            'business': '专业正式的用语，适合商务文档',
            'academic': '严谨学术的风格，适合论文研究'
        };

        const description = descriptions[model];
        if (description) {
            // 更新模型选择器下的说明
            const descriptionElement = this.modelSelect?.parentNode?.querySelector('.section-description');
            if (descriptionElement) {
                descriptionElement.textContent = description;
            }
        }
    }

    /**
     * API密钥输入框获取焦点
     */
    onApiKeyFocus() {
        if (this.apiKeyInput && this.apiKey) {
            // 显示完整密钥（临时）
            this.apiKeyInput.type = 'text';
            this.apiKeyInput.value = this.apiKey;
        }
    }

    /**
     * API密钥输入框失去焦点
     */
    onApiKeyBlur() {
        if (this.apiKeyInput && this.apiKey) {
            // 恢复掩码
            this.maskApiKey();
        }
    }

    /**
     * API密钥输入处理
     */
    onApiKeyInput() {
        // 清除API状态
        this.clearApiStatus();

        // 启用/禁用保存按钮
        if (this.saveApiBtn) {
            const hasText = this.apiKeyInput.value.trim().length > 0;
            this.saveApiBtn.disabled = !hasText;
        }
    }

    /**
     * 掩码显示API密钥
     */
    maskApiKey() {
        if (!this.apiKeyInput || !this.apiKey) return;

        if (this.apiKey.length > 12) {
            const masked = this.apiKey.substring(0, 8) + '...' + this.apiKey.substring(this.apiKey.length - 4);
            this.apiKeyInput.value = masked;
        } else {
            this.apiKeyInput.value = '••••••••••••';
        }

        this.apiKeyInput.type = 'password';
    }

    /**
     * 保存API密钥
     */
    async saveApiKey() {
        const apiKey = this.apiKeyInput.value.trim();

        if (!apiKey) {
            this.showApiStatus('请输入API密钥', 'error');
            return;
        }

        // 基本验证
        if (apiKey.length < 20) {
            this.showApiStatus('API密钥格式不正确', 'error');
            return;
        }

        try {
            // 保存到设置管理器
            if (window.settingsManager) {
                // 检测API类型
                const provider = this.detectApiProvider(apiKey);

                await window.settingsManager.saveApiKey(
                    provider,
                    apiKey,
                    `${provider}密钥`,
                    true
                );

                this.apiKey = apiKey;
                this.maskApiKey();

                this.showApiStatus('API密钥已保存', 'success');

                // 触发自定义事件
                this.emit('apiKeySaved', { provider, maskedKey: this.apiKeyInput.value });

                // 自动测试连接
                setTimeout(() => this.testApiConnection(), 1000);
            } else {
                this.showApiStatus('设置管理器未初始化', 'error');
            }
        } catch (error) {
            console.error('保存API密钥失败:', error);
            this.showApiStatus(`保存失败: ${error.message}`, 'error');
        }
    }

    /**
     * 检测API提供商
     */
    detectApiProvider(apiKey) {
        // 根据密钥格式检测API提供商
        if (apiKey.startsWith('sk-') && apiKey.length > 40) {
            return 'deepseek';
        } else if (apiKey.includes('baidu') || apiKey.includes('bd')) {
            return 'baidu';
        } else {
            return 'custom';
        }
    }

    /**
     * 测试API连接
     */
    async testApiConnection() {
        if (!this.apiKey) {
            this.showApiStatus('请先保存API密钥', 'warning');
            return;
        }

        try {
            this.showApiStatus('测试连接中...', 'info');

            if (this.testApiBtn) {
                this.testApiBtn.disabled = true;
                this.testApiBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> 测试中';
            }

            // 使用API客户端测试连接
            if (window.apiClient) {
                const result = await window.apiClient.testConnection(this.apiKey);

                if (result.success) {
                    this.showApiStatus('连接成功 ✓', 'success');

                    // 触发自定义事件
                    this.emit('apiTestSuccess', result);
                } else {
                    this.showApiStatus('连接失败 ✗', 'error');

                    // 触发自定义事件
                    this.emit('apiTestFailure', result);
                }
            } else {
                // 模拟测试
                await new Promise(resolve => setTimeout(resolve, 1500));
                this.showApiStatus('模拟连接成功 (开发模式)', 'success');
            }
        } catch (error) {
            console.error('API连接测试失败:', error);
            this.showApiStatus(`测试失败: ${error.message}`, 'error');

            // 触发自定义事件
            this.emit('apiTestError', { error: error.message });
        } finally {
            if (this.testApiBtn) {
                this.testApiBtn.disabled = false;
                this.testApiBtn.innerHTML = '<i class="fas fa-plug"></i> 测试';
            }

            // 5秒后清除状态
            this.clearApiStatusAfterDelay(5000);
        }
    }

    /**
     * 显示API状态
     */
    showApiStatus(message, type = 'info') {
        if (!this.apiStatus) return;

        this.clearApiStatus();

        this.apiStatus.textContent = message;
        this.apiStatus.className = 'api-status ' + type;
        this.apiStatus.style.display = 'block';

        // 添加图标
        const icons = {
            'success': 'check-circle',
            'error': 'exclamation-circle',
            'warning': 'exclamation-triangle',
            'info': 'info-circle'
        };

        const icon = icons[type] || 'info-circle';
        this.apiStatus.innerHTML = `<i class="fas fa-${icon}"></i> ${message}`;
    }

    /**
     * 清除API状态
     */
    clearApiStatus() {
        if (this.apiStatusTimer) {
            clearTimeout(this.apiStatusTimer);
            this.apiStatusTimer = null;
        }

        if (this.apiStatus) {
            this.apiStatus.textContent = '';
            this.apiStatus.className = 'api-status';
            this.apiStatus.style.display = 'none';
        }
    }

    /**
     * 延迟清除API状态
     */
    clearApiStatusAfterDelay(delay = 5000) {
        if (this.apiStatusTimer) {
            clearTimeout(this.apiStatusTimer);
        }

        this.apiStatusTimer = setTimeout(() => {
            this.clearApiStatus();
        }, delay);
    }

    /**
     * 清空翻译历史
     */
    clearHistory() {
        if (!window.historyManager) {
            this.showNotification('历史管理器未初始化', 'error');
            return;
        }

        const historyCount = window.historyManager.getAll().length;

        if (historyCount === 0) {
            this.showNotification('历史记录已为空', 'info');
            return;
        }

        if (confirm(`确定要清空 ${historyCount} 条翻译历史吗？此操作不可撤销。`)) {
            const deletedCount = window.historyManager.clear();

            if (deletedCount > 0) {
                this.showNotification(`已清空 ${deletedCount} 条历史记录`, 'success');

                // 更新历史列表
                this.updateHistoryList();

                // 触发自定义事件
                this.emit('historyCleared', { count: deletedCount });
            }
        }
    }

    /**
     * 更新历史列表
     */
    updateHistoryList() {
        if (!this.historyList || !window.historyManager) return;

        const history = window.historyManager.getAll();

        if (history.length === 0) {
            this.historyList.innerHTML = `
                <div class="history-empty">
                    <i class="fas fa-clock"></i>
                    <p>暂无翻译历史</p>
                </div>
            `;
            return;
        }

        // 只显示最近10条
        const recentHistory = history.slice(0, 10);

        const historyHTML = recentHistory.map(item => `
            <div class="history-item" data-id="${item.id}">
                <div class="history-item-content">
                    <div class="history-item-text" title="${this.escapeHtml(item.sourceText)}">
                        ${this.truncateText(this.escapeHtml(item.sourceText), 40)}
                    </div>
                    <div class="history-item-meta">
                        <span>${this.formatTime(item.timestamp)}</span>
                        <span class="model-tag ${item.model}">
                            ${this.getModelDisplayName(item.model)}
                        </span>
                    </div>
                </div>
            </div>
        `).join('');

        this.historyList.innerHTML = historyHTML;

        // 绑定点击事件
        const historyItems = this.historyList.querySelectorAll('.history-item');
        historyItems.forEach(item => {
            item.addEventListener('click', (e) => {
                const id = item.dataset.id;
                this.loadHistoryItem(id, e);
            });
        });
    }

    /**
     * 加载历史记录项
     */
    loadHistoryItem(id, event) {
        if (!window.historyManager) return;

        const record = window.historyManager.getById(id);
        if (!record) return;

        // 阻止事件冒泡到父元素
        if (event) {
            event.stopPropagation();
        }

        // 触发自定义事件
        this.emit('historyItemClicked', { record });

        // 发送通知
        this.showNotification('已加载历史记录', 'info');

        // 高亮显示选中的项
        const historyItems = this.historyList.querySelectorAll('.history-item');
        historyItems.forEach(item => {
            item.classList.remove('selected');
        });

        const selectedItem = this.historyList.querySelector(`[data-id="${id}"]`);
        if (selectedItem) {
            selectedItem.classList.add('selected');
        }
    }

    /**
     * 获取模型显示名称
     */
    getModelDisplayName(model) {
        const names = {
            'basic': '基础',
            'literary': '文学',
            'business': '商务',
            'academic': '学术'
        };
        return names[model] || model;
    }

    /**
     * 处理窗口大小变化
     */
    handleResize() {
        // 侧边栏折叠状态由app.js控制，这里不再自动调整
        // 保留方法以避免错误
    }

    /**
     * 显示通知
     */
    showNotification(message, type = 'info') {
        // 可以使用更复杂的通知系统，这里简单实现
        console.log(`[${type}] ${message}`);

        // 触发自定义事件
        this.emit('notification', { message, type });

        // 简单的UI通知
        if (typeof window.showToast === 'function') {
            window.showToast(message, type);
        }
    }

    /**
     * 触发自定义事件
     */
    emit(eventName, detail = {}) {
        const event = new CustomEvent(`sidebar:${eventName}`, {
            detail: { ...detail, timestamp: new Date().toISOString() }
        });
        document.dispatchEvent(event);
    }

    /**
     * 转义HTML
     */
    escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }

    /**
     * 截断文本
     */
    truncateText(text, maxLength) {
        if (text.length <= maxLength) return text;
        return text.substring(0, maxLength) + '...';
    }

    /**
     * 格式化时间
     */
    formatTime(timestamp) {
        const date = new Date(timestamp);
        const now = new Date();
        const diff = now - date;

        // 今天
        if (diff < 24 * 60 * 60 * 1000 && date.getDate() === now.getDate()) {
            return date.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });
        }

        // 昨天
        if (diff < 48 * 60 * 60 * 1000) {
            return '昨天';
        }

        // 一周内
        if (diff < 7 * 24 * 60 * 60 * 1000) {
            const days = ['日', '一', '二', '三', '四', '五', '六'];
            return `周${days[date.getDay()]}`;
        }

        // 更早
        return date.toLocaleDateString('zh-CN', { month: 'short', day: 'numeric' });
    }

    /**
     * 获取当前模型
     */
    getCurrentModel() {
        return this.currentModel;
    }

    /**
     * 设置模型
     */
    setModel(model) {
        if (this.modelSelect && this.modelSelect.value !== model) {
            this.modelSelect.value = model;
            this.onModelChange({ target: this.modelSelect });
        }
    }

    /**
     * 获取API密钥
     */
    getApiKey() {
        return this.apiKey;
    }

    /**
     * 设置API密钥
     */
    setApiKey(apiKey) {
        this.apiKey = apiKey;
        if (this.apiKeyInput) {
            this.apiKeyInput.value = apiKey;
            this.maskApiKey();
        }
    }

    /**
     * 刷新历史列表
     */
    refreshHistory() {
        this.updateHistoryList();
    }

    /**
     * 切换翻译历史折叠状态
     */
    toggleHistoryCollapse() {
        if (!this.historySection) return;

        this.historyCollapsed = !this.historyCollapsed;

        if (this.historyCollapsed) {
            this.historySection.classList.add('collapsed');
        } else {
            this.historySection.classList.remove('collapsed');
        }

        // 保存状态
        this.saveState();

        // 触发自定义事件
        this.emit('historyCollapseToggled', { collapsed: this.historyCollapsed });
    }

    /**
     * 销毁侧边栏管理器
     */
    destroy() {
        // 清理事件监听器

        if (this.modelSelect) {
            this.modelSelect.removeEventListener('change', (e) => this.onModelChange(e));
        }

        if (this.saveApiBtn) {
            this.saveApiBtn.removeEventListener('click', () => this.saveApiKey());
        }

        if (this.testApiBtn) {
            this.testApiBtn.removeEventListener('click', () => this.testApiConnection());
        }

        if (this.clearHistoryBtn) {
            this.clearHistoryBtn.removeEventListener('click', () => this.clearHistory());
        }

        window.removeEventListener('resize', () => this.handleResize());

        // 清理定时器
        if (this.apiStatusTimer) {
            clearTimeout(this.apiStatusTimer);
        }

        console.log('侧边栏管理器已销毁');
    }
}

// 创建全局侧边栏管理器实例
let sidebarManagerInstance = null;

// 初始化侧边栏管理器
function initSidebarManager() {
    if (!sidebarManagerInstance) {
        sidebarManagerInstance = new SidebarManager();
    }
    return sidebarManagerInstance;
}

// 获取侧边栏管理器实例
function getSidebarManager() {
    if (!sidebarManagerInstance) {
        sidebarManagerInstance = new SidebarManager();
    }
    return sidebarManagerInstance;
}

// 初始化侧边栏管理器
document.addEventListener('DOMContentLoaded', () => {
    try {
        initSidebarManager();
        console.log('侧边栏管理器已初始化');
    } catch (error) {
        console.error('初始化侧边栏管理器失败:', error);
    }
});

// 导出到全局作用域
window.SidebarManager = SidebarManager;
window.initSidebarManager = initSidebarManager;
window.getSidebarManager = getSidebarManager;
window.sidebarManager = getSidebarManager();

// 导出模块（如果需要模块化）
if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
        SidebarManager,
        initSidebarManager,
        getSidebarManager
    };
}