/* 专业英汉翻译器 - API通信模块 */
/* 负责与云函数API通信，处理请求、响应和错误 */

/**
 * API配置
 */
const APIConfig = {
    // API端点（开发环境）
    endpoints: {
        translate: '/api/translate',
        test: '/api/test',
        health: '/api/health'
    },

    // 默认请求配置
    defaults: {
        timeout: 30000, // 30秒超时
        retries: 2,     // 重试次数
        retryDelay: 1000 // 重试延迟（毫秒）
    },

    // 模拟模式 - 默认禁用，强制使用真实API
    mockMode: false,

    // 模拟延迟（毫秒）
    mockDelay: 500
};

/**
 * API客户端类
 */
class APIClient {
    constructor(config = APIConfig) {
        this.config = config;
        this.activeRequests = new Map();
        this.requestQueue = [];
        this.isOnline = navigator.onLine;

        // 监听网络状态
        window.addEventListener('online', () => this.handleOnline());
        window.addEventListener('offline', () => this.handleOffline());

        // 初始化
        this.init();
    }

    /**
     * 初始化API客户端
     */
    init() {
        console.log(`API客户端已初始化，模拟模式: ${this.config.mockMode}`);
        console.log('提示：模拟模式已禁用，强制使用真实API。如需启用模拟模式，请在浏览器控制台执行: apiClient.setMockMode(true)');
    }

