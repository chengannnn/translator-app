/* 专业英汉翻译器 - 设置管理模块 */
/* 负责用户设置、API密钥的安全存储和管理 */

/**
 * 加密工具类
 * 提供简单的加密/解密功能（客户端加密，不保证绝对安全，但比明文存储好）
 */
class EncryptionHelper {
    constructor() {
        this.storageKey = 'translator_encryption_key';
        this.algorithm = 'AES-GCM';
        this.key = null;
    }

    /**
     * 初始化加密密钥
     */
    async init() {
        try {
            // 尝试从本地存储加载密钥
            const savedKey = localStorage.getItem(this.storageKey);
            if (savedKey) {
                this.key = await this.importKey(savedKey);
            } else {
                // 生成新密钥
                this.key = await this.generateKey();
                const exportedKey = await this.exportKey(this.key);
                localStorage.setItem(this.storageKey, exportedKey);
            }
        } catch (error) {
            console.error('初始化加密密钥失败:', error);
            // 使用一个简单的后备方案
            this.key = 'fallback_key_' + window.location.origin;
        }
    }

    /**
     * 生成加密密钥
     */
    async generateKey() {
        try {
            return await crypto.subtle.generateKey(
                {
                    name: this.algorithm,
                    length: 256
                },
                true,
                ['encrypt', 'decrypt']
            );
        } catch (error) {
            console.warn('无法生成加密密钥，使用简单混淆:', error);
            return null;
        }
    }

    /**
     * 导出密钥
     */
    async exportKey(key) {
        try {
            const exported = await crypto.subtle.exportKey('jwk', key);
            return JSON.stringify(exported);
        } catch (error) {
            console.error('导出密钥失败:', error);
            return JSON.stringify({ error: 'export_failed' });
        }
    }

    /**
     * 导入密钥
     */
    async importKey(keyString) {
        try {
            const keyData = JSON.parse(keyString);
            return await crypto.subtle.importKey(
                'jwk',
                keyData,
                {
                    name: this.algorithm,
                    length: 256
                },
                true,
                ['encrypt', 'decrypt']
            );
        } catch (error) {
            console.error('导入密钥失败:', error);
            return null;
        }
    }

    /**
     * 加密文本
     */
    async encrypt(text) {
        if (!text || typeof text !== 'string') {
            return text;
        }

        // 如果没有加密支持，使用简单混淆
        if (!this.key || !crypto.subtle) {
            return this.simpleObfuscate(text);
        }

        try {
            const iv = crypto.getRandomValues(new Uint8Array(12));
            const encoder = new TextEncoder();
            const data = encoder.encode(text);

            const encrypted = await crypto.subtle.encrypt(
                {
                    name: this.algorithm,
                    iv: iv
                },
                this.key,
                data
            );

            // 组合IV和加密数据
            const combined = new Uint8Array(iv.length + encrypted.byteLength);
            combined.set(iv);
            combined.set(new Uint8Array(encrypted), iv.length);

            return btoa(String.fromCharCode.apply(null, combined));
        } catch (error) {
            console.error('加密失败，使用简单混淆:', error);
            return this.simpleObfuscate(text);
        }
    }

    /**
     * 解密文本
     */
    async decrypt(encryptedText) {
        if (!encryptedText || typeof encryptedText !== 'string') {
            return encryptedText;
        }

        // 如果是简单混淆的文本
        if (encryptedText.startsWith('obs:')) {
            return this.simpleDeobfuscate(encryptedText);
        }

        // 如果没有加密支持，尝试作为简单混淆处理
        if (!this.key || !crypto.subtle) {
            return this.simpleDeobfuscate(encryptedText);
        }

        try {
            const combined = new Uint8Array(
                atob(encryptedText).split('').map(char => char.charCodeAt(0))
            );

            const iv = combined.slice(0, 12);
            const encryptedData = combined.slice(12);

            const decrypted = await crypto.subtle.decrypt(
                {
                    name: this.algorithm,
                    iv: iv
                },
                this.key,
                encryptedData
            );

            const decoder = new TextDecoder();
            return decoder.decode(decrypted);
        } catch (error) {
            console.error('解密失败，尝试简单去混淆:', error);

            // 尝试作为简单混淆的文本处理
            try {
                return this.simpleDeobfuscate(encryptedText);
            } catch {
                throw new Error('解密失败');
            }
        }
    }

