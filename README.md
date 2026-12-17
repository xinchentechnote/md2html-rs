# md2html-rs

Markdown → 微信公众号排版 HTML 的 CLI 工具：主题化、样式全内联、粘贴不丢格式。设计与方案见 [docs/DESIGN.md](docs/DESIGN.md)。

`parse → transform → render` 纯函数渲染管线，6 套主题、全内联 style（无 class/id），单文件静态二进制，无运行时依赖。

## 使用

```bash
cargo install --path .   # 安装命令 md2html

md2html article.md                  # → article.html（预览页，含头卡；页脚默认不追加）
md2html article.md -t moyu --open   # 指定主题并自动打开预览
md2html article.md --footer         # 需要时追加文末一键三连页脚
md2html article.md -w --open        # 监听变更实时重新生成
md2html ui article.md -t deepblue   # 浏览器编辑器：编辑+实时预览+⌘S保存+一键复制
md2html article.md --stdout         # 仅输出正文 HTML 片段（管道友好）
md2html article.md --no-header      # 连头卡也不渲染
md2html --list-themes               # 查看可用主题
```

「复制到公众号」与 `publish` 草稿**自动剔除头卡**（公众号标题走后台标题栏）；一键三连页脚默认不追加，`--footer` 或 frontmatter `footer: true` 开启后视为正文内容一并复制/发布。

浏览器编辑器（`md2html ui`）：左编辑右预览、主题即时切换（记忆在浏览器）、⌘S 保存回原文件、"复制到公众号"一键富文本复制；mermaid 图表在编辑器里同样实时渲染成图（走本地服务 `/api/render`、`/api/mermaid`，与 CLI 产出一致）；服务仅绑定 127.0.0.1，只读写启动时指定的那个文件。

可用主题（6 套）：`moyu` 摸鱼绿 / `redwhite` 红白色系 / `deepblue` 深海蓝（默认）/ `orange` 活力橙 / `grape` 暗夜紫 / `peach` 蜜桃粉。

### Mermaid 图表

````markdown
```mermaid
graph LR
  A[Markdown] --> B{md2html}
  B --> C[公众号排版]
```
````

转换时自动渲染成图片内嵌（data URI，单文件自包含）：`auto` 优先本地 `mmdc`（`npm i -D @mermaid-js/mermaid-cli`；查找顺序 `MD2HTML_MMDC` 环境变量 → `./node_modules/.bin` → `PATH`），基础流程图和 `pie showData` 饼图还可用本地 Graphviz `dot` 离线渲染（`MD2HTML_DOT` 或 `PATH`），最后尝试 mermaid.ink 在线渲染。全部失败时保留主题色代码卡，并在 UI 显示错误原因。`--mermaid off` 关闭。

### 数学公式

行内 `$Q_{rt}=110{,}000$`、块级 `$$ ... $$` 与 ` ```math ` 围栏三种写法都支持（KaTeX 语法；围栏也接受 `latex` / `tex` 别名）：

```markdown
$$ Q_{net}=110{,}000+10{,}000-5{,}000=115{,}000\text{ 股} $$
```

服务端 KaTeX 渲染（QuickJS 后端；Windows MSVC 使用 Duktape，离线可用），预览输出把布局样式全部转成内联 style；点击「复制到公众号」时，单字母公式复制为斜体文字，复杂公式由浏览器绘制成 PNG，避免公众号改写复杂公式布局。公式字体走系统衬线栈，`\text{}` 中文随文章字体；短公式保持可见溢出以兼容 Safari 的上下标定位，长公式与矩阵才启用横向滚动。`--math off` 关闭（公式保持字面输出）。

已知限制：`\Large` 之外的特殊字体（花体/哥特体）与大号定界符因无 KaTeX webfont 会用系统字体近似；`\overrightarrow`、`\overbrace` 等依赖 SVG/伪元素的构造在公众号里可能不显示（预览正常）；行内 `$...$` 里的 `\\` 换行会被 markdown 转义，矩阵类多行公式请用块级 `$$` 或 ` ```math ` 写法。

## 发布到公众号草稿箱（一行命令）

```bash
# 首次配置凭据（公众号后台「设置与开发 → 基本配置」获取，IP 白名单需包含本机出口 IP）
echo '{ "appid": "你的AppID", "secret": "你的AppSecret" }' > ~/.md2html/config.json
# 或环境变量：export MD2HTML_APPID=xxx MD2HTML_SECRET=xxx

md2html publish article.md -t deepblue             # 渲染 → 图片转存 → 写入草稿箱（不群发）
md2html publish article.md --cover ./cover.png     # 指定封面（默认取文内第一张图）
md2html publish article.md --author 歆晨 --digest "摘要"
```

- 正文图片自动转存微信（支持外链 URL、本地相对路径、data URI）；草稿不允许外链图，这是必须步骤；
- 元数据支持 frontmatter：`title / author / digest / cover / theme / date / header / footer`，优先级 CLI 参数 > frontmatter > 自动兜底（标题取 h1/文件名，摘要取首段前 120 字）；
- **草稿正文自动剥离头卡**（与复制按钮一致）；页脚默认不追加，`--footer` 开启后会随草稿发布；
- 需要**已认证**账号（未认证个人订阅号一般没有草稿/素材接口权限，报 48001 就是这个原因）；群发永远手动，在后台完成。

## 开发

```bash
cargo test                      # 单测 + 集成 + 快照 + CLI 冒烟
UPDATE_SNAPSHOTS=1 cargo test   # 结构有意变更后更新快照
cargo build --release           # 单文件二进制 target/release/md2html
```

结构：

| 模块 | 职责 |
|---|---|
| `src/parse.rs` | markdown-rs（remark 的 Rust 移植）→ mdast，GFM 开启 |
| `src/transform.rs` | h1→标题卡、h2 编号、连续图→图集、mermaid 标记、页脚注入 |
| `src/render.rs` | 组件分发表 + 全部块级/行内组件，样式 100% 内联 |
| `src/highlight.rs` | syntect 高亮，按主题 codeTokens 色板构建，逐行 span |
| `src/math.rs` | KaTeX 公式：`$$` 归一、行内切分、katex crate 渲染 + class 样式内联化 |
| `src/themes.rs` | 6 套主题 = 纯色板数据，共享默认字体/圆角/间距/代码配色 |
| `src/preview.rs` | 预览页壳（677px + 复制按钮） |
| `src/mermaid.rs` | mmdc → Graphviz dot（基础流程图/饼图）→ mermaid.ink → 代码卡兜底，data URI 内嵌 |
| `src/ui/` | 本地编辑器服务（tiny_http）+ 内嵌页面/脚本 |
| `src/wechat.rs` `src/publish.rs` `src/config.rs` | 草稿箱发布链路 |
| `src/main.rs` | clap CLI 薄壳 |

技术选型说明：

- **markdown-rs**：wooorm 的 micromark/remark 规范的 Rust 实现，产出标准 mdast；
- **syntect**（regex-fancy 纯 Rust 正则）替代 lowlight/highlight.js：按主题色板动态构建高亮主题，逐行 span 输出，行结构在公众号不丢；
- **katex**：xu-cheng/katex-rs，KaTeX JS（含 mhchem）离线渲染；QuickJS 用于 Unix/Windows GNU，Duktape 用于 Windows MSVC；布局 CSS 按 katex.css 0.16 扁平化为内联 style；
- 高亮配色为 VSCode Dark+ 风格（深色代码卡）。
