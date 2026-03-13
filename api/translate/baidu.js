/* 专业英汉翻译器 - 百度翻译集成模块 */
/* 用于基础翻译模型 */

// 尝试使用md5模块（如果已安装），否则使用内置crypto模块
let md5 = null;
try {
    md5 = require('md5');
    console.log('使用md5模块进行签名计算');
} catch (error) {
    console.log('md5模块未安装，使用内置crypto模块');
    const crypto = require('crypto');
    // 创建一个兼容md5函数的包装器
    md5 = (str) => crypto.createHash('md5').update(str).digest('hex');
}

/**
 * 封装一个带超时的 fetch 函数
 * 使用 Promise.race 避免 AbortController 触发的 UV_HANDLE_CLOSING 错误
 */
function fetchWithTimeout(url, options, timeout = 10000) {
    return new Promise((resolve, reject) => {
        // 创建超时定时器
        const timeoutId = setTimeout(() => {
            reject(new Error('请求超时'));
        }, timeout);

        // 发起 fetch 请求
        fetch(url, options)
            .then(response => {
                clearTimeout(timeoutId);
                resolve(response);
            })
            .catch(error => {
                clearTimeout(timeoutId);
                reject(error);
            });
    });
}

/**
 * 百度翻译服务
 */
class BaiduTranslator {
    constructor() {
        this.baseURL = 'https://api.fanyi.baidu.com/api/trans/vip/translate';
        this.maxRetries = 2;
        this.timeout = 10000; // 10秒超时
        this.maxTextLength = 6000; // 百度API单次请求最大6000字节
    }

    /**
     * 翻译文本
     */
    async translate(text, sourceLang, targetLang) {
        console.log(`百度翻译: ${sourceLang} -> ${targetLang}, 长度: ${text.length}`);

        // 获取API密钥
        const appId = process.env.BAIDU_APP_ID;
        const apiKey = process.env.BAIDU_API_KEY;

        // 生产环境：验证API密钥
        if (!appId || !apiKey) {
            throw new Error('百度翻译API密钥未配置。请在环境变量中设置BAIDU_APP_ID和BAIDU_API_KEY');
        }

        // 测试密钥仅在开发环境有效
        if (appId.startsWith('test_') || apiKey.startsWith('test_')) {
            console.warn('检测到测试API密钥，在生产环境中应使用真实API密钥');
            // 继续使用真实API，但会失败，让API验证逻辑处理
        }

        // 检查文本长度
        if (text.length > this.maxTextLength) {
            throw new Error(`文本长度(${text.length})超过百度翻译单次请求限制(${this.maxTextLength})`);
        }

        try {
            // 调用百度翻译API
            const translation = await this.callBaiduAPI(text, sourceLang, targetLang, appId, apiKey);
            console.log(`百度翻译完成: ${translation.length} 字符`);
            return translation;

        } catch (error) {
            console.error('百度翻译失败:', error);

            // 重试逻辑
            if (this.shouldRetry(error) && this.maxRetries > 0) {
                console.log('重试百度翻译...');
                this.maxRetries--;
                return this.translate(text, sourceLang, targetLang);
            }

            throw this.formatError(error);
        }
    }

    /**
     * 调用百度翻译API
     */
    async callBaiduAPI(text, sourceLang, targetLang, appId, apiKey) {
        // 生成随机数
        const salt = Date.now().toString();

        // 计算签名：md5(appid + q + salt + key)
        const signStr = appId + text + salt + apiKey;
        const sign = md5(signStr);

        // 构建请求参数 - 使用 POST 请求
        const params = new URLSearchParams();
        params.append('q', text);
        params.append('from', this.mapLanguageCode(sourceLang));
        params.append('to', this.mapLanguageCode(targetLang));
        params.append('appid', appId);
        params.append('salt', salt);
        params.append('sign', sign);

        try {
            // 使用 Promise.race 实现超时，避免 AbortController 触发的句柄问题
            const response = await fetchWithTimeout(this.baseURL, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/x-www-form-urlencoded'
                },
                body: params.toString()
            }, this.timeout);

