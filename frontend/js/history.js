/* 专业英汉翻译器 - 翻译历史管理模块 */
/* 负责翻译历史的存储、检索和管理 */

/**
 * 历史记录管理类
 */
class HistoryManager {
    constructor() {
        this.storageKey = 'translator_history';
        this.maxItems = 50; // 最大历史记录数
        this.history = [];

        this.load();
    }

    /**
     * 加载历史记录
     */
    load() {
        try {
            const saved = localStorage.getItem(this.storageKey);
            if (saved) {
                this.history = JSON.parse(saved);

                // 验证数据格式
                this.history = this.history.filter(item =>
                    item &&
                    typeof item === 'object' &&
                    item.id &&
                    item.timestamp &&
                    item.sourceText !== undefined
                );
            }
        } catch (error) {
            console.error('加载历史记录失败:', error);
            this.history = [];
        }
    }

    /**
     * 保存历史记录
     */
    save() {
        try {
            localStorage.setItem(this.storageKey, JSON.stringify(this.history));
        } catch (error) {
            console.error('保存历史记录失败:', error);

            // 如果存储失败，尝试清理过期的记录
            if (error.name === 'QuotaExceededError') {
                this.trimTo(this.maxItems / 2);
                this.save();
            }
        }
    }

    /**
     * 添加历史记录
     * @param {Object} record - 翻译记录
     * @returns {Object} 添加的记录
     */
    add(record) {
        if (!record || !record.sourceText || !record.translation) {
            console.error('无效的历史记录:', record);
            return null;
        }

        const historyItem = {
            id: this.generateId(),
            timestamp: new Date().toISOString(),
            sourceText: record.sourceText,
            translation: record.translation,
            sourceLang: record.sourceLang || 'auto',
            targetLang: record.targetLang || 'zh',
            model: record.model || 'basic',
            charCount: record.sourceText.length,
            favorite: false
        };

        // 添加到开头
        this.history.unshift(historyItem);

        // 限制记录数量
        if (this.history.length > this.maxItems) {
            this.history = this.history.slice(0, this.maxItems);
        }

        this.save();
        return historyItem;
    }

    /**
     * 获取所有历史记录
     * @returns {Array} 历史记录数组
     */
    getAll() {
        return [...this.history];
    }

    /**
     * 获取分页历史记录
     * @param {number} page - 页码（从1开始）
     * @param {number} pageSize - 每页大小
     * @returns {Object} 分页结果
     */
    getPaginated(page = 1, pageSize = 10) {
        const startIndex = (page - 1) * pageSize;
        const endIndex = startIndex + pageSize;
        const items = this.history.slice(startIndex, endIndex);

        return {
            items,
            page,
            pageSize,
            total: this.history.length,
            totalPages: Math.ceil(this.history.length / pageSize),
            hasNext: endIndex < this.history.length,
            hasPrev: page > 1
        };
    }

    /**
     * 搜索历史记录
     * @param {string} query - 搜索关键词
     * @param {string} field - 搜索字段 ('all', 'source', 'translation')
     * @returns {Array} 搜索结果
     */
    search(query, field = 'all') {
        if (!query || query.trim().length === 0) {
            return [...this.history];
        }

        const searchTerm = query.toLowerCase().trim();

        return this.history.filter(item => {
            switch (field) {
                case 'source':
                    return item.sourceText.toLowerCase().includes(searchTerm);
                case 'translation':
                    return item.translation.toLowerCase().includes(searchTerm);
                case 'all':
                default:
                    return item.sourceText.toLowerCase().includes(searchTerm) ||
                           item.translation.toLowerCase().includes(searchTerm);
            }
        });
    }

    /**
     * 按模型筛选历史记录
     * @param {string} model - 模型名称
     * @returns {Array} 筛选结果
     */
    filterByModel(model) {
        if (!model || model === 'all') {
            return [...this.history];
        }

        return this.history.filter(item => item.model === model);
    }

