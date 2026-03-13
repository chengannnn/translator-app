/* 专业英汉翻译器 - 主应用文件 */
/* 负责应用初始化、事件绑定和全局状态管理 */

class TranslatorApp {
    constructor() {
        // 应用状态
        this.state = {
            sourceText: '',
            translation: '',
            sourceLang: 'auto',
            targetLang: 'zh',
            model: 'literary',
            isTranslating: false,
            translationHistory: [],
            settings: {
                autoDetect: true,
                autoTranslate: true,
                autoCopy: false,
                theme: 'light'
            }
        };

        // 当前翻译请求控制
        this.currentTranslationRequest = null;
        this.translationTimeout = null;

        // DOM元素引用
        this.elements = {};

        // 初始化应用
        this.init();
    }

    /**
     * 初始化应用
     */
    init() {
        this.cacheElements();
        this.bindEvents();
        this.loadSettings();
        this.loadHistory();
        this.updateUI();

        console.log('专业英汉翻译器已初始化');
    }

    /**
     * 缓存DOM元素
     */
    cacheElements() {
        // 侧边栏元素
        this.elements.sidebar = document.getElementById('sidebar');
        this.elements.collapseBtn = document.getElementById('collapseBtn');

        // 模型选择
        this.elements.modelSelect = document.getElementById('modelSelect');


        // 翻译历史
        this.elements.historyList = document.getElementById('historyList');
        this.elements.clearHistoryBtn = document.getElementById('clearHistoryBtn');

        // 标签页
        this.elements.tabEn2Zh = document.getElementById('tabEn2Zh');
        this.elements.tabZh2En = document.getElementById('tabZh2En');
        this.elements.languageInfo = document.getElementById('languageInfo');

        // 原文区域
        this.elements.sourceText = document.getElementById('sourceText');
        this.elements.sourceCharCount = document.getElementById('sourceCharCount');
        // 检测语言UI已移除

        // 译文区域
        this.elements.translationOutput = document.getElementById('translationOutput');
        this.elements.copyBtn = document.getElementById('copyBtn');
        this.elements.outputCharCount = document.getElementById('outputCharCount');
        this.elements.translationProgress = document.getElementById('translationProgress');
        this.elements.progressFill = document.getElementById('progressFill');
        this.elements.progressText = document.getElementById('progressText');

        // 操作按钮
        this.elements.translateBtn = document.getElementById('translateBtn');
        this.elements.clearBtn = document.getElementById('clearBtn');
        this.elements.autoTranslateCheckbox = document.getElementById('autoTranslateCheckbox');
        this.elements.autoCopyCheckbox = document.getElementById('autoCopyCheckbox');
    }

    /**
     * 绑定事件监听器
     */
    bindEvents() {
        // 侧边栏折叠
        if (this.elements.collapseBtn) {
            this.elements.collapseBtn.addEventListener('click', () => this.toggleSidebar());
        }

        // 模型选择
        if (this.elements.modelSelect) {
            this.elements.modelSelect.addEventListener('change', (e) => {
                this.state.model = e.target.value;
                this.saveSettings();
                this.showToast(`已切换至${e.target.options[e.target.selectedIndex].text}模式`);
            });
        }


        // 翻译历史
        if (this.elements.clearHistoryBtn) {
            this.elements.clearHistoryBtn.addEventListener('click', () => this.clearHistory());
        }

        // 标签页切换
        if (this.elements.tabEn2Zh && this.elements.tabZh2En) {
            this.elements.tabEn2Zh.addEventListener('click', () => this.switchTab('en2zh'));
            this.elements.tabZh2En.addEventListener('click', () => this.switchTab('zh2en'));
        }

        // 原文输入
        if (this.elements.sourceText) {
            this.elements.sourceText.addEventListener('input', (e) => {
                this.state.sourceText = e.target.value;
                this.updateCharCount();

                // 自动检测语言
                if (this.state.settings.autoDetect) {
                    this.detectLanguage();
                }

                // 自动翻译（如果开启）
                if (this.state.settings.autoTranslate && this.state.sourceText.trim().length > 0) {
                    this.debouncedTranslate();
                }
            });
        }

        // 语言检测按钮 - 已移除UI
        // 语言检测仍在后台工作，用于自动检测

        // 复制功能
        if (this.elements.copyBtn) {
            this.elements.copyBtn.addEventListener('click', () => this.copyTranslation());
        }

        // 复制选项 - 简化为纯文本复制
        // 复制按钮事件在下方已绑定

        // 翻译按钮
        if (this.elements.translateBtn) {
            this.elements.translateBtn.addEventListener('click', () => this.translate());
        }

        // 清空按钮
        if (this.elements.clearBtn) {
            this.elements.clearBtn.addEventListener('click', () => this.clearAll());
        }

        // 设置选项
        if (this.elements.autoTranslateCheckbox) {
            this.elements.autoTranslateCheckbox.addEventListener('change', (e) => {
                this.state.settings.autoTranslate = e.target.checked;
                this.saveSettings();
            });
        }

        if (this.elements.autoCopyCheckbox) {
            this.elements.autoCopyCheckbox.addEventListener('change', (e) => {
                this.state.settings.autoCopy = e.target.checked;
                this.saveSettings();
            });
        }

        // 窗口事件
        window.addEventListener('resize', () => this.handleResize());
        window.addEventListener('beforeunload', () => this.saveState());
    }