            if (!response.ok) {
                // 消耗响应体以释放连接
                const errorText = await response.text().catch(() => '');
                let errorData = {};
                try {
                    errorData = JSON.parse(errorText);
                } catch (e) {
                    // 忽略JSON解析错误
                }
                throw new Error(`百度翻译API错误: ${response.status} - ${errorData.error_msg || response.statusText || errorText}`);
            }

            const responseText = await response.text();
            let data;
            try {
                data = JSON.parse(responseText);
            } catch (parseError) {
                console.error('百度翻译响应JSON解析失败:', parseError, '原始响应:', responseText);
                throw new Error(`百度翻译响应格式无效: ${parseError.message}`);
            }

            // 处理百度API错误码
            if (data.error_code) {
                throw new Error(`百度翻译API错误 ${data.error_code}: ${data.error_msg || '未知错误'}`);
            }

            // 提取翻译结果
            if (!data.trans_result || data.trans_result.length === 0) {
                throw new Error('百度翻译返回的翻译结果为空');
            }

            // 合并多个翻译结果（如果文本被分割）
            const translation = data.trans_result.map(item => item.dst).join(' ');
            return translation;

        } catch (error) {
            console.error('百度翻译API调用失败:', error);

            // 检查是否是超时错误
            if (error.message === '请求超时') {
                throw new Error(`百度翻译请求超时 (${this.timeout}ms)`);
            }

            throw error;
        }
    }

    /**
     * 映射语言代码到百度翻译格式
     */
    mapLanguageCode(lang) {
        const languageMap = {
            'auto': 'auto',
            'zh': 'zh',
            'zh-CN': 'zh',
            'zh-TW': 'cht', // 繁体中文
            'en': 'en',
            'en-US': 'en',
            'en-GB': 'en',
            'ja': 'jp',
            'ko': 'kor',
            'fr': 'fra',
            'de': 'de',
            'es': 'spa',
            'ru': 'ru',
            'pt': 'pt'
        };

        return languageMap[lang] || lang;
    }

    /**
     * 模拟翻译（开发环境使用）
     */
    async mockTranslate(text, sourceLang, targetLang) {
        // 模拟API延迟
        await new Promise(resolve => setTimeout(resolve, 800));

        const isEnglishToChinese = (sourceLang === 'en' || sourceLang === 'en-US') &&
                                  (targetLang === 'zh' || targetLang === 'zh-CN');
        const isChineseToEnglish = (sourceLang === 'zh' || sourceLang === 'zh-CN') &&
                                  (targetLang === 'en' || targetLang === 'en-US');

        if (isEnglishToChinese) {
            return `[百度翻译模拟] 这是从英文翻译成中文的模拟结果: "${text.substring(0, 50)}..."`;
        } else if (isChineseToEnglish) {
            return `[Baidu Translation Mock] This is a mock translation from Chinese to English: "${text.substring(0, 50)}..."`;
        } else {
            return `[Baidu Translation Mock] ${sourceLang} -> ${targetLang}: ${text.substring(0, 100)}...`;
        }
    }

    /**
     * 验证API密钥
     */
    async validateApiKey(appId, apiKey) {
        if (!appId || !apiKey) {
            return {
                valid: false,
                message: 'AppID和API密钥不能为空'
            };
        }

        // 测试密钥格式
        if (appId.startsWith('test_') || apiKey.startsWith('test_')) {
            return {
                valid: true,
                message: '测试API密钥有效',
                tier: 'test'
            };
        }

        // 实际验证：尝试翻译一个简短的测试文本
        const testText = 'hello';
        const salt = '123456';
        const signStr = appId + testText + salt + apiKey;
        const sign = md5(signStr);

        const params = new URLSearchParams();
        params.append('q', testText);
        params.append('from', 'en');
        params.append('to', 'zh');
        params.append('appid', appId);
        params.append('salt', salt);
        params.append('sign', sign);

        try {
            // 使用 Promise.race 实现超时验证
            const response = await fetchWithTimeout(this.baseURL, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/x-www-form-urlencoded'
                },
                body: params.toString()
            }, 5000);

            const responseText = await response.text();
            let data;
            try {
                data = JSON.parse(responseText);
            } catch (parseError) {
                console.error('百度翻译验证响应JSON解析失败:', parseError, '原始响应:', responseText);
                return {
                    valid: false,
                    message: `API验证响应格式无效: ${parseError.message}`
                };
            }

            if (data.error_code) {
                return {
                    valid: false,
                    message: `API密钥无效: ${data.error_msg || `错误码 ${data.error_code}`}`
                };
            }

            return {
                valid: true,
                message: 'API密钥有效',
                tier: 'production'
            };

        } catch (error) {
            // 检查是否是超时错误
            if (error.message === '请求超时') {
                return {
                    valid: false,
                    message: 'API密钥验证超时 (5000ms)'
                };
            }

            return {
                valid: false,
                message: `验证失败: ${error.message}`
            };
        }
    }

    /**
     * 获取支持的语言列表
     */
    getSupportedLanguages() {
        return {
            'auto': '自动检测',
            'zh': '简体中文',
            'cht': '繁体中文',
            'en': '英语',
            'jp': '日语',
            'kor': '韩语',
            'fra': '法语',
            'de': '德语',
            'spa': '西班牙语',
            'ru': '俄语',
            'pt': '葡萄牙语'
        };
    }

    /**
     * 语言检测
     */
    async detectLanguage(text) {
        // 百度翻译API没有单独的语言检测接口
        // 我们可以使用一个简单的检测方法，或者调用翻译API并提取检测结果
        // 这里实现一个简单的基于字符的检测
        if (/[\u4e00-\u9fff]/.test(text)) {
            return 'zh';
        } else if (/[a-zA-Z]/.test(text)) {
            return 'en';
        } else if (/[\u3040-\u309F\u30A0-\u30FF]/.test(text)) {
            return 'ja';
        } else if (/[\uAC00-\uD7AF]/.test(text)) {
            return 'ko';
        } else {
            return 'en'; // 默认英语
        }
    }

    /**
     * 判断是否应该重试
     */
    shouldRetry(error) {
        const retryableErrors = [
            'timeout',
            'network',
            'rate limit',
            'server error',
            '503',
            '429',
            '52001', // 百度错误码：请求超时
            '52002', // 百度错误码：系统错误
            '54003'  // 百度错误码：访问频率受限
        ];

        const errorMessage = error.message.toLowerCase();
        return retryableErrors.some(retryable => errorMessage.includes(retryable));
    }

    /**
     * 格式化错误信息
     */
    formatError(error) {
        const message = error.message.toLowerCase();

        // 百度特定错误码映射
        if (message.includes('52001')) {
            return new Error('百度翻译请求超时，请稍后重试');
        } else if (message.includes('52002')) {
            return new Error('百度翻译系统错误，请稍后重试');
        } else if (message.includes('52003')) {
            return new Error('百度翻译未授权用户，请检查API密钥');
        } else if (message.includes('54001')) {
            return new Error('百度翻译签名错误，请检查API密钥配置');
        } else if (message.includes('54003')) {
            return new Error('百度翻译访问频率受限，请稍后重试');
        } else if (message.includes('54004')) {
            return new Error('百度翻译账户余额不足，请充值');
        } else if (message.includes('54005')) {
            return new Error('百度翻译长请求频繁，请稍后重试');
        } else if (message.includes('58001')) {
            return new Error('百度翻译客户端IP非法，请检查IP白名单设置');
        } else if (message.includes('api key') || message.includes('auth')) {
            return new Error('百度翻译API密钥无效或已过期');
        } else if (message.includes('rate limit') || message.includes('quota')) {
            return new Error('百度翻译API额度已用完，请检查账户或等待重置');
        } else if (message.includes('timeout')) {
            return new Error('百度翻译请求超时，请稍后重试');
        } else if (message.includes('server')) {
            return new Error('百度翻译服务器错误，请稍后重试');
        } else {
            return new Error(`百度翻译失败: ${error.message}`);
        }
    }
}

// 创建单例实例
const baiduTranslator = new BaiduTranslator();

// 导出函数
module.exports = {
    translate: baiduTranslator.translate.bind(baiduTranslator),
    validateApiKey: baiduTranslator.validateApiKey.bind(baiduTranslator),
    getSupportedLanguages: baiduTranslator.getSupportedLanguages.bind(baiduTranslator),
    detectLanguage: baiduTranslator.detectLanguage.bind(baiduTranslator),
    BaiduTranslator // 导出类
};