    /**
     * 发送翻译请求
     * @param {Object} data - 翻译数据
     * @returns {Promise<Object>} 翻译结果
     */
    async translate(data) {
        const endpoint = this.config.endpoints.translate;

        // 模拟模式
        if (this.config.mockMode) {
            return this.mockTranslate(data);
        }

        // 真实API请求
        return this.request(endpoint, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'X-Request-ID': this.generateRequestId()
            },
            body: JSON.stringify(data)
        });
    }

    /**
     * 发送流式翻译请求
     * @param {Object} data - 翻译数据
     * @param {Function} onChunk - 分块回调函数
     * @returns {Promise<Object>} 完整结果
     */
    async streamTranslate(data, onChunk) {
        const endpoint = this.config.endpoints.translate;

        // 模拟模式
        if (this.config.mockMode) {
            return this.mockStreamTranslate(data, onChunk);
        }

        // 真实流式请求
        return this.streamRequest(endpoint, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Accept': 'text/event-stream',
                'X-Request-ID': this.generateRequestId()
            },
            body: JSON.stringify({ ...data, stream: true })
        }, onChunk);
    }

    /**
     * 测试API连接
     * @param {string} apiKey - API密钥
     * @returns {Promise<boolean>} 是否连接成功
     */
    async testConnection(apiKey) {
        if (this.config.mockMode) {
            // 模拟测试
            await this.delay(800);
            return {
                success: true,
                message: '模拟连接测试成功',
                timestamp: new Date().toISOString()
            };
        }

        try {
            const result = await this.request(this.config.endpoints.test, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ apiKey })
            });

            return {
                success: result.success || false,
                message: result.message || '连接测试完成',
                timestamp: new Date().toISOString()
            };
        } catch (error) {
            return {
                success: false,
                message: `连接失败: ${error.message}`,
                timestamp: new Date().toISOString()
            };
        }
    }

    /**
     * 检查API健康状态
     * @returns {Promise<boolean>} 是否健康
     */
    async checkHealth() {
        if (this.config.mockMode) {
            return true;
        }

        try {
            const response = await fetch(this.config.endpoints.health, {
                method: 'GET',
                headers: {
                    'Content-Type': 'application/json'
                },
                timeout: 5000
            });

            return response.ok;
        } catch (error) {
            console.error('API健康检查失败:', error);
            return false;
        }
    }

    /**
     * 发送HTTP请求
     * @param {string} url - 请求URL
     * @param {Object} options - 请求选项
     * @param {number} retryCount - 当前重试次数
     * @returns {Promise<any>} 响应数据
     */
    async request(url, options = {}, retryCount = 0) {
        const requestId = options.headers?.['X-Request-ID'] || this.generateRequestId();
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), this.config.defaults.timeout);

        // 添加到活动请求
        this.activeRequests.set(requestId, controller);

        try {
            const response = await fetch(url, {
                ...options,
                signal: controller.signal
            });

            clearTimeout(timeoutId);

            if (!response.ok) {
                throw new Error(`HTTP ${response.status}: ${response.statusText}`);
            }

            const data = await response.json();

            // 从活动请求中移除
            this.activeRequests.delete(requestId);

            return data;

        } catch (error) {
            clearTimeout(timeoutId);

            // 重试逻辑
            if (retryCount < this.config.defaults.retries) {
                console.log(`请求失败，第${retryCount + 1}次重试...`, error.message);

                // 延迟后重试
                await this.delay(this.config.defaults.retryDelay * (retryCount + 1));

                return this.request(url, options, retryCount + 1);
            }

            // 从活动请求中移除
            this.activeRequests.delete(requestId);

            // 根据错误类型提供更好的错误信息
            if (error.name === 'AbortError') {
                throw new Error('请求超时，请检查网络连接或稍后重试');
            } else if (!this.isOnline) {
                throw new Error('网络连接已断开，请检查网络设置');
            } else if (error.message.includes('Failed to fetch')) {
                throw new Error('无法连接到服务器，请检查API端点配置');
            } else {
                throw error;
            }
        }
    }

    /**
     * 发送流式请求
     * @param {string} url - 请求URL
     * @param {Object} options - 请求选项
     * @param {Function} onChunk - 分块回调函数
     * @returns {Promise<any>} 完整响应数据
     */
    async streamRequest(url, options, onChunk) {
        if (this.config.mockMode) {
            return this.mockStreamRequest(url, options, onChunk);
        }

        const requestId = options.headers?.['X-Request-ID'] || this.generateRequestId();
        const controller = new AbortController();

        // 添加到活动请求
        this.activeRequests.set(requestId, controller);

        try {
            const response = await fetch(url, {
                ...options,
                signal: controller.signal
            });

            if (!response.ok) {
                throw new Error(`HTTP ${response.status}: ${response.statusText}`);
            }

            const reader = response.body.getReader();
            const decoder = new TextDecoder();
            let buffer = '';

            while (true) {
                const { done, value } = await reader.read();

                if (done) {
                    break;
                }

                buffer += decoder.decode(value, { stream: true });
                const lines = buffer.split('\n\n');

                // 保留最后一行（可能不完整）
                buffer = lines.pop() || '';

                for (const line of lines) {
                    if (line.startsWith('data: ')) {
                        const data = line.substring(6);
                        if (data === '[DONE]') {
                            continue;
                        }

                        try {
                            const parsed = JSON.parse(data);
                            if (onChunk) {
                                onChunk(parsed);
                            }
                        } catch (error) {
                            console.error('解析SSE数据失败:', error, data);
                        }
                    }
                }
            }

            // 处理缓冲区中的剩余数据
            if (buffer.startsWith('data: ')) {
                const data = buffer.substring(6);
                if (data !== '[DONE]') {
                    try {
                        const parsed = JSON.parse(data);
                        if (onChunk) {
                            onChunk(parsed);
                        }
                    } catch (error) {
                        console.error('解析SSE数据失败:', error, data);
                    }
                }
            }

            // 从活动请求中移除
            this.activeRequests.delete(requestId);

            return { success: true, completed: true };

        } catch (error) {
            // 从活动请求中移除
            this.activeRequests.delete(requestId);

            if (error.name === 'AbortError') {
                throw new Error('流式请求被中断');
            } else {
                throw error;
            }
        }
    }

    /**
     * 模拟翻译请求
     */
    async mockTranslate(data) {
        await this.delay(this.config.mockDelay);

        const { text, sourceLang, targetLang, model } = data;
        const timestamp = new Date().toISOString();

        // 模拟不同模型的翻译
        let translation;
        switch (model) {
            case 'literary':
                translation = `[文学润色] ${sourceLang} → ${targetLang}:\n"${text}"\n\n这是经过文学润色的翻译结果，语言优美、表达流畅。`;
                break;
            case 'business':
                translation = `[正式商务] ${sourceLang} → ${targetLang}:\n"${text}"\n\n这是正式商务风格的翻译，专业严谨、表达准确。`;
                break;
            case 'academic':
                translation = `[学术论文] ${sourceLang} → ${targetLang}:\n"${text}"\n\n这是学术论文风格的翻译，术语准确、逻辑严谨。`;
                break;
            default:
                if (sourceLang === 'en' && targetLang === 'zh') {
                    translation = `这是英文到中文的翻译结果:\n${text}`;
                } else if (sourceLang === 'zh' && targetLang === 'en') {
                    translation = `This is the translation from Chinese to English:\n${text}`;
                } else {
                    translation = `Translation from ${sourceLang} to ${targetLang}:\n${text}`;
                }
        }

        return {
            success: true,
            translation: translation,
            sourceLang: sourceLang,
            targetLang: targetLang,
            model: model,
            timestamp: timestamp,
            mock: true
        };
    }

    /**
     * 模拟流式翻译
     */
    async mockStreamTranslate(data, onChunk) {
        const { text, sourceLang, targetLang, model } = data;
        const words = text.split(' ');

        // 发送开始事件
        if (onChunk) {
            onChunk({
                event: 'start',
                totalWords: words.length
            });
        }

        // 模拟逐词输出
        for (let i = 0; i < words.length; i++) {
            await this.delay(100);

            if (onChunk) {
                onChunk({
                    event: 'chunk',
                    chunk: words[i] + (i < words.length - 1 ? ' ' : ''),
                    index: i,
                    total: words.length,
                    progress: (i + 1) / words.length
                });
            }
        }

        // 发送完成事件
        if (onChunk) {
            onChunk({
                event: 'complete',
                translation: `[流式翻译完成] ${sourceLang} → ${targetLang} (${model}模式)`,
                timestamp: new Date().toISOString()
            });
        }

        return {
            success: true,
            completed: true,
            mock: true
        };
    }

    /**
     * 模拟流式请求
     */
    async mockStreamRequest(url, options, onChunk) {
        return this.mockStreamTranslate(JSON.parse(options.body), onChunk);
    }

    /**
     * 生成请求ID
     */
    generateRequestId() {
        return 'req_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
    }

    /**
     * 延迟函数
     */
    delay(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }

    /**
     * 处理网络在线
     */
    handleOnline() {
        console.log('网络已连接');
        this.isOnline = true;

        // 重新处理队列中的请求
        this.processQueue();
    }

    /**
     * 处理网络离线
     */
    handleOffline() {
        console.warn('网络已断开');
        this.isOnline = false;
    }

    /**
     * 处理请求队列
     */
    async processQueue() {
        while (this.requestQueue.length > 0 && this.isOnline) {
            const request = this.requestQueue.shift();
            try {
                const result = await this.request(request.url, request.options);
                if (request.resolve) {
                    request.resolve(result);
                }
            } catch (error) {
                if (request.reject) {
                    request.reject(error);
                }
            }
        }
    }

    /**
     * 取消所有活动请求
     */
    cancelAllRequests() {
        for (const [requestId, controller] of this.activeRequests) {
            controller.abort();
            console.log(`已取消请求: ${requestId}`);
        }
        this.activeRequests.clear();
    }

    /**
     * 获取活动请求数量
     */
    getActiveRequestCount() {
        return this.activeRequests.size;
    }

    /**
     * 设置模拟模式
     */
    setMockMode(enabled) {
        this.config.mockMode = enabled;
        console.log(`模拟模式已${enabled ? '启用' : '禁用'}`);
    }
}

