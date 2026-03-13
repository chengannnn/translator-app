/* 专业英汉翻译器 - 翻译模型定义 */
/* 定义不同翻译模型的配置和提示词模板 */

/**
 * 翻译模型配置
 */
const translationModels = {
    // 基础翻译模型
    basic: {
        id: 'basic',
        name: '基础翻译',
        description: '快速准确的翻译，适合日常使用',
        provider: 'baidu', // 或 'mock'
        features: ['translation'],
        supportsStreaming: false,
        maxLength: 5000,
        costPerChar: 0.000001, // 每字符成本（示例）
        languages: {
            source: ['auto', 'zh', 'en'],
            target: ['zh', 'en']
        }
    },

    // 文学润色模型
    literary: {
        id: 'literary',
        name: '文学润色',
        description: '优美文雅的表达，适合文学作品',
        provider: 'deepseek',
        features: ['translation', 'polishing', 'style_adaptation', 'error_correction'],
        supportsStreaming: true,
        maxLength: 2000,
        costPerChar: 0.00001,
        languages: {
            source: ['auto', 'zh', 'en'],
            target: ['zh', 'en']
        }
    },

    // 正式商务模型
    business: {
        id: 'business',
        name: '正式商务',
        description: '专业正式的用语，适合商务文档',
        provider: 'deepseek',
        features: ['translation', 'formal_tone', 'terminology', 'consistency'],
        supportsStreaming: true,
        maxLength: 3000,
        costPerChar: 0.00002,
        languages: {
            source: ['auto', 'zh', 'en'],
            target: ['zh', 'en']
        }
    },

    // 学术论文模型
    academic: {
        id: 'academic',
        name: '学术论文',
        description: '严谨学术的风格，适合论文研究',
        provider: 'deepseek',
        features: ['translation', 'academic_tone', 'citation_format', 'technical_terms'],
        supportsStreaming: true,
        maxLength: 2500,
        costPerChar: 0.000015,
        languages: {
            source: ['auto', 'zh', 'en'],
            target: ['zh', 'en']
        }
    }
};

/**
 * 获取模型配置
 */
function getModelConfig(modelId) {
    const model = translationModels[modelId];
    if (!model) {
        throw new Error(`未知的翻译模型: ${modelId}`);
    }
    return { ...model };
}

/**
 * 获取所有模型配置
 */
function getAllModels() {
    return Object.values(translationModels).map(model => ({
        id: model.id,
        name: model.name,
        description: model.description,
        features: model.features,
        maxLength: model.maxLength,
        languages: model.languages,
        supportsStreaming: model.supportsStreaming
    }));
}

/**
 * 检查模型是否支持特定语言对
 */
function supportsLanguagePair(modelId, sourceLang, targetLang) {
    const model = getModelConfig(modelId);

    // 检查源语言
    if (sourceLang !== 'auto' && !model.languages.source.includes(sourceLang)) {
        return false;
    }

    // 检查目标语言
    if (!model.languages.target.includes(targetLang)) {
        return false;
    }

    return true;
}

/**
 * 获取模型的提示词模板
 */
function getPromptTemplate(modelId, sourceLang, targetLang) {
    const baseTemplates = {
        // 英译中通用模板
        'en2zh': {
            basic: "请将以下英文翻译成中文：\n\n{text}",
            literary: `请将以下英文文本翻译成优美、文雅的中文。要求：
1. 使用优雅、富有文采的表达
2. 修正原文中的任何语法或用法错误
3. 保持原文的语气和意图
4. 输出润色后的译文，不要解释

原文：{text}`,
            business: `请将以下英文商务文本翻译成正式、专业的中文。要求：
1. 使用专业术语和正式表达
2. 保持商务文档的严谨性
3. 修正任何错误或不规范的表达
4. 只输出译文

原文：{text}`,
            academic: `请将以下英文学术文本翻译成严谨、学术化的中文。要求：
1. 使用专业术语和学术表达
2. 保持逻辑严谨性和准确性
3. 修正任何语法或用法错误
4. 只输出译文

原文：{text}`
        },

        // 中译英通用模板
        'zh2en': {
            basic: "请将以下中文翻译成英文：\n\n{text}",
            literary: `Please translate the following Chinese text into elegant, refined English. Requirements:
1. Use elegant and literary expressions
2. Correct any errors in the original text
3. Maintain the tone and intent of the original
4. Output only the polished translation, no explanations

Original text: {text}`,
            business: `Please translate the following Chinese business text into formal, professional English. Requirements:
1. Use professional terminology and formal expressions
2. Maintain the rigor of business documents
3. Correct any errors or non-standard expressions
4. Output only the translation

Original text: {text}`,
            academic: `Please translate the following Chinese academic text into rigorous, academic English. Requirements:
1. Use specialized terminology and academic expressions
2. Maintain logical rigor and accuracy
3. Correct any grammatical or usage errors
4. Output only the translation

Original text: {text}`
        }
    };

    // 确定语言方向
    const langDirection = sourceLang === 'en' && targetLang === 'zh' ? 'en2zh' :
                         sourceLang === 'zh' && targetLang === 'en' ? 'zh2en' : null;

    if (!langDirection) {
        throw new Error(`不支持的语言对: ${sourceLang} -> ${targetLang}`);
    }

    // 获取模板
    const template = baseTemplates[langDirection]?.[modelId] || baseTemplates[langDirection]?.basic;

    if (!template) {
        throw new Error(`找不到模型 ${modelId} 的提示词模板`);
    }

    return template;
}

