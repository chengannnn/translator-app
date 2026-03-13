/* 专业英汉翻译器 - 云函数入口点 */
/* 处理翻译请求，集成第三方翻译API */

// 导入模块
const models = require('./models');
const baidu = require('./baidu');
const deepseek = require('./deepseek');
const chunker = require('./chunker');

/**
 * 主处理函数（云函数入口）
 * @param {Object} req - 请求对象
 * @param {Object} res - 响应对象
 */
module.exports = async (req, res) => {
    // 设置CORS头
    setCorsHeaders(res);

    // 处理OPTIONS预检请求
    if (req.method === 'OPTIONS') {
        return res.status(200).end();
    }

    // 只接受POST请求
    if (req.method !== 'POST') {
        return sendError(res, 405, '只支持POST请求');
    }

    try {
        // 解析请求体
        const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;

        // 验证请求参数
        const validation = validateRequest(body);
        if (!validation.valid) {
            return sendError(res, 400, validation.message);
        }

        const {
            text,
            sourceLang = 'auto',
            targetLang = 'zh',
            model = 'basic',
            stream = false
        } = body;

        // 流式传输处理
        if (stream) {
            return handleStreaming(res, {
                text,
                sourceLang,
                targetLang,
                model
            });
        }

        // 普通翻译处理
        const result = await handleTranslation({
            text,
            sourceLang,
            targetLang,
            model
        });

        // 发送成功响应
        sendSuccess(res, result);

    } catch (error) {
        console.error('翻译处理失败:', error);

        // 根据错误类型返回相应的状态码
        if (error.message.includes('API密钥') || error.message.includes('认证')) {
            return sendError(res, 401, error.message);
        } else if (error.message.includes('额度') || error.message.includes('限额')) {
            return sendError(res, 429, error.message);
        } else if (error.message.includes('超时') || error.message.includes('时间')) {
            return sendError(res, 408, error.message);
        } else {
            return sendError(res, 500, `翻译失败: ${error.message}`);
        }
    }
};

/**
 * 设置CORS头
 */
function setCorsHeaders(res) {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-API-Key');
    res.setHeader('Access-Control-Max-Age', '86400'); // 24小时
}

/**
 * 验证请求参数
 */
function validateRequest(body) {
    if (!body) {
        return { valid: false, message: '请求体不能为空' };
    }

    if (!body.text || typeof body.text !== 'string') {
        return { valid: false, message: '缺少有效的文本参数' };
    }

    if (body.text.trim().length === 0) {
        return { valid: false, message: '翻译文本不能为空' };
    }

    // 检查文本长度限制（防止滥用）
    if (body.text.length > 10000) {
        return { valid: false, message: '文本过长，请分段翻译' };
    }

    const validModels = ['basic', 'literary', 'business', 'academic'];
    if (body.model && !validModels.includes(body.model)) {
        return { valid: false, message: `无效的翻译模型。可选值: ${validModels.join(', ')}` };
    }

    const validLanguages = ['auto', 'zh', 'en'];
    if (body.sourceLang && !validLanguages.includes(body.sourceLang)) {
        return { valid: false, message: `无效的源语言。可选值: ${validLanguages.join(', ')}` };
    }

    if (!body.targetLang || !['zh', 'en'].includes(body.targetLang)) {
        return { valid: false, message: '无效的目标语言。可选值: zh, en' };
    }

    // 检查源语言和目标语言是否相同
    if (body.sourceLang !== 'auto' && body.sourceLang === body.targetLang) {
        return { valid: false, message: '源语言和目标语言不能相同' };
    }

    return { valid: true };
}

/**
 * 处理普通翻译请求
 */