/**
 * API工具函数
 */
const APIUtils = {
    /**
     * 验证API响应
     * @param {Object} response - API响应
     * @returns {boolean} 是否有效
     */
    validateResponse(response) {
        if (!response) {
            throw new Error('API响应为空');
        }

        if (response.error) {
            throw new Error(response.error.message || response.error);
        }

        if (response.success === false) {
            throw new Error(response.message || 'API请求失败');
        }

        return true;
    },

    /**
     * 处理API错误
     * @param {Error} error - 错误对象
     * @returns {string} 用户友好的错误消息
     */
    getErrorMessage(error) {
        const message = error.message || '未知错误';

        // 常见错误消息映射
        const errorMap = {
            'Failed to fetch': '无法连接到服务器',
            'Network request failed': '网络请求失败',
            'timeout': '请求超时',
            'aborted': '请求被取消',
            'invalid api key': 'API密钥无效',
            'quota exceeded': 'API额度已用完',
            'rate limited': '请求频率过高',
            'authentication failed': '认证失败'
        };

        // 查找匹配的错误消息
        for (const [key, value] of Object.entries(errorMap)) {
            if (message.toLowerCase().includes(key.toLowerCase())) {
                return value;
            }
        }

        // 默认错误消息
        return `请求失败: ${message}`;
    },

    /**
     * 构建API请求头
     * @param {Object} headers - 额外头部
     * @returns {Object} 请求头对象
     */
    buildHeaders(headers = {}) {
        const defaultHeaders = {
            'Content-Type': 'application/json',
            'Accept': 'application/json',
            'X-Request-ID': 'req_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9)
        };

        return {
            ...defaultHeaders,
            ...headers
        };
    },

    /**
     * 序列化请求参数
     * @param {Object} params - 请求参数
     * @returns {string} 序列化后的参数字符串
     */
    serializeParams(params) {
        const searchParams = new URLSearchParams();

        Object.entries(params).forEach(([key, value]) => {
            if (value !== undefined && value !== null) {
                if (Array.isArray(value)) {
                    value.forEach(item => searchParams.append(key, item));
                } else if (typeof value === 'object') {
                    searchParams.append(key, JSON.stringify(value));
                } else {
                    searchParams.append(key, value.toString());
                }
            }
        });

        return searchParams.toString();
    },

    /**
     * 创建URL查询字符串
     * @param {string} baseUrl - 基础URL
     * @param {Object} params - 查询参数
     * @returns {string} 完整URL
     */
    createUrlWithParams(baseUrl, params) {
        if (!params || Object.keys(params).length === 0) {
            return baseUrl;
        }

        const queryString = this.serializeParams(params);
        const separator = baseUrl.includes('?') ? '&' : '?';

        return `${baseUrl}${separator}${queryString}`;
    },

    /**
     * 解析JSON，提供更好的错误信息
     * @param {string} text - JSON文本
     * @returns {Object} 解析后的对象
     */
    parseJSON(text) {
        try {
            return JSON.parse(text);
        } catch (error) {
            console.error('JSON解析失败:', text.substring(0, 200));
            throw new Error(`JSON解析失败: ${error.message}`);
        }
    },

    /**
     * 检查API密钥格式
     * @param {string} apiKey - API密钥
     * @returns {boolean} 格式是否有效
     */
    validateApiKey(apiKey) {
        if (!apiKey || typeof apiKey !== 'string') {
            return false;
        }

        // 基本格式检查
        const trimmed = apiKey.trim();
        if (trimmed.length < 20) {
            return false;
        }

        // 检查是否包含无效字符
        const invalidChars = /[\s\r\n\t]/;
        if (invalidChars.test(trimmed)) {
            return false;
        }

        return true;
    }
};

// 创建全局API客户端实例
let apiClientInstance = null;

// 初始化API客户端
function initAPIClient(config) {
    if (!apiClientInstance) {
        apiClientInstance = new APIClient(config);
    }
    return apiClientInstance;
}

// 获取API客户端实例
function getAPIClient() {
    if (!apiClientInstance) {
        apiClientInstance = new APIClient();
    }
    return apiClientInstance;
}

// 导出到全局作用域
window.APIClient = APIClient;
window.APIUtils = APIUtils;
window.initAPIClient = initAPIClient;
window.getAPIClient = getAPIClient;
window.apiClient = getAPIClient();

// 默认导出（如果需要模块化）
if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
        APIClient,
        APIUtils,
        initAPIClient,
        getAPIClient
    };
}