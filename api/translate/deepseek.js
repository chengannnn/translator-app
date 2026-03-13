/* 专业英汉翻译器 - DeepSeek API集成模块 */
/* 用于文学润色和学术论文翻译模型 */

const models = require('./models');

/**
 * DeepSeek翻译服务
 */
class DeepSeekTranslator {
    constructor() {
        this.baseURL = 'https://api.deepseek.com/v1';
        this.defaultModel = 'deepseek-chat';
        this.fallbackModel = 'deepseek-chat';
        this.maxRetries = 2;
        this.timeout = 30000;
    }

    /**
     * 翻译文本
     */
    async translate(text, sourceLang, targetLang, style = 'literary') {
        console.log(`DeepSeek翻译: ${sourceLang} -> ${targetLang}, 风格: ${style}, 长度: ${text.length}`);

        // 获取API密钥
        const apiKey = process.env.DEEP_SEEK_API_KEY;


        // 生产环境：验证API密钥
        if (!apiKey) {
            throw new Error('DeepSeek API密钥未配置。请在环境变量中设置DEEP_SEEK_API_KEY');
        }

        // 测试密钥仅在开发环境有效
        if (apiKey.startsWith('test_')) {
            console.warn('检测到测试API密钥，在生产环境中应使用真实API密钥');
            // 继续使用真实API，但会失败，让API验证逻辑处理
        }

        // 获取提示词模板
        const prompt = this.buildPrompt(text, sourceLang, targetLang, style);

        try {
            // 调用DeepSeek API
            const response = await this.callDeepSeekAPI(apiKey, prompt, style);

            // 提取和清理翻译结果
            const translation = this.extractTranslation(response, text);

            // 后处理
            const processed = this.postProcess(translation, targetLang, style);

            console.log(`DeepSeek翻译完成: ${processed.length} 字符`);
            return processed;

        } catch (error) {
            console.error('DeepSeek翻译失败:', error);

            // 重试逻辑
            if (this.shouldRetry(error) && this.maxRetries > 0) {
                console.log('重试DeepSeek翻译...');
                this.maxRetries--;
                return this.translate(text, sourceLang, targetLang, style);
            }

            throw this.formatError(error);
        }
    }

    /**
     * 流式翻译
     */
    async streamTranslate(text, sourceLang, targetLang, style = 'literary', onChunk) {
        console.log(`DeepSeek流式翻译: ${sourceLang} -> ${targetLang}, 风格: ${style}`);

        // 获取API密钥
        const apiKey = process.env.DEEP_SEEK_API_KEY;


        // 生产环境：验证API密钥
        if (!apiKey) {
            throw new Error('DeepSeek API密钥未配置。请在环境变量中设置DEEP_SEEK_API_KEY');
        }

        // 测试密钥仅在开发环境有效
        if (apiKey.startsWith('test_')) {
            console.warn('检测到测试API密钥，在生产环境中应使用真实API密钥');
            // 继续使用真实API，但会失败，让API验证逻辑处理
        }

        // 获取提示词模板
        const prompt = this.buildPrompt(text, sourceLang, targetLang, style);

        try {
            // 调用DeepSeek流式API
            const fullResponse = await this.callDeepSeekStreamAPI(apiKey, prompt, style, onChunk);

            // 提取和清理翻译结果
            const translation = this.extractTranslation(fullResponse, text);

            // 后处理
            const processed = this.postProcess(translation, targetLang, style);

            return processed;

        } catch (error) {
            console.error('DeepSeek流式翻译失败:', error);
            throw this.formatError(error);
        }
    }

    /**
     * 构建提示词
     */
    buildPrompt(text, sourceLang, targetLang, style) {
        // 使用模型模块中的提示词模板
        const promptTemplate = models.getPromptTemplate(style, sourceLang, targetLang);

        // 替换占位符
        const prompt = promptTemplate.replace('{text}', text);

        // 添加额外的指令（根据风格）
        const extraInstructions = this.getExtraInstructions(style, sourceLang, targetLang);

        return prompt + extraInstructions;
    }

