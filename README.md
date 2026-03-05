# ZenBookmarks (禅意书签) 🌿

一款极简、优雅、交互流畅的浏览器书签管理扩展。适配 **Microsoft Edge**、**Google Chrome** 以及所有基于 **Chromium** 内核的浏览器。它摒弃了原生书签繁琐的层级结构，通过创新的 **4 分组分页系统** 与 **精致的微动效**，让整理与访问书签成为一种享受。

![ZenBookmarks UI](https://raw.githubusercontent.com/Shasha11-Qin/zenbookmarks/main/icons/icon128.png)

## ✨ 核心特性

- **🔢 智能分页布局**：每屏固定展示 4 个直观的分组卡片，避免视觉过载，支持丝滑的左右点击/动画切换。
- **🖱️ 书签右键菜单**：新增强大的右键交互，支持将书签一键移动到任何其他分组，操作逻辑极简。
- **🎮 标题拖拽排序**：通过抓取分组标题（Handle），可以像整理手机图标一样轻松改变分组的排列顺序。
- **✏️ 即点即改重命名**：直接点击分组标题即可进入编辑模式，更改实时同步至浏览器原生书签系统。
- **📑 书签跨分组拖拽**：支持将书签在不同卡片间自由拖拉移动，具备灵敏的视觉反馈。
- **🔍 智能搜索定位**：输入关键词时，分页系统会自动切换至全量搜索结果视图，焦点始终保持在中心。
- **📂 “最近使用”集成**：首页自动聚合最近使用的 10 条收藏，方便快速回访最近的工作流。
- **💾 跨设备原生同步**：深度集成 `chrome.bookmarks` API，数据存储于浏览器官方同步服务，支持多端数据一致性。

## 🎨 设计与交互美学

- **Glassmorphism (玻璃拟态)**：采用半透明边框与柔和阴影，营造高级的层次感。
- **物理动效**：分页切换带有惯性滑动手感，元素淡入采用 `fadeInUp` 样式的非线性曲线。
- **Premium Dark Mode**：专为开发者设计的护眼深色主题，采用高质量的背景色调与间距比例。

## 🚀 快速开始 (安装指南)

1. **下载源码**：从 GitHub 克隆仓库或下载 ZIP 包并解压。
2. **开启开发模式**：
    - **Microsoft Edge**: 在地址栏输入 `edge://extensions/`。
    - **Google Chrome**: 在地址栏输入 `chrome://extensions/`。
3. **加载扩展**：点击左上角的“加载已解压的扩展程序” (Load unpacked)。
4. **选择目录**：选中解压后的 `zenbookmarks` 文件夹。
5. **开启沉浸体验**：点击扩展图标，ZenBookmarks 将以全屏标签页形式开启，为您提供最广阔的书签视野。

## 🛠️ 技术基石

- **Core**: Vanilla JavaScript (ES6+, 零框架依赖，确保极致加载速度)
- **UI**: CSS Variables 实现的高动态皮肤系统 + CSS Keyframes 动画库
- **Standards**: Manifest V3 协议 (安全、性能与隐私的最佳实践)
- **API**: Chromium Bookmarks API & Local Storage
- **Layout**: 响应式 CSS Grid & Flexbox 布局

---

*让整理书签成为一种禅修。*  
*Made with ❤️ for a Zen-like web experience.*
