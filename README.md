# 专业英汉翻译器 (Professional English-Chinese Translator)

专业级英汉翻译软件，支持文本润色、语法纠错和风格优化。采用纯前端HTML/CSS/JS + Vercel云函数架构。

## 功能特性

- **多模型翻译**: 基础翻译、文学润色、正式商务、学术论文四种模式
- **实时翻译**: 支持流式传输，实时显示翻译进度
- **历史记录**: 自动保存翻译历史，支持搜索和导出
- **API集成**: 支持Baidu Translate、DeepSeek等翻译引擎
- **响应式设计**: 适配桌面、平板和手机设备
- **文本润色**: 自动纠正语法错误，优化表达风格

## 快速开始

-[翻译网页链接](https://translator-app-jet.vercel.app)
### 1. 本地开发

```bash
# 克隆项目
git clone <repository-url>
cd translator-app

# 安装依赖
npm install

# 启动开发服务器
npm run dev
```

访问 http://localhost:3000 查看前端界面。

### 2. 配置API密钥（可选）

创建 `.env` 文件（参考 `.env.example`）：

```bash
# 复制环境变量模板
cp .env.example .env

# 编辑 .env 文件，添加你的API密钥
```

API密钥只能通过环境变量提供：
- 环境变量（后端必需）
- 前端不再提供API密钥输入功能

### 3. 部署到Vercel

```bash
# 安装Vercel CLI
npm install -g vercel

# 登录Vercel
vercel login

# 部署
vercel
```

或通过Vercel网页界面导入Git仓库。

## 项目结构

```
translator-app/
├── frontend/                 # 前端文件
│   ├── index.html           # 主页面
│   ├── css/                 # 样式文件
│   │   ├── style.css        # 核心样式
│   │   └── responsive.css   # 响应式样式
│   └── js/                  # JavaScript文件
│       ├── app.js           # 主应用逻辑
│       ├── translation.js   # 翻译功能
│       ├── api.js           # API通信
│       ├── sidebar.js       # 侧边栏功能
│       ├── history.js       # 历史记录管理
│       └── settings.js      # 设置管理
├── api/                     # 后端API
│   └── translate/           # 翻译API
│       ├── index.js         # 主入口点
│       ├── models.js        # 模型定义
│       ├── openai.js        # DeepSeek集成
│       ├── google.js        # Baidu Translate集成
│       └── chunker.js       # 文本分块工具
├── config/                  # 配置文件
├── package.json             # 项目依赖
├── vercel.json              # Vercel配置
├── .env.example             # 环境变量模板
└── README.md               # 项目文档
```

## API使用

### 翻译请求

```javascript
// POST /api/translate
{
  "text": "Hello, world!",
  "sourceLang": "auto",  // auto, zh, en
  "targetLang": "zh",    // zh, en
  "model": "basic",      // basic, literary, business, academic
  // apiKey参数已移除，API密钥现在通过环境变量配置
  "stream": false        // 是否使用流式传输
}
```

### 响应格式

```javascript
// 成功响应
{
  "success": true,
  "translation": "你好，世界！",
  "sourceLang": "en",
  "targetLang": "zh",
  "model": "basic",
  "processingTime": 120,
  "timestamp": "2026-03-07T10:30:00Z",
  "textLength": 13,
  "translationLength": 6
}

// 错误响应
{
  "success": false,
  "error": {
    "code": 401,
    "message": "API密钥无效",
    "timestamp": "2026-03-07T10:30:00Z"
  }
}
```

## 翻译模型说明

| 模型 | 适用场景 | 推荐API | 最大长度 |
|------|----------|---------|----------|
| **基础翻译** | 日常对话、简单文本 | Baidu Translate | 5000字符 |
| **文学润色** | 文学作品、诗歌散文 | DeepSeek | 2000字符 |
| **正式商务** | 商务文档、合同协议 | DeepSeek | 3000字符 |
| **学术论文** | 学术文献、研究论文 | DeepSeek | 2500字符 |

## 开发指南

### 添加新的翻译服务

1. 在 `api/translate/` 目录下创建新的集成模块
2. 实现 `translate` 方法（支持异步）
3. 在 `models.js` 中注册新的提供者
4. 在 `index.js` 的 `handleTranslation` 中添加对应分支

### 自定义样式

- 修改 `frontend/css/style.css` 调整核心样式
- 修改 `frontend/css/responsive.css` 调整响应式设计
- 使用CSS变量主题化：`--primary-color`, `--secondary-color` 等

### 扩展功能

- **离线支持**: 添加Service Worker缓存
- **多语言界面**: 扩展前端语言支持
- **插件系统**: 允许第三方翻译服务集成
- **团队协作**: 添加用户系统和共享翻译

## 环境变量

| 变量名 | 说明 | 默认值 |
|--------|------|--------|
| `NODE_ENV` | 运行环境 | `development` |
| `BAIDU_APP_ID` | 百度翻译 App ID | 空 |
| `BAIDU_API_KEY` | 百度翻译 API密钥 | 空 |
| `DEEP_SEEK_API_KEY` | DeepSeek API密钥 | 空 |

## 故障排除

### 常见问题

1. **API调用失败**
   - 检查API密钥是否正确
   - 确认API服务是否可用
   - 检查网络连接和防火墙设置

2. **翻译结果不理想**
   - 尝试不同的翻译模型
   - 调整文本格式（分段、标点）
   - 检查源语言检测是否准确

3. **部署问题**
   - 确认Vercel项目配置正确
   - 检查环境变量是否设置
   - 查看Vercel部署日志

### 调试模式

设置 `NODE_ENV=development` 启用调试功能：
- 显示详细错误信息
- 使用模拟API响应
- 记录所有API请求

## 许可证

本项目采用 MIT 许可证 - 查看 [LICENSE](LICENSE) 文件了解详情。

## 贡献指南

欢迎提交Issue和Pull Request！请确保：
- 代码遵循现有风格
- 添加适当的测试
- 更新相关文档

## 联系方式

如有问题或建议，请通过以下方式联系：
- GitHub Issues: [项目仓库](https://github.com/chengannnn/translator-app/issues)
- 电子邮件: chengan09300@gmail.com

---

**专业英汉翻译器 v1.0.0** - 让翻译更专业，让沟通更顺畅