    /**
     * 切换侧边栏状态
     */
    toggleSidebar() {
        this.elements.sidebar.classList.toggle('collapsed');
        const icon = this.elements.collapseBtn.querySelector('i');
        if (icon) {
            icon.style.transform = this.elements.sidebar.classList.contains('collapsed')
                ? 'rotate(180deg)'
                : 'rotate(0deg)';
        }
        this.saveSettings();
    }

    /**
     * 切换翻译方向标签页
     * @param {string} tab - 'en2zh' 或 'zh2en'
     */
    switchTab(tab) {
        // 更新按钮状态
        this.elements.tabEn2Zh.classList.toggle('active', tab === 'en2zh');
        this.elements.tabZh2En.classList.toggle('active', tab === 'zh2en');

        // 更新语言设置
        if (tab === 'en2zh') {
            this.state.targetLang = 'zh';
            this.elements.languageInfo.innerHTML = '<i class="fas fa-exchange-alt"></i><span>翻译方向: 英文 → 中文</span>';
        } else {
            this.state.targetLang = 'en';
            this.elements.languageInfo.innerHTML = '<i class="fas fa-exchange-alt"></i><span>翻译方向: 中文 → 英文</span>';
        }

        // 重新检测语言
        this.detectLanguage();

        // 如果有文本，重新翻译
        if (this.state.sourceText.trim().length > 0) {
            this.translate();
        }
    }

    /**
     * 检测输入文本的语言
     */
    detectLanguage() {
        if (!this.state.sourceText.trim()) {
            return;
        }

        // 使用translation模块的语言检测功能
        if (typeof window.detectLanguage === 'function') {
            const detected = window.detectLanguage(this.state.sourceText);
            this.state.sourceLang = detected;

            // 如果自动检测与目标语言冲突，建议切换标签页
            if (detected === 'zh' && this.state.targetLang === 'zh') {
                // 中文检测到中文，建议切换到汉译英
                this.elements.languageInfo.innerHTML =
                    '<i class="fas fa-exchange-alt"></i>' +
                    '<span>检测到中文，建议切换至"汉译英"模式</span>';
            } else if (detected === 'en' && this.state.targetLang === 'en') {
                // 英文检测到英文，建议切换到英译汉
                this.elements.languageInfo.innerHTML =
                    '<i class="fas fa-exchange-alt"></i>' +
                    '<span>检测到英文，建议切换至"英译汉"模式</span>';
            } else {
                // 正常显示翻译方向
                const directionText = this.state.targetLang === 'zh' ? '英文 → 中文' : '中文 → 英文';
                this.elements.languageInfo.innerHTML =
                    '<i class="fas fa-exchange-alt"></i>' +
                    `<span>翻译方向: ${directionText}</span>`;
            }
        }
    }

    /**
     * 更新字符计数
     */
    updateCharCount() {
        const charCount = this.state.sourceText.length;
        this.elements.sourceCharCount.textContent = charCount.toLocaleString();

        // 更新输出字符计数（如果有译文）
        if (this.state.translation) {
            this.elements.outputCharCount.textContent = this.state.translation.length.toLocaleString();
        }
    }