async function handleTranslation(params) {
    const {
        text,
        sourceLang,
        targetLang,
        model
    } = params;

    console.log(`开始翻译: ${sourceLang} -> ${targetLang}, 模型: ${model}, 长度: ${text.length}`);

    // 检测语言（如果设置为auto）
    let detectedLang = sourceLang;
    if (sourceLang === 'auto') {
        detectedLang = detectLanguage(text);
        console.log(`自动检测语言: ${detectedLang}`);
    }

    // 预处理文本
    const preprocessedText = preprocessText(text, detectedLang);

    let translation;
    const startTime = Date.now();

    try {
        // 根据模型选择翻译服务
        switch (model) {
            case 'literary':
            case 'academic':
                // 文学润色和学术论文使用DeepSeek
                // 开发环境下允许模拟模式
                if (!process.env.DEEP_SEEK_API_KEY && process.env.NODE_ENV !== 'development') {
                    throw new Error('DeepSeek API密钥未配置。请在环境变量中设置DEEP_SEEK_API_KEY');
                }
                translation = await deepseek.translate(preprocessedText, detectedLang, targetLang, model);
                break;

            case 'business':
                // 正式商务使用DeepSeek
                // 开发环境下允许模拟模式
                if (!process.env.DEEP_SEEK_API_KEY && process.env.NODE_ENV !== 'development') {
                    throw new Error('DeepSeek API密钥未配置。请在环境变量中设置DEEP_SEEK_API_KEY');
                }
                translation = await deepseek.translate(preprocessedText, detectedLang, targetLang, model);
                break;

            case 'basic':
            default:
                // 基础翻译使用百度翻译
                translation = await baidu.translate(preprocessedText, detectedLang, targetLang);
                break;
        }

        // 后处理翻译结果
        const processedTranslation = postprocessText(translation, targetLang, model);

        const processingTime = Date.now() - startTime;

        // 返回结果
        return {
            success: true,
            translation: processedTranslation,
            sourceLang: detectedLang,
            targetLang,
            model,
            processingTime,
            timestamp: new Date().toISOString(),
            textLength: text.length,
            translationLength: processedTranslation.length
        };

    } catch (error) {
        console.error(`翻译失败 (${model}):`, error);

        // 尝试降级到基础翻译
        if (model !== 'basic') {
            console.log('尝试降级到基础翻译...');
            try {
                translation = await baidu.translate(preprocessedText, detectedLang, targetLang);
                const processedTranslation = postprocessText(translation, targetLang, 'basic');

                return {
                    success: true,
                    translation: processedTranslation,
                    sourceLang: detectedLang,
                    targetLang,
                    model: 'basic',
                    processingTime: Date.now() - startTime,
                    timestamp: new Date().toISOString(),
                    textLength: text.length,
                    translationLength: processedTranslation.length,
                    fallback: true,
                    originalModel: model,
                    fallbackReason: error.message
                };
            } catch (fallbackError) {
                console.error('降级翻译也失败:', fallbackError);
                throw error; // 抛出原始错误
            }
        }

        throw error;
    }
}

/**
 * 处理流式翻译请求
 */
async function handleStreaming(res, params) {
    const {
        text,
        sourceLang,
        targetLang,
        model
    } = params;

    console.log(`开始流式翻译: ${sourceLang} -> ${targetLang}, 模型: ${model}`);

    // 设置流式响应头
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');

    // 发送开始事件
    sendStreamEvent(res, 'start', {
        totalLength: text.length,
        model,
        sourceLang,
        targetLang
    });

    try {
        // 检测语言（如果设置为auto）
        let detectedLang = sourceLang;
        if (sourceLang === 'auto') {
            detectedLang = detectLanguage(text);
            sendStreamEvent(res, 'detected', { language: detectedLang });
        }

        // 预处理文本
        const preprocessedText = preprocessText(text, detectedLang);

        // 分段处理（对于长文本）
        const segments = chunker.segmentText(preprocessedText);
        sendStreamEvent(res, 'segmented', { segmentCount: segments.length });

        let fullTranslation = '';

        // 处理每个分段
        for (let i = 0; i < segments.length; i++) {
            const segment = segments[i];

            sendStreamEvent(res, 'segment_start', {
                index: i,
                total: segments.length,
                segmentLength: segment.length
            });

            let segmentTranslation;
            try {
                // 根据模型选择翻译服务
                switch (model) {
                    case 'literary':
                    case 'academic':
                        segmentTranslation = await deepseek.streamTranslate(
                            segment,
                            detectedLang,
                            targetLang,
                            model,
                            (chunk) => {
                                sendStreamEvent(res, 'chunk', {
                                    chunk: chunk.text,
                                    segmentIndex: i,
                                    progress: chunk.progress
                                });
                            }
                        );
                        break;

                    case 'business':
                        segmentTranslation = await deepseek.streamTranslate(
                            segment,
                            detectedLang,
                            targetLang,
                            model,
                            (chunk) => {
                                sendStreamEvent(res, 'chunk', {
                                    chunk: chunk.text,
                                    segmentIndex: i,
                                    progress: chunk.progress
                                });
                            }
                        );
                        break;

                    default:
                        segmentTranslation = await baidu.translate(segment, detectedLang, targetLang);
                        sendStreamEvent(res, 'chunk', {
                            chunk: segmentTranslation,
                            segmentIndex: i,
                            progress: 1.0
                        });
                        break;
                }
            } catch (segmentError) {
                console.error(`分段 ${i} 翻译失败:`, segmentError);
                sendStreamEvent(res, 'segment_error', {
                    index: i,
                    error: segmentError.message
                });
                // 跳过这个分段，继续处理下一个
                segmentTranslation = `[翻译失败: ${segmentError.message}]`;
            }

            fullTranslation += segmentTranslation;
            if (i < segments.length - 1) {
                fullTranslation += '\n\n';
            }

            sendStreamEvent(res, 'segment_complete', {
                index: i,
                total: segments.length,
                translation: segmentTranslation
            });
        }

        // 后处理完整翻译
        const processedTranslation = postprocessText(fullTranslation, targetLang, model);

        // 发送完成事件
        sendStreamEvent(res, 'complete', {
            translation: processedTranslation,
            totalLength: text.length,
            translationLength: processedTranslation.length,
            segmentCount: segments.length,
            timestamp: new Date().toISOString()
        });

        // 发送结束标记
        sendStreamEvent(res, 'done', {});

    } catch (error) {
        console.error('流式翻译失败:', error);
        sendStreamEvent(res, 'error', {
            error: error.message
        });
        sendStreamEvent(res, 'done', {});
    } finally {
        res.end();
    }
}

