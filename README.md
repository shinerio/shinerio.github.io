# Shinerio's Blog (Powered by Quartz v4)

基于成熟开源的 Obsidian 静态站点框架 [Quartz v4](https://quartz.jzhao.xyz/) 重建的个人博客（自定义域名：`https://shinerio.site`）。

## 核心特性

1. **私有 Obsidian 仓库自动同步更新**：监听 `shinerio/obsidian` 的 `repository_dispatch` (`notes-updated`) 事件，提交笔记后自动拉取私有仓库并重新构建部署到 GitHub Pages。
2. **黑名单过滤**：在根目录 [`blacklist.json`](./blacklist.json) 中统一声明要排除的文件夹、单文件或 glob 模式（构建与搜索均自动排除）。
3. **全屏浏览 & 演讲者模式**：
   - **专注阅读模式**：点击工具栏书本图标，一键隐藏两侧边栏并加宽正文视野。
   - **全屏演讲者模式**：在文章页点击工具栏演示图标进入全屏模式，支持右侧边缘悬浮目录、画笔批注、文本高亮与右键菜单。
     - `B`：浏览模式
     - `D`：画笔批注模式
     - `H`：文本高亮模式
     - `Ctrl/Cmd + Z`：撤销上一步批注
     - `C`：清空批注
     - `Esc`：退出演讲者模式
4. **全局搜索（标题 + 内容 + 标签）**：基于 FlexSearch + 中文分词，`Ctrl/Cmd + K` 同时搜索标题（优先）、标签与正文；输入 `#标签` 或 `Ctrl/Cmd + Shift + K` 可直接按标签过滤。

## 黑名单配置

编辑 [`blacklist.json`](./blacklist.json)：

- 排除整个目录：以 `/` 结尾，例如 `"Private/"`、`"问题定位/"`
- 排除单个文件：写相对路径，例如 `"notes/secret.md"`
- 排除某类文件：写 glob 表达式，例如 `"*.draft.md"` 或 `"Attachment/**/*.md"`（若 `Attachment/` 中存放了需要展示的本地图片，建议改为 `"Attachment/**/*.md"` 以保留图片资源）

## 自动触发配置（`shinerio/obsidian` 私有仓库）

### 1. 本博客仓库 (`shinerio/shinerio.github.io`)

- 在 `Settings → Secrets and variables → Actions` 中确保已配置 `OBSIDIAN_REPO_TOKEN`（拥有读取 `shinerio/obsidian` 权限的 PAT）。
- 在 `Settings → Pages` 中确保 Source 选择为 **GitHub Actions**。

### 2. 笔记仓库 (`shinerio/obsidian`)

1. 在 `Settings → Secrets and variables → Actions` 中配置 `BLOG_REPO_TOKEN`（拥有触发 `shinerio/shinerio.github.io` 仓库 `repository_dispatch` 权限的 PAT）。
2. 在 `shinerio/obsidian` 中添加 `.github/workflows/trigger-blog.yml`：

```yaml
name: Trigger Blog Deployment

on:
  push:
    branches:
      - main # 若默认分支为 master，请改为 master
    paths:
      - "**/*.md"

jobs:
  trigger:
    runs-on: ubuntu-latest
    steps:
      - name: Trigger blog rebuild
        run: |
          curl -fsSL -X POST \
            -H "Accept: application/vnd.github+json" \
            -H "Authorization: Bearer ${{ secrets.BLOG_REPO_TOKEN }}" \
            https://api.github.com/repos/shinerio/shinerio.github.io/dispatches \
            -d '{"event_type":"notes-updated"}'
```

## 本地预览与构建

```bash
# 安装依赖（需要 Node.js >= 22）
npm ci

# 将笔记目录放到 content/ 或使用 -d 指定本地 Obsidian 仓库路径进行预览
npx quartz build --serve -d /path/to/your/obsidian

# 仅构建静态站点到 public/
npx quartz build -d /path/to/your/obsidian
```