    /**
     * 按语言方向筛选历史记录
     * @param {string} sourceLang - 源语言
     * @param {string} targetLang - 目标语言
     * @returns {Array} 筛选结果
     */
    filterByLanguage(sourceLang, targetLang) {
        return this.history.filter(item =>
            (!sourceLang || item.sourceLang === sourceLang) &&
            (!targetLang || item.targetLang === targetLang)
        );
    }

    /**
     * 按时间范围筛选历史记录
     * @param {Date} startDate - 开始日期
     * @param {Date} endDate - 结束日期
     * @returns {Array} 筛选结果
     */
    filterByDate(startDate, endDate) {
        return this.history.filter(item => {
            const itemDate = new Date(item.timestamp);
            return (!startDate || itemDate >= startDate) &&
                   (!endDate || itemDate <= endDate);
        });
    }

    /**
     * 获取收藏的历史记录
     * @returns {Array} 收藏的记录
     */
    getFavorites() {
        return this.history.filter(item => item.favorite);
    }

    /**
     * 根据ID获取历史记录
     * @param {string} id - 记录ID
     * @returns {Object|null} 历史记录
     */
    getById(id) {
        return this.history.find(item => item.id === id) || null;
    }

    /**
     * 更新历史记录
     * @param {string} id - 记录ID
     * @param {Object} updates - 更新内容
     * @returns {boolean} 是否更新成功
     */
    update(id, updates) {
        const index = this.history.findIndex(item => item.id === id);
        if (index === -1) return false;

        // 保留原有属性，只更新提供的属性
        this.history[index] = {
            ...this.history[index],
            ...updates,
            id: this.history[index].id, // 防止ID被修改
            timestamp: this.history[index].timestamp // 防止时间戳被修改
        };

        this.save();
        return true;
    }

    /**
     * 切换收藏状态
     * @param {string} id - 记录ID
     * @returns {boolean} 新的收藏状态
     */
    toggleFavorite(id) {
        const record = this.getById(id);
        if (!record) return false;

        const newFavoriteState = !record.favorite;
        this.update(id, { favorite: newFavoriteState });

        return newFavoriteState;
    }

    /**
     * 删除历史记录
     * @param {string} id - 记录ID
     * @returns {boolean} 是否删除成功
     */
    delete(id) {
        const initialLength = this.history.length;
        this.history = this.history.filter(item => item.id !== id);

        if (this.history.length < initialLength) {
            this.save();
            return true;
        }

        return false;
    }

    /**
     * 批量删除历史记录
     * @param {Array} ids - 记录ID数组
     * @returns {number} 删除的记录数量
     */
    deleteMany(ids) {
        const initialLength = this.history.length;
        this.history = this.history.filter(item => !ids.includes(item.id));
        const deletedCount = initialLength - this.history.length;

        if (deletedCount > 0) {
            this.save();
        }

        return deletedCount;
    }

    /**
     * 清空历史记录
     * @returns {number} 删除的记录数量
     */
    clear() {
        const count = this.history.length;
        this.history = [];
        this.save();
        return count;
    }

    /**
     * 清理过期的历史记录
     * @param {number} maxAgeDays - 最大保留天数
     * @returns {number} 删除的记录数量
     */
    cleanup(maxAgeDays = 30) {
        const cutoffDate = new Date();
        cutoffDate.setDate(cutoffDate.getDate() - maxAgeDays);

        const initialLength = this.history.length;
        this.history = this.history.filter(item => {
            const itemDate = new Date(item.timestamp);
            return itemDate >= cutoffDate;
        });

        const deletedCount = initialLength - this.history.length;
        if (deletedCount > 0) {
            this.save();
        }

        return deletedCount;
    }

    /**
     * 导出历史记录
     * @param {string} format - 导出格式 ('json', 'csv', 'txt')
     * @returns {string} 导出的数据
     */
    export(format = 'json') {
        switch (format) {
            case 'csv':
                return this.exportToCSV();
            case 'txt':
                return this.exportToTXT();
            case 'json':
            default:
                return JSON.stringify(this.history, null, 2);
        }
    }