/**
 * 发送流式事件
 */
function sendStreamEvent(res, event, data) {
    const eventData = {
        event,
        timestamp: new Date().toISOString(),
        ...data
    };

    res.write(`data: ${JSON.stringify(eventData)}\n\n`);

    // 立即发送（不缓冲）
    if (typeof res.flush === 'function') {
        res.flush();
    }
}

/**
 * 发送成功响应
 */
function sendSuccess(res, data) {
    res.status(200).json({
        success: true,
        ...data
    });
}

/**
 * 发送错误响应
 */
function sendError(res, statusCode, message) {
    res.status(statusCode).json({
        success: false,
        error: {
            code: statusCode,
            message: message,
            timestamp: new Date().toISOString()
        }
    });
}

/**
 * 检测文本语言
 */
function detectLanguage(text) {
    // 简单的中文检测
    const chineseRegex = /[\u4e00-\u9fff\u3400-\u4dbf]/;
    const hasChinese = chineseRegex.test(text);

    if (hasChinese) {
        // 计算中文字符比例
        const chineseCount = (text.match(chineseRegex) || []).length;
        const chineseRatio = chineseCount / text.length;

        if (chineseRatio > 0.3) {
            return 'zh';
        }
    }

    // 默认返回英文
    return 'en';
}

/**
 * 预处理文本
 */
function preprocessText(text, sourceLang) {
    if (!text) return '';

    let processed = text
        .replace(/\r\n/g, '\n')
        .replace(/\r/g, '\n')
        .replace(/\t/g, '    ')
        .replace(/[ \u00A0]+/g, ' ')
        .replace(/^\s+|\s+$/gm, '')
        .replace(/\n{3,}/g, '\n\n');

    // 语言特定处理
    if (sourceLang === 'zh') {
        processed = processed
            .replace(/([。！？；])([^\n])/g, '$1\n$2')
            .replace(/，\s*/g, '，');
    } else if (sourceLang === 'en') {
        processed = processed
            .replace(/\s+\./g, '.')
            .replace(/\s+,/g, ',');
    }

    return processed;
}

/**
 * 后处理文本
 */
function postprocessText(text, targetLang, model) {
    if (!text) return '';

    let processed = text
        .replace(/\r\n/g, '\n')
        .replace(/\r/g, '\n')
        .replace(/\t/g, '    ')
        .replace(/[ \u00A0]+/g, ' ')
        .replace(/^\s+|\s+$/gm, '')
        .replace(/\n{3,}/g, '\n\n');

    // 模型特定处理
    switch (model) {
        case 'literary':
            // 文学润色：确保优雅的表达
            processed = processed.replace(/\.{2,}/g, '……');
            break;
        case 'business':
            // 正式商务：确保专业表达
            processed = processed.replace(/\b(get|buy|tell)\b/gi, (match) => {
                const replacements = {
                    'get': 'obtain',
                    'buy': 'purchase',
                    'tell': 'inform'
                };
                return replacements[match.toLowerCase()] || match;
            });
            break;
        case 'academic':
            // 学术论文：确保严谨表达
            processed = processed.replace(/\b(thing|stuff)\b/gi, (match) => {
                const replacements = {
                    'thing': 'element',
                    'stuff': 'material'
                };
                return replacements[match.toLowerCase()] || match;
            });
            break;
    }

    // 语言特定格式化
    if (targetLang === 'zh') {
        processed = processed
            .replace(/([。！？；])\s*([^\n])/g, '$1\n$2')
            .replace(/，\s+/g, '，');
    } else if (targetLang === 'en') {
        processed = processed
            .replace(/\s+\./g, '.')
            .replace(/\s+,/g, ',')
            .replace(/:\s+/g, ': ')
            .replace(/;\s+/g, '; ');
    }

    return processed.trim();
}

// 导出辅助函数（用于测试）
module.exports = Object.assign(module.exports, {
    setCorsHeaders,
    validateRequest,
    handleTranslation,
    handleStreaming,
    detectLanguage,
    preprocessText,
    postprocessText,
    sendSuccess,
    sendError
});