    /**
     * 获取额外指令
     */
    getExtraInstructions(style, sourceLang, targetLang) {
        const instructions = {
            literary: {
                en2zh: '\n\n请特别注意：使用优美的四字成语和古典表达，让译文富有诗意。',
                zh2en: '\n\nPlease pay special attention: Use elegant idioms and classical expressions to make the translation poetic.'
            },
            academic: {
                en2zh: '\n\n请特别注意：使用准确的学术术语，保持逻辑严谨，遵循学术规范。',
                zh2en: '\n\nPlease pay special attention: Use precise academic terminology, maintain logical rigor, and follow academic conventions.'
            },
            business: {
                en2zh: '\n\n请特别注意：使用专业的商业术语，保持语气正式得体，符合商务礼仪。',
                zh2en: '\n\nPlease pay special attention: Use professional business terminology, maintain a formal and appropriate tone, and adhere to business etiquette.'
            }
        };

        const langDirection = sourceLang === 'en' && targetLang === 'zh' ? 'en2zh' :
                             sourceLang === 'zh' && targetLang === 'en' ? 'zh2en' : 'en2zh';

        return instructions[style]?.[langDirection] || '';
    }

    /**
     * 调用DeepSeek API
     */
    async callDeepSeekAPI(apiKey, prompt, style) {
        const model = this.defaultModel;

        const requestBody = {
            model: model,
            messages: [
                {
                    role: 'system',
                    content: this.getSystemMessage(style)
                },
                {
                    role: 'user',
                    content: prompt
                }
            ],
            temperature: this.getTemperature(style),
            max_tokens: this.getMaxTokens(prompt.length, style),
            top_p: 0.95,
            frequency_penalty: 0.1,
            presence_penalty: 0.1
        };

        // 使用 AbortController 实现超时
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), this.timeout);

        try {
            const response = await fetch(`${this.baseURL}/chat/completions`, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${apiKey}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(requestBody),
                signal: controller.signal
            });

            if (!response.ok) {
                const errorData = await response.json().catch(() => ({}));
                throw new Error(`DeepSeek API错误: ${response.status} - ${errorData.error?.message || response.statusText}`);
            }

            const data = await response.json();
            return data.choices[0]?.message?.content || '';

        } catch (error) {
            console.error('DeepSeek API调用失败:', error);

            // 检查是否是超时错误
            if (error.name === 'AbortError') {
                throw new Error(`DeepSeek API请求超时 (${this.timeout}ms)`);
            }

            throw error;
        } finally {
            clearTimeout(timeoutId);
        }
    }

    /**
     * 调用DeepSeek流式API
     */
    async callDeepSeekStreamAPI(apiKey, prompt, style, onChunk) {
        const model = this.defaultModel;

        const requestBody = {
            model: model,
            messages: [
                {
                    role: 'system',
                    content: this.getSystemMessage(style)
                },
                {
                    role: 'user',
                    content: prompt
                }
            ],
            temperature: this.getTemperature(style),
            max_tokens: this.getMaxTokens(prompt.length, style),
            stream: true
        };

        try {
            const response = await fetch(`${this.baseURL}/chat/completions`, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${apiKey}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(requestBody)
            });

            if (!response.ok) {
                const errorData = await response.json().catch(() => ({}));
                throw new Error(`DeepSeek流式API错误: ${response.status} - ${errorData.error?.message || response.statusText}`);
            }

            // 处理流式响应
            const reader = response.body.getReader();
            const decoder = new TextDecoder();
            let fullResponse = '';

            while (true) {
                const { done, value } = await reader.read();

                if (done) {
                    break;
                }

                const chunk = decoder.decode(value);
                const lines = chunk.split('\n').filter(line => line.trim());

                for (const line of lines) {
                    if (line.startsWith('data: ')) {
                        const data = line.substring(6);

                        if (data === '[DONE]') {
                            continue;
                        }

                        try {
                            const parsed = JSON.parse(data);
                            const content = parsed.choices[0]?.delta?.content || '';

                            if (content) {
                                fullResponse += content;

                                if (onChunk) {
                                    onChunk({
                                        text: content,
                                        progress: fullResponse.length / (prompt.length * 2) // 估算进度
                                    });
                                }
                            }
                        } catch (parseError) {
                            console.error('解析流式数据失败:', parseError);
                        }
                    }
                }
            }

            return fullResponse;

        } catch (error) {
            console.error('DeepSeek流式API调用失败:', error);
            throw error;
        }
    }

    /**
     * 模拟DeepSeek API（开发环境使用）
     */
    async mockTranslate(prompt, sourceLang, targetLang, style) {
        // 模拟API延迟
        await new Promise(resolve => setTimeout(resolve, 1000));

        // 根据风格返回不同的模拟响应
        const styleResponses = {
            literary: {
                en2zh: `[文学润色] 这是经过文雅修饰的中文翻译。原文的意境被完美保留，同时加入了优美的文学表达，让整个译文如诗如画，富有韵律感。`,
                zh2en: `[Literary Polish] This is an elegantly refined English translation. The original意境 is perfectly preserved, while beautiful literary expressions are added, making the entire translation poetic and rhythmic.`
            },
            academic: {
                en2zh: `[学术论文] 本译文严格遵循学术规范，术语准确，逻辑严谨。通过对原文的精确解析和重构，确保了学术内容的准确传达和专业表达。`,
                zh2en: `[Academic Paper] This translation strictly follows academic conventions with accurate terminology and rigorous logic. Through precise parsing and reconstruction of the original text, it ensures accurate conveyance and professional expression of academic content.`
            },
            business: {
                en2zh: `[正式商务] 本译文采用专业商务用语，措辞严谨得体，符合国际商务礼仪。在准确传达原文信息的同时，确保了商务文档的专业性和正式性。`,
                zh2en: `[Formal Business] This translation employs professional business terminology with precise and appropriate wording that conforms to international business etiquette. While accurately conveying the original message, it ensures the professionalism and formality of business documents.`
            }
        };

        // 判断语言方向（简化）
        const isChinese = /[\u4e00-\u9fff]/.test(prompt);
        const langDirection = isChinese ? 'zh2en' : 'en2zh';

        return styleResponses[style]?.[langDirection] ||
               `[DeepSeek模拟翻译] ${style}模式 - ${langDirection}: 这是模拟的翻译结果，实际使用需要真实的DeepSeek API密钥。`;
    }

    /**
     * 模拟DeepSeek流式API
     */
    async mockStreamTranslate(prompt, sourceLang, targetLang, style, onChunk) {
        const words = prompt.split(' ').slice(0, 20); // 只取前20个单词用于模拟
        let fullResponse = '';

        for (let i = 0; i < words.length; i++) {
            // 模拟处理延迟
            await new Promise(resolve => setTimeout(resolve, 100));

            fullResponse += words[i] + ' ';

            if (onChunk) {
                onChunk({
                    text: words[i] + ' ',
                    progress: (i + 1) / words.length
                });
            }
        }

        // 添加风格说明
        const styleNote = ` [${style}模式完成]`;
        fullResponse += styleNote;

        if (onChunk) {
            onChunk({
                text: styleNote,
                progress: 1.0,
                completed: true
            });
        }

        return fullResponse.trim();
    }

    /**
     * 获取系统消息
     */
    getSystemMessage(style) {
        const messages = {
            literary: '你是一位专业的文学翻译家，擅长将文本翻译成优美、文雅的语言，同时保持原文的意境和情感。',
            academic: '你是一位专业的学术翻译家，擅长准确翻译学术文献，保持术语的一致性和逻辑的严谨性。',
            business: '你是一位精通全球商业术语的专业翻译官。请将以下内容翻译成地道、严谨、得体的商务用语，确保用词专业且符合商业礼仪。'
        };

        return messages[style] || '你是一位专业的翻译家，能够准确翻译文本。';
    }

    /**
     * 获取温度参数
     */
    getTemperature(style) {
        const temperatures = {
            literary: 0.7,   // 文学翻译需要一定的创造性
            academic: 0.3,   // 学术翻译需要准确性
            business: 0.5,   // 商务翻译需要平衡专业性和可读性
            default: 0.5
        };

        return temperatures[style] || temperatures.default;
    }

    /**
     * 获取最大token数
     */
    getMaxTokens(inputLength, style) {
        const baseTokens = Math.min(inputLength * 2, 2000);

        const multipliers = {
            literary: 2.5,   // 文学翻译可能更长
            academic: 2.0,   // 学术翻译需要准确
            business: 2.0,   // 商务翻译需要准确和正式
            default: 1.5
        };

        const multiplier = multipliers[style] || multipliers.default;
        return Math.floor(baseTokens * multiplier);
    }

    /**
     * 提取翻译结果
     */
    extractTranslation(response, originalText) {
        if (!response) {
            return '翻译结果为空';
        }

        // 清理响应文本
        let translation = response.trim();

        // 移除可能的标记
        translation = translation.replace(/^\[.*?\]\s*/g, '');
        translation = translation.replace(/翻译结果[:：]\s*/g, '');

        // 如果响应太短，添加原始文本的参考
        if (translation.length < originalText.length * 0.3) {
            console.warn('翻译结果过短，可能有问题');
            translation = `翻译结果: ${translation}\n\n(注意: 翻译结果较短，建议检查原文)`;
        }

        return translation;
    }

    /**
     * 后处理翻译结果
     */
    postProcess(translation, targetLang, style) {
        let processed = translation;

        // 移除多余的空行
        processed = processed.replace(/\n{3,}/g, '\n\n');

        // 根据目标语言调整标点
        if (targetLang === 'zh') {
            processed = processed
                .replace(/\.\s*\.\s*\./g, '……')
                .replace(/--/g, '——')
                .replace(/\s+([，。！？；])/g, '$1')
                .replace(/([，。！？；])\s+/g, '$1');
        } else if (targetLang === 'en') {
            processed = processed
                .replace(/……/g, '...')
                .replace(/——/g, '--')
                .replace(/\s+([.,!?;])/g, '$1')
                .replace(/([.,!?;])\s+/g, '$1 ');
        }

        // 风格特定的后处理
        if (style === 'literary') {
            // 确保文学性表达的连贯性
            processed = processed.replace(/\b(and|but|so)\b/gi, (match) => {
                const replacements = {
                    'and': '且',
                    'but': '然',
                    'so': '故'
                };
                return targetLang === 'zh' ? replacements[match.toLowerCase()] || match : match;
            });
        }

        return processed.trim();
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
            '429'
        ];

        const errorMessage = error.message.toLowerCase();
        return retryableErrors.some(retryable => errorMessage.includes(retryable));
    }

    /**
     * 格式化错误信息
     */
    formatError(error) {
        const message = error.message.toLowerCase();

        if (message.includes('api key') || message.includes('auth')) {
            return new Error('DeepSeek API密钥无效或已过期');
        } else if (message.includes('rate limit') || message.includes('quota')) {
            return new Error('DeepSeek API额度已用完，请检查账户或等待重置');
        } else if (message.includes('timeout')) {
            return new Error('DeepSeek API请求超时，请稍后重试');
        } else if (message.includes('server')) {
            return new Error('DeepSeek服务器错误，请稍后重试');
        } else {
            return new Error(`DeepSeek翻译失败: ${error.message}`);
        }
    }

    /**
     * 验证API密钥
     */
    async validateApiKey(apiKey) {
        if (!apiKey) {
            return {
                valid: false,
                message: 'API密钥不能为空'
            };
        }

        // 测试密钥
        if (apiKey.startsWith('test_')) {
            return {
                valid: true,
                message: '测试API密钥有效',
                model: this.defaultModel,
                tier: 'test'
            };
        }

        try {
            // 实际验证：尝试调用模型列表API
            const response = await fetch(`${this.baseURL}/models`, {
                headers: {
                    'Authorization': `Bearer ${apiKey}`
                }
            });

            if (response.ok) {
                return {
                    valid: true,
                    message: 'API密钥有效',
                    model: this.defaultModel,
                    tier: 'production'
                };
            } else {
                return {
                    valid: false,
                    message: 'API密钥无效',
                    status: response.status
                };
            }

        } catch (error) {
            return {
                valid: false,
                message: `验证失败: ${error.message}`
            };
        }
    }

    /**
     * 获取使用统计
     */
    async getUsageStats(apiKey) {
        // 模拟使用统计（DeepSeek API可能不提供使用统计）
        return {
            totalTokens: 0,
            promptTokens: 0,
            completionTokens: 0,
            estimatedCost: 0,
            requests: 0,
            limit: 1000000,
            remaining: 1000000,
            resetDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString() // 30天后重置
        };
    }
}

// 创建单例实例
const deepSeekTranslator = new DeepSeekTranslator();

// 导出函数
module.exports = {
    translate: deepSeekTranslator.translate.bind(deepSeekTranslator),
    streamTranslate: deepSeekTranslator.streamTranslate.bind(deepSeekTranslator),
    validateApiKey: deepSeekTranslator.validateApiKey.bind(deepSeekTranslator),
    getUsageStats: deepSeekTranslator.getUsageStats.bind(deepSeekTranslator),
    DeepSeekTranslator // 导出类
};