    /**
     * 导出为CSV格式
     * @returns {string} CSV数据
     */
    exportToCSV() {
        if (this.history.length === 0) {
            return '';
        }

        const headers = ['时间戳', '原文', '译文', '源语言', '目标语言', '模型', '字符数', '收藏'];

        const rows = this.history.map(item => [
            item.timestamp,
            `"${item.sourceText.replace(/"/g, '""')}"`,
            `"${item.translation.replace(/"/g, '""')}"`,
            item.sourceLang,
            item.targetLang,
            item.model,
            item.charCount,
            item.favorite ? '是' : '否'
        ]);

        const csvContent = [
            headers.join(','),
            ...rows.map(row => row.join(','))
        ].join('\n');

        return csvContent;
    }

    /**
     * 导出为TXT格式
     * @returns {string} TXT数据
     */
    exportToTXT() {
        return this.history.map(item =>
            `时间: ${item.timestamp}\n` +
            `原文: ${item.sourceText}\n` +
            `译文: ${item.translation}\n` +
            `语言: ${item.sourceLang} → ${item.targetLang}\n` +
            `模型: ${item.model}\n` +
            `字符数: ${item.charCount}\n` +
            `收藏: ${item.favorite ? '是' : '否'}\n` +
            `---\n`
        ).join('\n');
    }

    /**
     * 导入历史记录
     * @param {string} data - 导入的数据
     * @param {string} format - 数据格式
     * @returns {number} 导入的记录数量
     */
    import(data, format = 'json') {
        try {
            let importedData;

            switch (format) {
                case 'csv':
                    importedData = this.parseCSV(data);
                    break;
                case 'txt':
                    importedData = this.parseTXT(data);
                    break;
                case 'json':
                default:
                    importedData = JSON.parse(data);
                    break;
            }

            if (!Array.isArray(importedData)) {
                throw new Error('导入的数据格式不正确');
            }

            // 验证并转换数据
            const validRecords = importedData
                .filter(item => item && item.sourceText && item.translation)
                .map(item => ({
                    id: this.generateId(),
                    timestamp: item.timestamp || new Date().toISOString(),
                    sourceText: item.sourceText,
                    translation: item.translation,
                    sourceLang: item.sourceLang || 'auto',
                    targetLang: item.targetLang || 'zh',
                    model: item.model || 'basic',
                    charCount: item.charCount || item.sourceText.length,
                    favorite: item.favorite || false
                }));

            // 添加到现有历史记录
            this.history = [...validRecords, ...this.history];

            // 限制数量
            if (this.history.length > this.maxItems) {
                this.history = this.history.slice(0, this.maxItems);
            }

            this.save();
            return validRecords.length;

        } catch (error) {
            console.error('导入历史记录失败:', error);
            throw new Error(`导入失败: ${error.message}`);
        }
    }

    /**
     * 解析CSV数据
     * @param {string} csvData - CSV数据
     * @returns {Array} 解析后的数据
     */
    parseCSV(csvData) {
        const lines = csvData.split('\n').filter(line => line.trim());
        if (lines.length < 2) return [];

        const headers = lines[0].split(',').map(h => h.trim());
        const data = [];

        for (let i = 1; i < lines.length; i++) {
            const values = this.parseCSVLine(lines[i]);
            if (values.length !== headers.length) continue;

            const record = {};
            headers.forEach((header, index) => {
                let value = values[index];

                // 移除引号
                if (value.startsWith('"') && value.endsWith('"')) {
                    value = value.substring(1, value.length - 1).replace(/""/g, '"');
                }

                // 转换类型
                if (header === '字符数') {
                    value = parseInt(value, 10) || 0;
                } else if (header === '收藏') {
                    value = value === '是';
                }

                // 映射字段名
                const fieldMap = {
                    '时间戳': 'timestamp',
                    '原文': 'sourceText',
                    '译文': 'translation',
                    '源语言': 'sourceLang',
                    '目标语言': 'targetLang',
                    '模型': 'model',
                    '字符数': 'charCount',
                    '收藏': 'favorite'
                };

                const fieldName = fieldMap[header] || header;
                record[fieldName] = value;
            });

            data.push(record);
        }

        return data;
    }

