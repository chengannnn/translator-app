/* 专业英汉翻译器 - 文本分块工具 */
/* 将长文本分割成适合翻译的小块 */

/**
 * 文本分块器
 */
class TextChunker {
    constructor() {
        // 配置参数
        this.config = {
            maxChunkSize: 2000,          // 最大块大小（字符数）
            minChunkSize: 50,            // 最小块大小
            overlapSize: 100,            // 块间重叠大小（保持上下文）
            sentenceBoundary: true,      // 是否在句子边界分割
            paragraphBoundary: true,     // 是否在段落边界分割
            preserveFormatting: true,    // 是否保留格式
            language: 'auto'             // 语言特定规则
        };

        // 语言特定的句子结束符
        this.sentenceDelimiters = {
            universal: ['.', '!', '?', '。', '！', '？', '…'],
            chinese: ['。', '！', '？', '…', '；', ';'],
            english: ['.', '!', '?', ';'],
            japanese: ['。', '！', '？', '…'],
            korean: ['.', '!', '?', '。', '！', '？']
        };

        // 段落分隔符
        this.paragraphDelimiters = ['\n\n', '\r\n\r\n', '\n\r\n\r'];
    }

    /**
     * 分割文本为适合翻译的块
     */
    segmentText(text, options = {}) {
        if (!text || text.trim().length === 0) {
            return [];
        }

        // 合并配置
        const config = { ...this.config, ...options };

        // 如果文本很短，直接返回
        if (text.length <= config.maxChunkSize) {
            return [text];
        }

        // 根据语言检测调整分割策略
        const detectedLang = this.detectLanguage(text);
        config.language = detectedLang;

        console.log(`文本分块: 长度=${text.length}, 语言=${detectedLang}, 最大块=${config.maxChunkSize}`);

        // 选择分割策略
        let segments;
        if (config.paragraphBoundary) {
            segments = this.splitByParagraphs(text, config);
        } else if (config.sentenceBoundary) {
            segments = this.splitBySentences(text, config);
        } else {
            segments = this.splitBySize(text, config);
        }

        // 后处理：合并过小的块
        segments = this.mergeSmallSegments(segments, config);

        console.log(`分块完成: ${segments.length} 个块`);
        return segments;
    }

    /**
     * 按段落分割
     */
    splitByParagraphs(text, config) {
        const paragraphs = this.extractParagraphs(text);
        const segments = [];
        let currentSegment = '';
        let currentSize = 0;

        for (const paragraph of paragraphs) {
            const paragraphWithSeparator = paragraph + '\n\n';

            // 如果当前段落后会使块过大，且当前块不为空，则保存当前块
            if (currentSize + paragraphWithSeparator.length > config.maxChunkSize && currentSegment !== '') {
                segments.push(currentSegment.trim());
                currentSegment = '';
                currentSize = 0;
            }

            // 如果单个段落就超过最大块大小，需要进一步分割
            if (paragraph.length > config.maxChunkSize) {
                if (currentSegment !== '') {
                    segments.push(currentSegment.trim());
                    currentSegment = '';
                    currentSize = 0;
                }

                // 分割大段落
                const subSegments = this.splitBySentences(paragraph, config);
                segments.push(...subSegments);
            } else {
                currentSegment += paragraphWithSeparator;
                currentSize += paragraphWithSeparator.length;
            }
        }

        // 添加最后一个块
        if (currentSegment.trim() !== '') {
            segments.push(currentSegment.trim());
        }

        return segments;
    }

    /**
     * 按句子分割
     */
    splitBySentences(text, config) {
        const sentences = this.extractSentences(text, config.language);
        const segments = [];
        let currentSegment = '';
        let currentSize = 0;

        for (let i = 0; i < sentences.length; i++) {
            const sentence = sentences[i];
            const sentenceWithSpace = sentence + (i < sentences.length - 1 ? ' ' : '');

            // 如果添加这个句子会使块过大，且当前块不为空，则保存当前块
            if (currentSize + sentenceWithSpace.length > config.maxChunkSize && currentSegment !== '') {
                segments.push(currentSegment.trim());
                currentSegment = '';
                currentSize = 0;

                // 添加重叠（如果有）
                if (config.overlapSize > 0 && segments.length > 0) {
                    const prevSegment = segments[segments.length - 1];
                    const overlapText = this.getOverlapText(prevSegment, config.overlapSize);
                    if (overlapText) {
                        currentSegment = overlapText + ' ';
                        currentSize = overlapText.length + 1;
                    }
                }
            }

            // 如果单个句子就超过最大块大小，需要按大小分割
            if (sentence.length > config.maxChunkSize) {
                if (currentSegment !== '') {
                    segments.push(currentSegment.trim());
                    currentSegment = '';
                    currentSize = 0;
                }

                // 分割大句子
                const subSegments = this.splitBySize(sentence, { ...config, sentenceBoundary: false });
                segments.push(...subSegments);
            } else {
                currentSegment += sentenceWithSpace;
                currentSize += sentenceWithSpace.length;
            }
        }

        // 添加最后一个块
        if (currentSegment.trim() !== '') {
            segments.push(currentSegment.trim());
        }

        return segments;
    }