    /**
     * 执行翻译
     */
    async translate() {
        if (!this.state.sourceText.trim()) {
            this.showToast('请输入要翻译的文本', 'warning');
            return;
        }

        // 终止任何正在进行的翻译请求
        this.abortCurrentTranslation();

        // 防止重复翻译
        if (this.state.isTranslating) {
            this.showToast('正在翻译中，请稍候...', 'info');
            return;
        }

        try {
            this.state.isTranslating = true;
            this.updateTranslateButton(true);
            this.showProgress(0, '开始翻译...');

            // 创建AbortController用于取消请求
            const abortController = new AbortController();
            this.currentTranslationRequest = abortController;

            // 设置超时（60秒）
            this.translationTimeout = setTimeout(() => {
                this.abortCurrentTranslation();
                this.showToast('翻译超时，已自动终止', 'warning');
                this.showProgress(0, '翻译超时');
            }, 60000); // 60秒

            // 调用翻译API
            const translation = await window.translateText({
                text: this.state.sourceText,
                sourceLang: this.state.sourceLang,
                targetLang: this.state.targetLang,
                model: this.state.model,
                signal: abortController.signal // 用于取消请求
            });

            // 更新状态
            this.state.translation = translation;
            this.state.isTranslating = false;

            // 更新UI
            this.updateTranslationOutput(translation);
            this.updateCharCount();
            this.showProgress(100, '翻译完成');
            this.updateTranslateButton(false);

            // 添加到历史记录
            this.addToHistory({
                sourceText: this.state.sourceText,
                translation: translation,
                sourceLang: this.state.sourceLang,
                targetLang: this.state.targetLang,
                model: this.state.model
            });

            // 自动复制（如果开启）
            if (this.state.settings.autoCopy) {
                this.copyTranslation();
            }

            // 显示成功消息
            this.showToast('翻译完成', 'success');

            // 清理翻译资源
            this.cleanupTranslation();

        } catch (error) {
            // 清理翻译资源
            this.cleanupTranslation();

            // 检查是否是用户取消的请求
            const isAbortError = error.name === 'AbortError' || error.message.includes('已被用户取消');

            if (!isAbortError) {
                console.error('翻译失败:', error);

                // 检查是否是API密钥缺失错误
                if (typeof window.checkApiKeyError === 'function') {
                    window.checkApiKeyError(error.message);
                }

                this.showToast(`翻译失败: ${error.message}`, 'error');
                this.updateTranslationOutput(`<div class="error-message">
                    <i class="fas fa-exclamation-circle"></i>
                    <div>
                        <strong>翻译失败</strong>
                        <p>${error.message}</p>
                        <p>请检查网络连接和API密钥设置</p>
                    </div>
                </div>`);
            } else {
                console.log('翻译请求已被用户取消');
            }

            this.state.isTranslating = false;
            this.updateTranslateButton(false);
            this.showProgress(0, isAbortError ? '已取消' : '翻译失败');
        }
    }

    /**
     * 更新翻译按钮状态
     * @param {boolean} isTranslating - 是否正在翻译
     */
    updateTranslateButton(isTranslating) {
        if (!this.elements.translateBtn) return;

        if (isTranslating) {
            this.elements.translateBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i><span>翻译中...</span>';
            this.elements.translateBtn.disabled = true;
        } else {
            this.elements.translateBtn.innerHTML = '<i class="fas fa-language"></i><span>开始翻译</span>';
            this.elements.translateBtn.disabled = false;
        }
    }

    /**
     * 终止当前翻译请求
     */
    abortCurrentTranslation() {
        // 中止AbortController
        if (this.currentTranslationRequest && this.currentTranslationRequest.abort) {
            this.currentTranslationRequest.abort();
            this.currentTranslationRequest = null;
        }

        // 清除超时定时器
        if (this.translationTimeout) {
            clearTimeout(this.translationTimeout);
            this.translationTimeout = null;
        }

        // 重置状态
        if (this.state.isTranslating) {
            this.state.isTranslating = false;
            this.updateTranslateButton(false);
            this.showProgress(0, '已终止');
        }
    }

    /**
     * 清理翻译资源
     */
    cleanupTranslation() {
        // 清除超时定时器
        if (this.translationTimeout) {
            clearTimeout(this.translationTimeout);
            this.translationTimeout = null;
        }

        // 重置当前请求引用
        this.currentTranslationRequest = null;
    }

    /**
     * 显示翻译进度
     * @param {number} percent - 进度百分比
     * @param {string} text - 进度文本
     */
    showProgress(percent, text) {
        if (this.elements.progressFill) {
            this.elements.progressFill.style.width = `${percent}%`;
        }
        if (this.elements.progressText) {
            this.elements.progressText.textContent = text;
        }
    }

    /**
     * 更新译文输出区域
     * @param {string} content - 要显示的内容
     */
    updateTranslationOutput(content) {
        if (!this.elements.translationOutput) return;

        if (typeof content === 'string' && content.includes('<')) {
            // 如果是HTML，直接设置
            this.elements.translationOutput.innerHTML = content;
        } else {
            // 如果是纯文本，安全地设置
            this.elements.translationOutput.textContent = content;
        }

        // 移除占位符类
        this.elements.translationOutput.classList.remove('output-placeholder');
    }