    /**
     * 简单文本混淆（不安全的备选方案）
     */
    simpleObfuscate(text) {
        // 这是一个非常简单的混淆，仅用于基本保护
        const prefix = 'obs:';
        let obfuscated = '';

        for (let i = 0; i < text.length; i++) {
            const charCode = text.charCodeAt(i);
            // 简单的变换：字符码 + 1，然后转为16进制
            obfuscated += (charCode + 1).toString(16).padStart(4, '0');
        }

        return prefix + obfuscated;
    }

    /**
     * 简单文本去混淆
     */
    simpleDeobfuscate(obfuscatedText) {
        if (!obfuscatedText.startsWith('obs:')) {
            throw new Error('不是有效的混淆文本');
        }

        const hexString = obfuscatedText.substring(4);
        let text = '';

        for (let i = 0; i < hexString.length; i += 4) {
            const hex = hexString.substr(i, 4);
            const charCode = parseInt(hex, 16) - 1;
            text += String.fromCharCode(charCode);
        }

        return text;
    }

    /**
     * 清理所有加密数据
     */
    clear() {
        localStorage.removeItem(this.storageKey);
        this.key = null;
    }
}

/**
 * 设置管理类
 */
class SettingsManager {
    constructor() {
        this.storageKey = 'translator_settings';
        this.encryption = new EncryptionHelper();
        this.defaultSettings = this.getDefaultSettings();
        this.settings = { ...this.defaultSettings };

        this.init();
    }

    /**
     * 初始化设置管理器
     */
    async init() {
        await this.encryption.init();
        this.load();
    }

    /**
     * 获取默认设置
     */
    getDefaultSettings() {
        return {
            // 翻译设置
            translation: {
                defaultModel: 'literary',
                defaultSourceLang: 'auto',
                defaultTargetLang: 'zh',
                autoDetectLanguage: true,
                autoTranslate: true,
                autoCopyResult: false,
                preserveFormatting: true,
                showDiffView: true
            },

            // 界面设置
            ui: {
                theme: 'light',
                language: 'zh-CN',
                fontSize: 'normal',
                sidebarCollapsed: false,
                showCharacterCount: true,
                showTranslationProgress: true,
                animationEnabled: true
            },

            // API设置
            api: {
                endpoints: {
                    translate: '/api/translate',
                    test: '/api/test',
                    health: '/api/health'
                },
                timeout: 30000,
                retryCount: 2,
                useStreaming: true
            },

            // 隐私设置
            privacy: {
                saveHistory: true,
                maxHistoryItems: 50,
                autoClearHistoryDays: 30,
                encryptApiKeys: true,
                allowAnalytics: false
            },

            // 高级设置
            advanced: {
                chunkSize: 2000,
                maxConcurrentRequests: 3,
                cacheEnabled: true,
                cacheDuration: 3600000, // 1小时
                offlineMode: false
            },

            // API密钥（加密存储）
            apiKeys: {},

            // 最后更新时间
            lastUpdated: null,

            // 版本
            version: '1.0.0'
        };
    }

    /**
     * 加载设置
     */
    async load() {
        try {
            const saved = localStorage.getItem(this.storageKey);
            if (saved) {
                const parsed = JSON.parse(saved);

                // 合并保存的设置，保留默认值
                this.settings = this.deepMerge(this.defaultSettings, parsed);

                // 解密API密钥
                if (this.settings.apiKeys && this.settings.privacy.encryptApiKeys) {
                    await this.decryptApiKeys();
                }

                // 验证设置
                this.validateSettings();

                console.log('设置已加载');
            }
        } catch (error) {
            console.error('加载设置失败:', error);
            // 使用默认设置
            this.settings = { ...this.defaultSettings };
        }
    }

    /**
     * 保存设置
     */
    async save() {
        try {
            // 加密API密钥
            if (this.settings.apiKeys && this.settings.privacy.encryptApiKeys) {
                await this.encryptApiKeys();
            }

            // 更新最后修改时间
            this.settings.lastUpdated = new Date().toISOString();

            localStorage.setItem(this.storageKey, JSON.stringify(this.settings));

            // 解密API密钥以便后续使用
            if (this.settings.apiKeys && this.settings.privacy.encryptApiKeys) {
                await this.decryptApiKeys();
            }

            console.log('设置已保存');
            return true;
        } catch (error) {
            console.error('保存设置失败:', error);
            return false;
        }
    }

    /**
     * 加密API密钥
     */
    async encryptApiKeys() {
        if (!this.settings.apiKeys) return;

        const keys = this.settings.apiKeys;
        const encryptedKeys = {};

        for (const [provider, keyData] of Object.entries(keys)) {
            if (keyData && keyData.key) {
                encryptedKeys[provider] = {
                    ...keyData,
                    key: await this.encryption.encrypt(keyData.key),
                    encrypted: true
                };
            } else {
                encryptedKeys[provider] = keyData;
            }
        }

        this.settings.apiKeys = encryptedKeys;
    }