    /**
     * 按固定大小分割（不考虑句子边界）
     */
    splitBySize(text, config) {
        const segments = [];
        let start = 0;

        while (start < text.length) {
            let end = start + config.maxChunkSize;

            // 如果剩余文本小于最大块大小，直接取剩余部分
            if (end >= text.length) {
                segments.push(text.substring(start).trim());
                break;
            }

            // 尝试在句子边界处结束
            if (config.sentenceBoundary) {
                const slice = text.substring(start, Math.min(start + config.maxChunkSize + 100, text.length));
                const sentenceEnd = this.findSentenceBoundary(slice, config.language, config.maxChunkSize);

                if (sentenceEnd > 0) {
                    end = start + sentenceEnd;
                }
            }

            // 确保不会在单词中间分割（英文）
            if (config.language === 'en' || config.language === 'english') {
                end = this.adjustToWordBoundary(text, start, end);
            }

            const segment = text.substring(start, end).trim();
            if (segment.length > 0) {
                segments.push(segment);
            }

            // 移动起始位置，考虑重叠
            start = end - config.overlapSize;
            if (start < end) { // 确保向前移动
                start = end;
            }
        }

        return segments;
    }

    /**
     * 提取段落
     */
    extractParagraphs(text) {
        if (!text) return [];

        // 标准化换行符
        const normalizedText = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n');

        // 分割段落（空行分隔）
        const paragraphs = normalizedText.split(/\n\s*\n/);

        // 过滤空段落并修剪
        return paragraphs
            .map(p => p.trim())
            .filter(p => p.length > 0);
    }

    /**
     * 提取句子
     */
    extractSentences(text, language = 'auto') {
        if (!text) return [];

        // 检测语言（如果为auto）
        const actualLang = language === 'auto' ? this.detectLanguage(text) : language;

        // 获取语言特定的句子结束符
        const delimiters = this.getSentenceDelimiters(actualLang);

        // 构建正则表达式匹配句子结束符
        const delimiterPattern = delimiters.map(d => this.escapeRegExp(d)).join('|');
        const sentenceRegex = new RegExp(`[^${delimiterPattern}]+[${delimiterPattern}]+\\s*`, 'g');

        // 提取句子
        const sentences = [];
        let match;

        // 使用正则匹配
        const textWithPadding = text + ' ';
        while ((match = sentenceRegex.exec(textWithPadding)) !== null) {
            const sentence = match[0].trim();
            if (sentence.length > 0) {
                sentences.push(sentence);
            }
        }

        // 如果没有找到句子（可能文本中没有句子结束符），返回整个文本
        if (sentences.length === 0) {
            return [text.trim()];
        }

        // 处理最后一个可能不完整的句子
        const lastDelimiterIndex = Math.max(...delimiters.map(d => text.lastIndexOf(d)));
        if (lastDelimiterIndex >= 0 && lastDelimiterIndex < text.length - 1) {
            const remainingText = text.substring(lastDelimiterIndex + 1).trim();
            if (remainingText.length > 0) {
                sentences.push(remainingText);
            }
        }

        return sentences;
    }

    /**
     * 获取句子结束符
     */
    getSentenceDelimiters(language) {
        const langMap = {
            'zh': 'chinese',
            'zh-CN': 'chinese',
            'zh-TW': 'chinese',
            'en': 'english',
            'en-US': 'english',
            'en-GB': 'english',
            'ja': 'japanese',
            'ko': 'korean'
        };

        const langKey = langMap[language] || 'universal';
        return this.sentenceDelimiters[langKey] || this.sentenceDelimiters.universal;
    }