    /**
     * 复制翻译结果
     */
    copyTranslation() {
        if (!this.state.translation) {
            this.showToast('没有可复制的内容', 'warning');
            return;
        }

        try {
            const textToCopy = this.state.translation;

            // 使用Clipboard API
            navigator.clipboard.writeText(textToCopy).then(() => {
                this.showToast('已复制到剪贴板', 'success');
            }).catch(err => {
                // 降级方案
                const textarea = document.createElement('textarea');
                textarea.value = textToCopy;
                document.body.appendChild(textarea);
                textarea.select();
                document.execCommand('copy');
                document.body.removeChild(textarea);
                this.showToast('已复制到剪贴板', 'success');
            });
        } catch (error) {
            console.error('复制失败:', error);
            this.showToast('复制失败，请手动选择复制', 'error');
        }
    }

    /**
     * 清空所有内容
     */
    clearAll() {
        // 终止任何正在进行的翻译
        this.abortCurrentTranslation();

        this.state.sourceText = '';
        this.state.translation = '';
        this.elements.sourceText.value = '';
        this.elements.translationOutput.innerHTML = `
            <div class="output-placeholder">
                <i class="fas fa-language"></i>
                <p>翻译结果将显示在这里</p>
                <p class="placeholder-hint">支持文本润色、语法纠错和风格优化</p>
            </div>`;
        this.elements.translationOutput.classList.add('output-placeholder');
        this.updateCharCount();
        this.showProgress(0, '准备翻译');
        this.showToast('已清空所有内容', 'info');
    }



    /**
     * 添加到翻译历史
     * @param {Object} record - 翻译记录
     */
    addToHistory(record) {
        const historyItem = {
            id: Date.now().toString() + Math.random().toString(36).substr(2, 9),
            timestamp: new Date().toISOString(),
            ...record
        };

        // 添加到历史记录数组开头
        this.state.translationHistory.unshift(historyItem);

        // 限制历史记录数量（最多50条）
        if (this.state.translationHistory.length > 50) {
            this.state.translationHistory = this.state.translationHistory.slice(0, 50);
        }

        this.saveHistory();
        this.renderHistory();
    }

    /**
     * 渲染翻译历史
     */
    renderHistory() {
        if (!this.elements.historyList || this.state.translationHistory.length === 0) {
            return;
        }

        const historyHTML = this.state.translationHistory.map(item => `
            <div class="history-item" data-id="${item.id}">
                <div class="history-item-content">
                    <div class="history-item-text" title="${item.sourceText}">
                        ${this.truncateText(item.sourceText, 60)}
                    </div>
                    <div class="history-item-meta">
                        <span>${this.formatTime(item.timestamp)}</span>
                        <span>${item.model === 'literary' ? '文学润色' :
                                item.model === 'business' ? '正式商务' :
                                item.model === 'academic' ? '学术论文' : '基础翻译'}</span>
                    </div>
                </div>
            </div>
        `).join('');

        this.elements.historyList.innerHTML = historyHTML;

        // 为历史记录项添加点击事件
        const historyItems = this.elements.historyList.querySelectorAll('.history-item');
        historyItems.forEach(item => {
            item.addEventListener('click', (e) => {
                const id = item.dataset.id;
                const historyRecord = this.state.translationHistory.find(h => h.id === id);
                if (historyRecord) {
                    this.loadFromHistory(historyRecord);
                }
            });
        });
    }

    /**
     * 从历史记录加载
     * @param {Object} record - 历史记录
     */
    loadFromHistory(record) {
        this.state.sourceText = record.sourceText;
        this.state.translation = record.translation;
        this.state.sourceLang = record.sourceLang;
        this.state.targetLang = record.targetLang;
        this.state.model = record.model;

        // 更新UI
        this.elements.sourceText.value = record.sourceText;
        this.updateTranslationOutput(record.translation);
        this.updateCharCount();

        // 更新模型选择
        if (this.elements.modelSelect) {
            this.elements.modelSelect.value = record.model;
        }

        // 更新标签页
        if (record.sourceLang === 'en' && record.targetLang === 'zh') {
            this.switchTab('en2zh');
        } else {
            this.switchTab('zh2en');
        }

        this.showToast('已加载历史记录', 'info');
    }

    /**
     * 清空翻译历史
     */
    clearHistory() {
        if (this.state.translationHistory.length === 0) {
            this.showToast('历史记录已为空', 'info');
            return;
        }

        if (confirm('确定要清空所有翻译历史吗？此操作不可撤销。')) {
            this.state.translationHistory = [];
            this.saveHistory();
            this.renderHistory();
            this.showToast('已清空翻译历史', 'info');
        }
    }