    /**
     * 解密API密钥
     */
    async decryptApiKeys() {
        if (!this.settings.apiKeys) return;

        const keys = this.settings.apiKeys;
        const decryptedKeys = {};

        for (const [provider, keyData] of Object.entries(keys)) {
            if (keyData && keyData.key && keyData.encrypted) {
                try {
                    decryptedKeys[provider] = {
                        ...keyData,
                        key: await this.encryption.decrypt(keyData.key),
                        encrypted: false
                    };
                } catch (error) {
                    console.error(`解密 ${provider} API密钥失败:`, error);
                    decryptedKeys[provider] = keyData;
                }
            } else {
                decryptedKeys[provider] = keyData;
            }
        }

        this.settings.apiKeys = decryptedKeys;
    }

    /**
     * 获取所有设置
     */
    getAll() {
        return { ...this.settings };
    }

    /**
     * 获取特定设置
     */
    get(keyPath, defaultValue = null) {
        const keys = keyPath.split('.');
        let value = this.settings;

        for (const key of keys) {
            if (value && typeof value === 'object' && key in value) {
                value = value[key];
            } else {
                return defaultValue;
            }
        }

        return value !== undefined ? value : defaultValue;
    }

    /**
     * 更新设置
     */
    set(keyPath, value) {
        const keys = keyPath.split('.');
        let obj = this.settings;

        for (let i = 0; i < keys.length - 1; i++) {
            const key = keys[i];
            if (!(key in obj) || typeof obj[key] !== 'object') {
                obj[key] = {};
            }
            obj = obj[key];
        }

        const lastKey = keys[keys.length - 1];
        obj[lastKey] = value;

        // 自动保存
        this.save();
    }

    /**
     * 更新多个设置
     */
    update(updates) {
        for (const [keyPath, value] of Object.entries(updates)) {
            this.set(keyPath, value);
        }
    }

    /**
     * 保存API密钥
     */
    async saveApiKey(provider, apiKey, name = 'default', isDefault = true) {
        if (!this.settings.apiKeys) {
            this.settings.apiKeys = {};
        }

        this.settings.apiKeys[provider] = {
            key: apiKey,
            name: name,
            isDefault: isDefault,
            lastUsed: new Date().toISOString(),
            encrypted: false
        };

        await this.save();
    }

    /**
     * 获取API密钥
     */
    getApiKey(provider) {
        const keyData = this.settings.apiKeys?.[provider];
        if (!keyData || !keyData.key) {
            return null;
        }

        // 更新最后使用时间
        keyData.lastUsed = new Date().toISOString();
        this.save();

        return keyData.key;
    }

    /**
     * 获取所有API密钥
     */
    getAllApiKeys() {
        return { ...(this.settings.apiKeys || {}) };
    }

    /**
     * 删除API密钥
     */
    deleteApiKey(provider) {
        if (this.settings.apiKeys && this.settings.apiKeys[provider]) {
            delete this.settings.apiKeys[provider];
            this.save();
            return true;
        }
        return false;
    }

    /**
     * 获取默认API密钥
     */
    getDefaultApiKey() {
        const apiKeys = this.settings.apiKeys || {};
        for (const [provider, keyData] of Object.entries(apiKeys)) {
            if (keyData.isDefault) {
                return { provider, key: keyData.key };
            }
        }

        // 如果没有默认密钥，返回第一个
        const providers = Object.keys(apiKeys);
        if (providers.length > 0) {
            const firstProvider = providers[0];
            return { provider: firstProvider, key: apiKeys[firstProvider].key };
        }

        return null;
    }

    /**
     * 设置默认API密钥
     */
    setDefaultApiKey(provider) {
        if (!this.settings.apiKeys || !this.settings.apiKeys[provider]) {
            return false;
        }

        // 清除所有默认标记
        for (const keyData of Object.values(this.settings.apiKeys)) {
            keyData.isDefault = false;
        }

        // 设置新的默认
        this.settings.apiKeys[provider].isDefault = true;
        this.save();

        return true;
    }

    /**
     * 重置为默认设置
     */
    reset() {
        this.settings = { ...this.defaultSettings };
        this.save();
        return true;
    }