/**
 * 根据文本长度选择最佳模型
 */
function recommendModel(text, sourceLang, targetLang, preferences = {}) {
    const textLength = text.length;

    // 过滤支持当前语言对的模型
    const availableModels = Object.values(translationModels).filter(model =>
        supportsLanguagePair(model.id, sourceLang, targetLang)
    );

    if (availableModels.length === 0) {
        return 'basic';
    }

    // 根据文本长度和偏好推荐
    const scoredModels = availableModels.map(model => {
        let score = 0;

        // 文本长度适应性
        if (textLength <= model.maxLength) {
            score += 3;
        } else if (textLength <= model.maxLength * 2) {
            score += 1;
        }

        // 功能偏好
        if (preferences.polishing && model.features.includes('polishing')) {
            score += 2;
        }
        if (preferences.formal && model.features.includes('formal_tone')) {
            score += 2;
        }
        if (preferences.academic && model.features.includes('academic_tone')) {
            score += 2;
        }

        // 成本考虑
        if (preferences.lowCost) {
            score -= model.costPerChar * 10000; // 成本越低，分数越高
        }

        // 流式支持
        if (preferences.streaming && model.supportsStreaming) {
            score += 1;
        }

        return {
            model: model.id,
            score,
            maxLength: model.maxLength,
            name: model.name
        };
    });

    // 按分数排序
    scoredModels.sort((a, b) => b.score - a.score);

    return scoredModels[0]?.model || 'basic';
}

/**
 * 估算翻译成本
 */
function estimateCost(text, modelId) {
    const model = getModelConfig(modelId);
    const charCount = text.length;

    // 基础成本
    let cost = charCount * model.costPerChar;

    // 添加固定费用（API调用费）
    const apiCallFee = 0.001; // 每次API调用费用

    return {
        charCount,
        costPerChar: model.costPerChar,
        apiCallFee,
        estimatedCost: cost + apiCallFee,
        currency: 'USD',
        model: model.name
    };
}

/**
 * 验证文本是否适合模型
 */
function validateTextForModel(text, modelId) {
    const model = getModelConfig(modelId);
    const issues = [];

    if (text.length > model.maxLength) {
        issues.push({
            type: 'length_exceeded',
            message: `文本长度(${text.length})超过模型限制(${model.maxLength})`,
            severity: 'error'
        });
    }

    if (text.length === 0) {
        issues.push({
            type: 'empty_text',
            message: '文本不能为空',
            severity: 'error'
        });
    }

    // 检查特殊字符比例
    const specialCharRegex = /[^\w\s\u4e00-\u9fff.,!?;:'"()\[\]{}\-]/g;
    const specialChars = (text.match(specialCharRegex) || []).length;
    const specialCharRatio = specialChars / text.length;

    if (specialCharRatio > 0.3) {
        issues.push({
            type: 'high_special_chars',
            message: `特殊字符比例过高(${(specialCharRatio * 100).toFixed(1)}%)`,
            severity: 'warning'
        });
    }

    return {
        valid: issues.filter(i => i.severity === 'error').length === 0,
        issues,
        warnings: issues.filter(i => i.severity === 'warning'),
        errors: issues.filter(i => i.severity === 'error')
    };
}

/**
 * 获取模型使用建议
 */
function getModelSuggestions(text, sourceLang, targetLang) {
    const suggestions = [];
    const textLength = text.length;

    // 根据文本长度建议
    if (textLength > 3000) {
        suggestions.push({
            type: 'length_warning',
            message: '文本较长，建议使用基础翻译模型或分段处理',
            recommendedModel: 'basic'
        });
    }

    // 根据内容特征建议
    const hasChinese = /[\u4e00-\u9fff]/.test(text);
    const hasEnglish = /[a-zA-Z]/.test(text);

    if (hasChinese && hasEnglish) {
        suggestions.push({
            type: 'mixed_language',
            message: '检测到中英文混合，建议使用基础翻译模型',
            recommendedModel: 'basic'
        });
    }

    // 根据标点特征判断文本类型
    const literaryPunctuation = /[？！…—「」『』]/.test(text);
    const businessKeywords = /\b(会议|报告|合同|协议|商务|客户|项目)\b/.test(text);
    const academicKeywords = /\b(研究|实验|数据|分析|结论|参考文献)\b/.test(text);

    if (literaryPunctuation) {
        suggestions.push({
            type: 'literary_detected',
            message: '检测到文学性表达，建议使用文学润色模型',
            recommendedModel: 'literary'
        });
    }

    if (businessKeywords && !hasChinese && targetLang === 'en') {
        suggestions.push({
            type: 'business_detected',
            message: '检测到商务内容，建议使用正式商务模型',
            recommendedModel: 'business'
        });
    }

    if (academicKeywords) {
        suggestions.push({
            type: 'academic_detected',
            message: '检测到学术内容，建议使用学术论文模型',
            recommendedModel: 'academic'
        });
    }

    return suggestions;
}

// 导出函数
module.exports = {
    translationModels,
    getModelConfig,
    getAllModels,
    supportsLanguagePair,
    getPromptTemplate,
    recommendModel,
    estimateCost,
    validateTextForModel,
    getModelSuggestions
};