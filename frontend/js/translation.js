/* 专业英汉翻译器 - 翻译核心逻辑 */
/* 负责语言检测、文本处理、错误检查等功能 */

/**
 * 语言检测模块
 * 使用正则表达式和启发式规则检测中英文
 */
const LanguageDetector = {
    /**
     * 检测文本语言
     * @param {string} text - 要检测的文本
     * @returns {string} 'zh' 或 'en'
     */
    detect(text) {
        if (!text || text.trim().length === 0) {
            return 'auto';
        }

        const cleanedText = this.cleanText(text);

        // 使用正则表达式检测中文字符
        const chineseRegex = /[\u4e00-\u9fff\u3400-\u4dbf\uf900-\ufaff]/g;
        const chineseMatches = cleanedText.match(chineseRegex);
        const chineseCount = chineseMatches ? chineseMatches.length : 0;

        // 计算中文字符比例
        const chineseRatio = chineseCount / cleanedText.length;

        // 启发式规则：
        // 1. 如果中文字符比例超过30%，判断为中文
        // 2. 如果包含中文字符且英文单词很少，判断为中文
        // 3. 否则判断为英文

        if (chineseRatio > 0.3) {
            return 'zh';
        }

        // 检查是否有明显的中文标点或词汇模式
        const chinesePunctuation = /[，。？！；："「」『』（）《》【】]/g;
        const hasChinesePunctuation = chinesePunctuation.test(cleanedText);

        // 检查英文单词数量
        const englishWords = cleanedText.match(/\b[a-zA-Z]{2,}\b/g) || [];
        const englishWordCount = englishWords.length;

        if (chineseCount > 0 && hasChinesePunctuation && englishWordCount < chineseCount / 2) {
            return 'zh';
        }

        // 默认返回英文
        return 'en';
    },

    /**
     * 获取语言名称
     * @param {string} langCode - 语言代码
     * @returns {string} 语言名称
     */
    getLanguageName(langCode) {
        const languages = {
            'zh': '中文',
            'en': '英文',
            'auto': '自动检测'
        };
        return languages[langCode] || '未知语言';
    },

    /**
     * 清理文本（移除多余空格、特殊字符等）
     * @param {string} text - 原始文本
     * @returns {string} 清理后的文本
     */
    cleanText(text) {
        if (!text) return '';

        // 移除多余空格，但保留换行符
        return text
            .replace(/\r\n/g, '\n')           // 统一换行符
            .replace(/\r/g, '\n')             // 处理Mac换行符
            .replace(/\t/g, ' ')              // 制表符转空格
            .replace(/[ \u00A0]+/g, ' ')      // 多个空格合并为一个
            .replace(/^\s+|\s+$/g, '');       // 去除首尾空格
    },

    /**
     * 获取文本统计信息
     * @param {string} text - 文本
     * @returns {Object} 统计信息
     */
    getTextStats(text) {
        const cleaned = this.cleanText(text);

        return {
            characters: cleaned.length,
            words: this.countWords(cleaned),
            lines: this.countLines(cleaned),
            chineseChars: this.countChineseChars(cleaned),
            englishWords: this.countEnglishWords(cleaned)
        };
    },

    /**
     * 计算单词数
     * @param {string} text - 文本
     * @returns {number} 单词数
     */
    countWords(text) {
        // 中文字符按单个词计算，英文按单词计算
        const chineseChars = text.match(/[\u4e00-\u9fff\u3400-\u4dbf\uf900-\ufaff]/g) || [];
        const englishWords = text.match(/\b[a-zA-Z]{2,}\b/g) || [];

        return chineseChars.length + englishWords.length;
    },

    /**
     * 计算行数
     * @param {string} text - 文本
     * @returns {number} 行数
     */
    countLines(text) {
        if (!text) return 0;
        return (text.match(/\n/g) || []).length + 1;
    },

    /**
     * 计算中文字符数
     * @param {string} text - 文本
     * @returns {number} 中文字符数
     */
    countChineseChars(text) {
        const matches = text.match(/[\u4e00-\u9fff\u3400-\u4dbf\uf900-\ufaff]/g);
        return matches ? matches.length : 0;
    },

    /**
     * 计算英文单词数
     * @param {string} text - 文本
     * @returns {number} 英文单词数
     */
    countEnglishWords(text) {
        const matches = text.match(/\b[a-zA-Z]{2,}\b/g);
        return matches ? matches.length : 0;
    },

    /**
     * 判断文本是否主要是中文
     * @param {string} text - 文本
     * @returns {boolean}
     */
    isPrimarilyChinese(text) {
        const stats = this.getTextStats(text);
        return stats.chineseChars > stats.englishWords * 2;
    },

    /**
     * 判断文本是否主要是英文
     * @param {string} text - 文本
     * @returns {boolean}
     */
    isPrimarilyEnglish(text) {
        const stats = this.getTextStats(text);
        return stats.englishWords > stats.chineseChars * 2;
    },

    /**
     * 获取文本语言置信度
     * @param {string} text - 文本
     * @returns {Object} 语言置信度
     */
    getLanguageConfidence(text) {
        const cleaned = this.cleanText(text);
        const chineseRegex = /[\u4e00-\u9fff\u3400-\u4dbf\uf900-\ufaff]/g;
        const chineseMatches = cleaned.match(chineseRegex);
        const chineseCount = chineseMatches ? chineseMatches.length : 0;

        const englishWords = cleaned.match(/\b[a-zA-Z]{2,}\b/g) || [];
        const englishWordCount = englishWords.length;

        // 计算置信度分数
        const totalItems = chineseCount + englishWordCount;

        let zhConfidence = 0;
        let enConfidence = 0;

        if (totalItems > 0) {
            zhConfidence = chineseCount / totalItems;
            enConfidence = englishWordCount / totalItems;
        }

        // 考虑标点符号影响
        const chinesePunctuation = /[，。？！；："「」『』（）《》【】]/g;
        const englishPunctuation = /[.,!?;:"'()\[\]{}]/g;

        const chinesePunctCount = (cleaned.match(chinesePunctuation) || []).length;
        const englishPunctCount = (cleaned.match(englishPunctuation) || []).length;

        const punctTotal = chinesePunctCount + englishPunctCount;

        if (punctTotal > 0) {
            const zhPunctRatio = chinesePunctCount / punctTotal;
            const enPunctRatio = englishPunctCount / punctTotal;

            zhConfidence = (zhConfidence * 0.7) + (zhPunctRatio * 0.3);
            enConfidence = (enConfidence * 0.7) + (enPunctRatio * 0.3);
        }

        return {
            zh: zhConfidence,
            en: enConfidence,
            detected: zhConfidence > enConfidence ? 'zh' : 'en',
            confidence: Math.max(zhConfidence, enConfidence)
        };
    }
};

/**
 * 文本处理模块
 * 负责文本清理、格式化、错误检查等
 */
const TextProcessor = {
    /**
     * 预处理文本（翻译前）
     * @param {string} text - 原始文本
     * @param {string} sourceLang - 源语言
     * @returns {string} 处理后的文本
     */
    preprocess(text, sourceLang) {
        if (!text) return '';

        let processed = text;

        // 1. 基础清理
        processed = this.cleanBasic(processed);

        // 2. 语言特定处理
        if (sourceLang === 'zh') {
            processed = this.processChinese(processed);
        } else if (sourceLang === 'en') {
            processed = this.processEnglish(processed);
        }

        // 3. 错误检查（基础）
        processed = this.checkCommonErrors(processed, sourceLang);

        return processed;
    },

    /**
     * 后处理文本（翻译后）
     * @param {string} text - 翻译结果
     * @param {string} targetLang - 目标语言
     * @param {string} model - 翻译模型
     * @returns {string} 处理后的文本
     */
    postprocess(text, targetLang, model) {
        if (!text) return '';

        let processed = text;

        // 1. 基础清理
        processed = this.cleanBasic(processed);

        // 2. 模型特定处理
        switch(model) {
            case 'literary':
                processed = this.enhanceLiterary(processed, targetLang);
                break;
            case 'business':
                processed = this.enhanceBusiness(processed, targetLang);
                break;
            case 'academic':
                processed = this.enhanceAcademic(processed, targetLang);
                break;
        }

        // 3. 语言特定格式化
        if (targetLang === 'zh') {
            processed = this.formatChinese(processed);
        } else if (targetLang === 'en') {
            processed = this.formatEnglish(processed);
        }

        return processed;
    },

    /**
     * 基础文本清理
     * @param {string} text - 文本
     * @returns {string} 清理后的文本
     */
    cleanBasic(text) {
        return text
            .replace(/\r\n/g, '\n')           // 统一换行符
            .replace(/\r/g, '\n')             // 处理Mac换行符
            .replace(/\t/g, '    ')           // 制表符转4个空格
            .replace(/[ \u00A0]+/g, ' ')      // 多个空格合并为一个
            .replace(/^\s+|\s+$/gm, '')       // 去除每行首尾空格
            .replace(/\n{3,}/g, '\n\n');      // 多个空行合并为两个
    },

    /**
     * 处理中文文本
     * @param {string} text - 中文文本
     * @returns {string} 处理后的文本
     */
    processChinese(text) {
        // 中文特定处理
        return text
            .replace(/([。！？；])([^\n])/g, '$1\n$2')  // 标点后添加换行
            .replace(/，\s*/g, '，')                    // 移除逗号后空格
            .replace(/\.\s*\.\s*\./g, '……')            // 统一省略号
            .replace(/([a-zA-Z])([\u4e00-\u9fff])/g, '$1 $2')  // 中英文间加空格
            .replace(/([\u4e00-\u9fff])([a-zA-Z])/g, '$1 $2'); // 中英文间加空格
    },

    /**
     * 处理英文文本
     * @param {string} text - 英文文本
     * @returns {string} 处理后的文本
     */
    processEnglish(text) {
        // 英文特定处理
        return text
            .replace(/\s+\./g, '.')           // 移除句点前空格
            .replace(/\s+,/g, ',')           // 移除逗号前空格
            .replace(/\.\s*\.\s*\./g, '...')  // 统一省略号
            .replace(/([a-zA-Z])([\u4e00-\u9fff])/g, '$1 $2')  // 中英文间加空格
            .replace(/([\u4e00-\u9fff])([a-zA-Z])/g, '$1 $2'); // 中英文间加空格
    },

    /**
     * 检查常见错误
     * @param {string} text - 文本
     * @param {string} lang - 语言
     * @returns {string} 修正后的文本
     */
    checkCommonErrors(text, lang) {
        let corrected = text;

        // 常见拼写错误（英文）
        if (lang === 'en') {
            const corrections = {
                'teh': 'the',
                'adn': 'and',
                'thier': 'their',
                'seperate': 'separate',
                'definately': 'definitely',
                'occured': 'occurred',
                'recieve': 'receive',
                'wierd': 'weird',
                'alot': 'a lot',
                'neccessary': 'necessary'
            };

            Object.entries(corrections).forEach(([wrong, correct]) => {
                const regex = new RegExp(`\\b${wrong}\\b`, 'gi');
                corrected = corrected.replace(regex, correct);
            });
        }

        // 常见错误（中文）
        if (lang === 'zh') {
            const corrections = {
                '好象': '好像',
                '做车': '坐车',
                '其它': '其他',
                '哪么': '那么',
                '必需': '必须',
                '登陆': '登录',
                '帐号': '账号',
                '部份': '部分',
                '成份': '成分',
                '做为': '作为'
            };

            Object.entries(corrections).forEach(([wrong, correct]) => {
                corrected = corrected.replace(new RegExp(wrong, 'g'), correct);
            });
        }

        return corrected;
    },

    /**
     * 增强文学性表达
     * @param {string} text - 文本
     * @param {string} lang - 语言
     * @returns {string} 增强后的文本
     */
    enhanceLiterary(text, lang) {
        // 这里可以添加更多文学性增强规则
        // 实际实现需要更复杂的NLP处理
        return text;
    },

    /**
     * 增强商务表达
     * @param {string} text - 文本
     * @param {string} lang - 语言
     * @returns {string} 增强后的文本
     */
    enhanceBusiness(text, lang) {
        // 商务表达增强
        let enhanced = text;

        if (lang === 'en') {
            // 使表达更正式
            enhanced = enhanced
                .replace(/\bget\b/gi, 'obtain')
                .replace(/\bbuy\b/gi, 'purchase')
                .replace(/\btell\b/gi, 'inform')
                .replace(/\bstart\b/gi, 'commence')
                .replace(/\bend\b/gi, 'conclude')
                .replace(/\bmake sure\b/gi, 'ensure')
                .replace(/\btry to\b/gi, 'endeavor to')
                .replace(/\bthink\b/gi, 'consider')
                .replace(/\buse\b/gi, 'utilize');
        }

        return enhanced;
    },

    /**
     * 增强学术表达
     * @param {string} text - 文本
     * @param {string} lang - 语言
     * @returns {string} 增强后的文本
     */
    enhanceAcademic(text, lang) {
        // 学术表达增强
        return text;
    },

    /**
     * 格式化中文文本
     * @param {string} text - 文本
     * @returns {string} 格式化后的文本
     */
    formatChinese(text) {
        // 中文标点间距处理
        return text
            .replace(/([。！？；])\s*([^\n])/g, '$1\n$2')  // 句末标点后换行
            .replace(/，\s+/g, '，')                      // 移除逗号后空格
            .replace(/；\s+/g, '；')                      // 移除分号后空格
            .replace(/：\s+/g, '：')                      // 移除冒号后空格
            .replace(/\s+。/g, '。')                      // 移除句号前空格
            .replace(/\s+！/g, '！')                      // 移除感叹号前空格
            .replace(/\s+？/g, '？')                      // 移除问号前空格
            .replace(/([a-zA-Z])([\u4e00-\u9fff])/g, '$1 $2')  // 中英文间加空格
            .replace(/([\u4e00-\u9fff])([a-zA-Z])/g, '$1 $2'); // 中英文间加空格
    },

    /**
     * 格式化英文文本
     * @param {string} text - 文本
     * @returns {string} 格式化后的文本
     */
    formatEnglish(text) {
        // 英文标点间距处理
        return text
            .replace(/\s+\./g, '.')           // 移除句点前空格
            .replace(/\s+,/g, ',')           // 移除逗号前空格
            .replace(/\s+!/g, '!')           // 移除感叹号前空格
            .replace(/\s+\?/g, '?')          // 移除问号前空格
            .replace(/:\s+/g, ': ')          // 冒号后加一个空格
            .replace(/;\s+/g, '; ')          // 分号后加一个空格
            .replace(/([a-zA-Z])([\u4e00-\u9fff])/g, '$1 $2')  // 中英文间加空格
            .replace(/([\u4e00-\u9fff])([a-zA-Z])/g, '$1 $2'); // 中英文间加空格
    },

    /**
     * 分段文本（用于长文本处理）
     * @param {string} text - 文本
     * @param {number} maxSegmentLength - 最大分段长度
     * @returns {string[]} 分段后的文本数组
     */
    segmentText(text, maxSegmentLength = 2000) {
        if (!text || text.length <= maxSegmentLength) {
            return [text];
        }

        const segments = [];
        let currentSegment = '';
        const paragraphs = text.split('\n');

        for (const paragraph of paragraphs) {
            // 如果当前段落加上后超过限制，且当前分段不为空
            if (currentSegment.length + paragraph.length > maxSegmentLength && currentSegment.length > 0) {
                segments.push(currentSegment);
                currentSegment = '';
            }

            // 如果单个段落就超过限制，需要按句子分割
            if (paragraph.length > maxSegmentLength) {
                const sentences = this.splitIntoSentences(paragraph, maxSegmentLength);
                for (const sentence of sentences) {
                    if (currentSegment.length + sentence.length > maxSegmentLength && currentSegment.length > 0) {
                        segments.push(currentSegment);
                        currentSegment = '';
                    }
                    currentSegment += (currentSegment ? '\n' : '') + sentence;
                }
            } else {
                currentSegment += (currentSegment ? '\n' : '') + paragraph;
            }
        }

        // 添加最后一个分段
        if (currentSegment.length > 0) {
            segments.push(currentSegment);
        }

        return segments;
    },

    /**
     * 按句子分割文本
     * @param {string} text - 文本
     * @param {number} maxLength - 最大长度
     * @returns {string[]} 句子数组
     */
    splitIntoSentences(text, maxLength) {
        const sentences = [];
        const sentenceRegex = /[^.!?]+[.!?]+/g;
        const matches = text.match(sentenceRegex) || [text];

        for (const sentence of matches) {
            if (sentence.length > maxLength) {
                // 句子太长，按逗号分割
                const clauses = sentence.split(/[,;]/);
                let currentClause = '';

                for (const clause of clauses) {
                    if (currentClause.length + clause.length > maxLength && currentClause.length > 0) {
                        sentences.push(currentClause.trim());
                        currentClause = '';
                    }
                    currentClause += (currentClause ? ', ' : '') + clause.trim();
                }

                if (currentClause.length > 0) {
                    sentences.push(currentClause.trim());
                }
            } else {
                sentences.push(sentence.trim());
            }
        }

        return sentences;
    }
};

/**
 * 翻译核心模块
 * 整合语言检测和文本处理
 */
const TranslationCore = {
    /**
     * 主翻译函数（接口函数）
     * @param {Object} options - 翻译选项
     * @param {string} options.text - 原文
     * @param {string} options.sourceLang - 源语言 ('auto', 'zh', 'en')
     * @param {string} options.targetLang - 目标语言 ('zh', 'en')
     * @param {string} options.model - 翻译模型
     * @param {string} options.apiKey - API密钥
     * @param {AbortSignal} options.signal - 用于取消请求的信号
     * @returns {Promise<string>} 翻译结果
     */
    async translate(options) {
        const { text, sourceLang, targetLang, model, signal } = options;

        if (!text || text.trim().length === 0) {
            throw new Error('请输入要翻译的文本');
        }

        // 1. 检测语言（如果需要）
        let detectedLang = sourceLang;
        if (sourceLang === 'auto') {
            detectedLang = LanguageDetector.detect(text);
        }

        // 2. 预处理文本
        const preprocessedText = TextProcessor.preprocess(text, detectedLang);

        // 3. 调用翻译API
        const translatedText = await this.callTranslationAPI({
            text: preprocessedText,
            sourceLang: detectedLang,
            targetLang,
            model,
            signal
        });

        // 4. 后处理文本
        const postprocessedText = TextProcessor.postprocess(translatedText, targetLang, model);

        return postprocessedText;
    },

    /**
     * 调用翻译API（模拟函数，实际需要对接真实API）
     * @param {Object} params - API参数
     * @param {AbortSignal} params.signal - 用于取消请求的信号
     * @returns {Promise<string>} 翻译结果
     */
    async callTranslationAPI(params) {
        const { text, sourceLang, targetLang, model, signal } = params;

        // 检查信号是否已经中止
        if (signal && signal.aborted) {
            throw new DOMException('翻译请求已被用户取消', 'AbortError');
        }

        // 检查是否应该使用真实API（如果apiClient可用且不是模拟模式）
        const useRealAPI = window.apiClient &&
                          window.apiClient.config &&
                          window.apiClient.config.mockMode === false;

        if (useRealAPI) {
            try {
                // 调用真实API
                const response = await window.apiClient.translate({
                    text,
                    sourceLang,
                    targetLang,
                    model
                });

                // 验证响应
                if (response && response.success && response.translation) {
                    return response.translation;
                } else {
                    throw new Error(response?.message || 'API返回无效响应');
                }
            } catch (apiError) {
                console.warn('真实API调用失败，回退到模拟翻译:', apiError);
                // 继续使用模拟翻译
            }
        }

        // 模拟API延迟，但支持取消
        const delayWithAbort = (ms, abortSignal) => {
            return new Promise((resolve, reject) => {
                let abortListener = null;

                const cleanup = () => {
                    if (abortSignal && abortListener) {
                        abortSignal.removeEventListener('abort', abortListener);
                    }
                };

                const timeoutId = setTimeout(() => {
                    resolve();
                    cleanup();
                }, ms);

                if (abortSignal) {
                    if (abortSignal.aborted) {
                        clearTimeout(timeoutId);
                        cleanup();
                        reject(new DOMException('翻译请求已被用户取消', 'AbortError'));
                    } else {
                        abortListener = () => {
                            clearTimeout(timeoutId);
                            cleanup();
                            reject(new DOMException('翻译请求已被用户取消', 'AbortError'));
                        };
                        abortSignal.addEventListener('abort', abortListener, { once: true });
                    }
                }
            });
        };

        await delayWithAbort(500, signal);

        // 再次检查信号是否中止（在延迟后）
        if (signal && signal.aborted) {
            throw new DOMException('翻译请求已被用户取消', 'AbortError');
        }

        // 模拟翻译结果
        if (model === 'basic') {
            return this.mockBasicTranslation(text, sourceLang, targetLang);
        } else {
            // 模拟高级翻译
            return this.mockAdvancedTranslation(text, sourceLang, targetLang, model);
        }
    },

    /**
     * 模拟基础翻译
     */
    mockBasicTranslation(text, sourceLang, targetLang) {
        // 简单的词汇替换（仅用于演示）
        if (sourceLang === 'en' && targetLang === 'zh') {
            const translations = {
                'hello': '你好',
                'world': '世界',
                'translation': '翻译',
                'text': '文本',
                'good': '好',
                'morning': '早晨',
                'thank you': '谢谢你',
                'please': '请',
                'sorry': '对不起',
                'yes': '是',
                'no': '不'
            };

            let result = text.toLowerCase();
            Object.entries(translations).forEach(([en, zh]) => {
                const regex = new RegExp(`\\b${en}\\b`, 'gi');
                result = result.replace(regex, zh);
            });

            return result;
        } else if (sourceLang === 'zh' && targetLang === 'en') {
            const translations = {
                '你好': 'hello',
                '世界': 'world',
                '翻译': 'translation',
                '文本': 'text',
                '好': 'good',
                '早晨': 'morning',
                '谢谢': 'thank you',
                '请': 'please',
                '对不起': 'sorry',
                '是': 'yes',
                '不': 'no'
            };

            let result = text;
            Object.entries(translations).forEach(([zh, en]) => {
                result = result.replace(new RegExp(zh, 'g'), en);
            });

            return result;
        }

        return `[模拟翻译] ${sourceLang} → ${targetLang}: ${text.substring(0, 100)}...`;
    },

    /**
     * 模拟高级翻译
     */
    mockAdvancedTranslation(text, sourceLang, targetLang, model) {
        const modelNames = {
            'literary': '文学润色',
            'business': '正式商务',
            'academic': '学术论文'
        };

        const modelName = modelNames[model] || model;

        if (sourceLang === 'en' && targetLang === 'zh') {
            return `[${modelName}模式] 英文 → 中文:\n${text}\n\n（这里是经过润色和优化的中文翻译，实际使用需要连接真实的翻译API）`;
        } else if (sourceLang === 'zh' && targetLang === 'en') {
            return `[${modelName}模式] Chinese → English:\n${text}\n\n(Here is the polished and optimized English translation. Real API connection is required for actual use.)`;
        }

        return `[${modelName}模式] ${sourceLang} → ${targetLang}:\n${text}`;
    },

    /**
     * 批量翻译
     * @param {Array} texts - 文本数组
     * @param {Object} options - 翻译选项
     * @returns {Promise<Array>} 翻译结果数组
     */
    async batchTranslate(texts, options) {
        const results = [];

        for (let i = 0; i < texts.length; i++) {
            try {
                const result = await this.translate({
                    ...options,
                    text: texts[i]
                });
                results.push(result);

                // 更新进度（如果提供了回调）
                if (options.onProgress) {
                    options.onProgress(i + 1, texts.length);
                }
            } catch (error) {
                console.error(`翻译第 ${i + 1} 个文本失败:`, error);
                results.push(`[翻译失败] ${texts[i].substring(0, 50)}...`);
            }
        }

        return results;
    },

    /**
     * 流式翻译（模拟）
     * @param {Object} options - 翻译选项
     * @param {Function} onChunk - 分块回调
     * @returns {Promise<string>} 完整翻译结果
     */
    async streamTranslate(options, onChunk) {
        const { text } = options;

        // 模拟流式输出
        const words = text.split(' ');
        let result = '';

        for (let i = 0; i < words.length; i++) {
            // 模拟处理时间
            await new Promise(resolve => setTimeout(resolve, 50));

            result += (i > 0 ? ' ' : '') + words[i];

            // 调用回调
            if (onChunk) {
                onChunk({
                    chunk: words[i] + (i < words.length - 1 ? ' ' : ''),
                    progress: (i + 1) / words.length,
                    completed: i === words.length - 1
                });
            }
        }

        // 模拟翻译处理
        const translated = await this.translate({ ...options, text: result });

        return translated;
    }
};

// 导出到全局作用域
window.detectLanguage = LanguageDetector.detect.bind(LanguageDetector);
window.getLanguageConfidence = LanguageDetector.getLanguageConfidence.bind(LanguageDetector);
window.getTextStats = LanguageDetector.getTextStats.bind(LanguageDetector);
window.preprocessText = TextProcessor.preprocess.bind(TextProcessor);
window.postprocessText = TextProcessor.postprocess.bind(TextProcessor);
window.segmentText = TextProcessor.segmentText.bind(TextProcessor);
window.translateText = TranslationCore.translate.bind(TranslationCore);
window.batchTranslate = TranslationCore.batchTranslate.bind(TranslationCore);
window.streamTranslate = TranslationCore.streamTranslate.bind(TranslationCore);

// 导出模块（如果需要模块化）
if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
        LanguageDetector,
        TextProcessor,
        TranslationCore
    };
}