    /**
     * 导出设置
     */
    export() {
        const exportData = {
            settings: this.settings,
            exportDate: new Date().toISOString(),
            version: this.settings.version
        };

        // 不导出加密的API密钥
        if (exportData.settings.apiKeys) {
            exportData.settings.apiKeys = {};
            for (const [provider, keyData] of Object.entries(this.settings.apiKeys)) {
                exportData.settings.apiKeys[provider] = {
                    ...keyData,
                    key: keyData.encrypted ? '[加密]' : '[已隐藏]',
                    encrypted: false
                };
            }
        }

        return JSON.stringify(exportData, null, 2);
    }

    /**
     * 导入设置
     */
    async import(importData, merge = true) {
        try {
            const parsed = JSON.parse(importData);

            if (!parsed.settings) {
                throw new Error('导入的数据格式不正确');
            }

            if (merge) {
                // 合并设置
                this.settings = this.deepMerge(this.settings, parsed.settings);
            } else {
                // 替换设置
                this.settings = this.deepMerge(this.defaultSettings, parsed.settings);
            }

            // 验证设置
            this.validateSettings();

            await this.save();
            return true;
        } catch (error) {
            console.error('导入设置失败:', error);
            throw new Error(`导入失败: ${error.message}`);
        }
    }

    /**
     * 验证设置
     */
    validateSettings() {
        // 验证必要字段
        const requiredPaths = [
            'translation.defaultModel',
            'translation.defaultTargetLang',
            'ui.theme',
            'privacy.maxHistoryItems'
        ];

        for (const path of requiredPaths) {
            if (this.get(path) === undefined) {
                this.set(path, this.getDefaultSettings()[path]);
            }
        }

        // 确保最大值在合理范围内
        const maxHistoryItems = this.get('privacy.maxHistoryItems');
        if (maxHistoryItems < 10 || maxHistoryItems > 1000) {
            this.set('privacy.maxHistoryItems', 50);
        }

        // 确保超时时间合理
        const timeout = this.get('api.timeout');
        if (timeout < 1000 || timeout > 120000) {
            this.set('api.timeout', 30000);
        }
    }

    /**
     * 深合并对象
     */
    deepMerge(target, source) {
        const output = { ...target };

        if (this.isObject(target) && this.isObject(source)) {
            for (const key in source) {
                if (this.isObject(source[key])) {
                    if (!(key in target)) {
                        output[key] = source[key];
                    } else {
                        output[key] = this.deepMerge(target[key], source[key]);
                    }
                } else {
                    output[key] = source[key];
                }
            }
        }

        return output;
    }

    /**
     * 检查是否为对象
     */
    isObject(item) {
        return item && typeof item === 'object' && !Array.isArray(item);
    }

    /**
     * 清除所有设置
     */
    clear() {
        localStorage.removeItem(this.storageKey);
        this.settings = { ...this.defaultSettings };
        this.encryption.clear();
        return true;
    }

    /**
     * 获取设置统计信息
     */
    getStats() {
        const apiKeyCount = this.settings.apiKeys
            ? Object.keys(this.settings.apiKeys).length
            : 0;

        const encryptedKeyCount = this.settings.apiKeys
            ? Object.values(this.settings.apiKeys).filter(k => k.encrypted).length
            : 0;

        return {
            totalSettings: this.countKeys(this.settings),
            apiKeyCount,
            encryptedKeyCount,
            lastUpdated: this.settings.lastUpdated,
            version: this.settings.version
        };
    }

    /**
     * 计算对象键的数量
     */
    countKeys(obj, count = 0) {
        for (const key in obj) {
            count++;
            if (this.isObject(obj[key])) {
                count += this.countKeys(obj[key]);
            }
        }
        return count;
    }
}

// 创建全局设置管理器实例
let settingsManagerInstance = null;

// 初始化设置管理器
async function initSettingsManager() {
    if (!settingsManagerInstance) {
        settingsManagerInstance = new SettingsManager();
        await settingsManagerInstance.init();
    }
    return settingsManagerInstance;
}

// 获取设置管理器实例
function getSettingsManager() {
    if (!settingsManagerInstance) {
        settingsManagerInstance = new SettingsManager();
    }
    return settingsManagerInstance;
}

// 导出到全局作用域
window.SettingsManager = SettingsManager;
window.EncryptionHelper = EncryptionHelper;
window.initSettingsManager = initSettingsManager;
window.getSettingsManager = getSettingsManager;
window.settingsManager = getSettingsManager();

// 初始化设置管理器
document.addEventListener('DOMContentLoaded', async () => {
    try {
        await initSettingsManager();
        console.log('设置管理器已初始化');
    } catch (error) {
        console.error('初始化设置管理器失败:', error);
    }
});

// 导出模块（如果需要模块化）
if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
        SettingsManager,
        EncryptionHelper,
        initSettingsManager,
        getSettingsManager
    };
}