    /**
     * 检测文本语言
     */
    detectLanguage(text) {
        if (!text || text.length < 10) return 'en';

        // 简单语言检测
        const chineseRegex = /[\u4e00-\u9fff\u3400-\u4dbf]/;
        const japaneseRegex = /[\u3040-\u309F\u30A0-\u30FF\u4E00-\u9FFF]/;
        const koreanRegex = /[\uAC00-\uD7AF]/;

        const hasChinese = chineseRegex.test(text);
        const hasJapanese = japaneseRegex.test(text);
        const hasKorean = koreanRegex.test(text);

        if (hasChinese) {
            return 'zh';
        } else if (hasJapanese) {
            return 'ja';
        } else if (hasKorean) {
            return 'ko';
        } else {
            // 检查常见拉丁字母语言
            const englishWords = /\b(the|and|for|with|that|this)\b/i.test(text);
            const spanishWords = /\b(el|la|los|las|y|o)\b/i.test(text);
            const frenchWords = /\b(le|la|les|et|ou|de)\b/i.test(text);
            const germanWords = /\b(der|die|das|und|oder)\b/i.test(text);

            if (englishWords) return 'en';
            if (spanishWords) return 'es';
            if (frenchWords) return 'fr';
            if (germanWords) return 'de';

            return 'en'; // 默认英语
        }
    }

    /**
     * 查找句子边界
     */
    findSentenceBoundary(text, language, maxLookahead) {
        const delimiters = this.getSentenceDelimiters(language);
        let boundary = -1;

        for (const delimiter of delimiters) {
            const index = text.indexOf(delimiter, maxLookahead - 50); // 在最大块大小附近查找
            if (index > boundary && index < maxLookahead + 100) {
                boundary = index + delimiter.length;
            }
        }

        // 如果找不到合适的边界，返回最大块大小
        return boundary > 0 ? boundary : maxLookahead;
    }

    /**
     * 调整到单词边界（英文）
     */
    adjustToWordBoundary(text, start, proposedEnd) {
        if (proposedEnd >= text.length) return proposedEnd;

        // 查找最近的空格或标点
        let end = proposedEnd;
        while (end < text.length && !/\s|[.,!?;:]/.test(text.charAt(end))) {
            end--;
            if (end <= start) {
                // 没有找到边界，使用原始位置
                return proposedEnd;
            }
        }

        // 如果找到边界，确保块不会太小
        if (end - start < this.config.minChunkSize) {
            // 块太小，尝试向后扩展
            while (end < text.length && end - start < this.config.minChunkSize) {
                end++;
            }
        }

        return end;
    }

    /**
     * 获取重叠文本
     */
    getOverlapText(text, overlapSize) {
        if (!text || text.length <= overlapSize) {
            return text;
        }

        // 尝试在句子边界处截取
        const overlapStart = text.length - overlapSize;
        let overlapText = text.substring(overlapStart);

        // 查找重叠文本中的第一个句子结束符
        const sentenceDelimiters = this.sentenceDelimiters.universal;
        for (const delimiter of sentenceDelimiters) {
            const delimiterIndex = overlapText.indexOf(delimiter);
            if (delimiterIndex > 0) {
                overlapText = overlapText.substring(delimiterIndex + delimiter.length).trim();
                break;
            }
        }

        return overlapText;
    }

    /**
     * 合并过小的块
     */
    mergeSmallSegments(segments, config) {
        if (segments.length <= 1) return segments;

        const mergedSegments = [];
        let currentSegment = segments[0];

        for (let i = 1; i < segments.length; i++) {
            const segment = segments[i];

            // 如果当前块很小，或者合并后仍小于最大块大小，则合并
            if (currentSegment.length < config.minChunkSize ||
                (currentSegment.length + segment.length + 1) <= config.maxChunkSize) {

                currentSegment = currentSegment + ' ' + segment;
            } else {
                mergedSegments.push(currentSegment);
                currentSegment = segment;
            }
        }

        // 添加最后一个块
        if (currentSegment.length > 0) {
            mergedSegments.push(currentSegment);
        }

        return mergedSegments;
    }

    /**
     * 转义正则表达式特殊字符
     */
    escapeRegExp(string) {
        return string.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    }

    /**
     * 获取配置
     */
    getConfig() {
        return { ...this.config };
    }

    /**
     * 更新配置
     */
    updateConfig(newConfig) {
        this.config = { ...this.config, ...newConfig };
        return this.config;
    }
}

// 创建单例实例
const textChunker = new TextChunker();

// 导出函数
module.exports = {
    segmentText: textChunker.segmentText.bind(textChunker),
    extractSentences: textChunker.extractSentences.bind(textChunker),
    extractParagraphs: textChunker.extractParagraphs.bind(textChunker),
    detectLanguage: textChunker.detectLanguage.bind(textChunker),
    getConfig: textChunker.getConfig.bind(textChunker),
    updateConfig: textChunker.updateConfig.bind(textChunker),
    TextChunker // 导出类
};