    /**
     * 加载设置
     */
    loadSettings() {
        try {
            const saved = localStorage.getItem('translator_settings');
            if (saved) {
                const settings = JSON.parse(saved);
                this.state.settings = { ...this.state.settings, ...settings.settings };
                this.state.model = settings.model || 'literary';

                // 更新UI
                if (this.elements.modelSelect) {
                    this.elements.modelSelect.value = this.state.model;
                }


                if (this.elements.autoTranslateCheckbox) {
                    this.elements.autoTranslateCheckbox.checked = this.state.settings.autoTranslate;
                }

                if (this.elements.autoCopyCheckbox) {
                    this.elements.autoCopyCheckbox.checked = this.state.settings.autoCopy;
                }
            }
        } catch (error) {
            console.error('加载设置失败:', error);
        }
    }

    /**
     * 保存设置
     */
    saveSettings() {
        try {
            const settings = {
                settings: this.state.settings,
                model: this.state.model
            };
            localStorage.setItem('translator_settings', JSON.stringify(settings));
        } catch (error) {
            console.error('保存设置失败:', error);
        }
    }

    /**
     * 加载历史记录
     */
    loadHistory() {
        try {
            const saved = localStorage.getItem('translator_history');
            if (saved) {
                this.state.translationHistory = JSON.parse(saved);
                this.renderHistory();
            }
        } catch (error) {
            console.error('加载历史记录失败:', error);
        }
    }

    /**
     * 保存历史记录
     */
    saveHistory() {
        try {
            localStorage.setItem('translator_history', JSON.stringify(this.state.translationHistory));
        } catch (error) {
            console.error('保存历史记录失败:', error);
        }
    }

    /**
     * 保存应用状态
     */
    saveState() {
        this.saveSettings();
        this.saveHistory();
    }

    /**
     * 更新UI
     */
    updateUI() {
        this.updateCharCount();
        this.detectLanguage();
    }

    /**
     * 处理窗口大小变化
     */
    handleResize() {
        // 在小屏幕上自动折叠侧边栏
        if (window.innerWidth < 768 && !this.elements.sidebar.classList.contains('collapsed')) {
            this.toggleSidebar();
        }
    }

    /**
     * 显示Toast消息
     * @param {string} message - 消息内容
     * @param {string} type - 消息类型 ('success', 'error', 'warning', 'info')
     */
    showToast(message, type = 'info') {
        // 移除现有的toast
        const existingToast = document.querySelector('.toast-message');
        if (existingToast) {
            existingToast.remove();
        }

        // 创建toast元素
        const toast = document.createElement('div');
        toast.className = `toast-message ${type}`;
        toast.innerHTML = `
            <i class="fas fa-${type === 'success' ? 'check-circle' :
                            type === 'error' ? 'exclamation-circle' :
                            type === 'warning' ? 'exclamation-triangle' : 'info-circle'}"></i>
            <span>${message}</span>
        `;

        // 添加到页面
        document.body.appendChild(toast);

        // 显示动画
        setTimeout(() => {
            toast.classList.add('show');
        }, 10);

        // 3秒后自动移除
        setTimeout(() => {
            toast.classList.remove('show');
            setTimeout(() => {
                if (toast.parentNode) {
                    toast.remove();
                }
            }, 300);
        }, 3000);
    }

    /**
     * 截断文本
     * @param {string} text - 要截断的文本
     * @param {number} maxLength - 最大长度
     * @returns {string} 截断后的文本
     */
    truncateText(text, maxLength) {
        if (text.length <= maxLength) return text;
        return text.substring(0, maxLength) + '...';
    }

    /**
     * 格式化时间
     * @param {string} timestamp - ISO时间戳
     * @returns {string} 格式化后的时间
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
     * 防抖函数
     */
    debounce(func, wait) {
        let timeout;
        return function executedFunction(...args) {
            const later = () => {
                clearTimeout(timeout);
                func(...args);
            };
            clearTimeout(timeout);
            timeout = setTimeout(later, wait);
        };
    }

    /**
     * 防抖翻译函数
     */
    debouncedTranslate = this.debounce(() => {
        if (this.state.sourceText.trim().length > 0) {
            this.translate();
        }
    }, 1000);
}

// 创建全局应用实例
let appInstance = null;

// 当DOM加载完成后初始化应用
document.addEventListener('DOMContentLoaded', () => {
    appInstance = new TranslatorApp();

    // 将实例暴露给全局，便于调试
    window.translatorApp = appInstance;
});

// 导出应用类（如果需要模块化）
if (typeof module !== 'undefined' && module.exports) {
    module.exports = TranslatorApp;
}