    /**
     * 解析CSV行
     * @param {string} line - CSV行
     * @returns {Array} 解析后的值
     */
    parseCSVLine(line) {
        const values = [];
        let current = '';
        let inQuotes = false;

        for (let i = 0; i < line.length; i++) {
            const char = line[i];
            const nextChar = line[i + 1];

            if (char === '"') {
                if (inQuotes && nextChar === '"') {
                    current += '"';
                    i++; // 跳过下一个引号
                } else {
                    inQuotes = !inQuotes;
                }
            } else if (char === ',' && !inQuotes) {
                values.push(current);
                current = '';
            } else {
                current += char;
            }
        }

        values.push(current);
        return values;
    }

    /**
     * 解析TXT数据
     * @param {string} txtData - TXT数据
     * @returns {Array} 解析后的数据
     */
    parseTXT(txtData) {
        const records = txtData.split(/\n---\n/).filter(record => record.trim());
        const data = [];

        for (const recordText of records) {
            const lines = recordText.split('\n').filter(line => line.trim());
            const record = {};

            for (const line of lines) {
                const match = line.match(/^([^:]+):\s*(.+)$/);
                if (match) {
                    const [, key, value] = match;

                    const fieldMap = {
                        '时间': 'timestamp',
                        '原文': 'sourceText',
                        '译文': 'translation',
                        '语言': 'language',
                        '模型': 'model',
                        '字符数': 'charCount',
                        '收藏': 'favorite'
                    };

                    const fieldName = fieldMap[key.trim()] || key.trim();

                    if (fieldName === 'language') {
                        const [sourceLang, targetLang] = value.split('→').map(lang => lang.trim());
                        record.sourceLang = sourceLang;
                        record.targetLang = targetLang;
                    } else if (fieldName === 'favorite') {
                        record[fieldName] = value.trim() === '是';
                    } else {
                        record[fieldName] = value.trim();
                    }
                }
            }

            if (record.sourceText && record.translation) {
                data.push(record);
            }
        }

        return data;
    }

    /**
     * 获取统计信息
     * @returns {Object} 统计信息
     */
    getStats() {
        const total = this.history.length;
        const today = new Date().toDateString();
        const todayCount = this.history.filter(item =>
            new Date(item.timestamp).toDateString() === today
        ).length;

        const models = {};
        const languages = {};

        this.history.forEach(item => {
            models[item.model] = (models[item.model] || 0) + 1;

            const langKey = `${item.sourceLang}_${item.targetLang}`;
            languages[langKey] = (languages[langKey] || 0) + 1;
        });

        const totalChars = this.history.reduce((sum, item) => sum + (item.charCount || 0), 0);
        const favoriteCount = this.history.filter(item => item.favorite).length;

        return {
            total,
            todayCount,
            models,
            languages,
            totalChars,
            favoriteCount,
            avgCharsPerRecord: total > 0 ? Math.round(totalChars / total) : 0
        };
    }

    /**
     * 生成唯一ID
     * @returns {string} 唯一ID
     */
    generateId() {
        return 'hist_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
    }

    /**
     * 减少历史记录数量
     * @param {number} maxCount - 最大数量
     */
    trimTo(maxCount) {
        if (this.history.length > maxCount) {
            this.history = this.history.slice(0, maxCount);
            this.save();
        }
    }
}

// 创建全局历史管理器实例
let historyManagerInstance = null;

// 初始化历史管理器
function initHistoryManager() {
    if (!historyManagerInstance) {
        historyManagerInstance = new HistoryManager();
    }
    return historyManagerInstance;
}

// 获取历史管理器实例
function getHistoryManager() {
    if (!historyManagerInstance) {
        historyManagerInstance = new HistoryManager();
    }
    return historyManagerInstance;
}

// 导出到全局作用域
window.HistoryManager = HistoryManager;
window.initHistoryManager = initHistoryManager;
window.getHistoryManager = getHistoryManager;
window.historyManager = getHistoryManager();

// 导出模块（如果需要模块化）
if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
        HistoryManager,
        initHistoryManager,
        getHistoryManager
    };
}