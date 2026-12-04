# Daily Words 每日单词

👉 **打开网站 Open the site:** https://skot-chen.github.io/daily-words/

背单词 + 默写的小网站。手机、电脑打开都能用。

## 怎么用（推荐顺序）
1. **Cards 认词**：先看英文，自己想意思，再点「看意思」，然后诚实地选 不认识 / 模糊 / 认识。
2. **Write 默写**：看中文写英文。不会写可以点 💡 提示（首字母）或 📝 例句（句子填空）。
3. **Listen 听写**：听发音写单词。
4. **Print 打印**：打印成 A4 纸，沿虚线把答案折到背面。
5. **📅 Today's review 今日复习**：每天先做这个。学过的词会在 1、2、4、7、15、30 天后自动回来；写错的词当天就会回来。

> 学习进度保存在**你自己的浏览器**里，手机和电脑是分开的。页面底部「⚙ 学习进度」可以导出 / 导入。
>
> ☁ **同步**：连接 GitHub 钥匙后，学习记录（进度、收藏、错词、总结）会自动存到私有仓库 `skot-chen/daily-words-data`，手机和电脑的记录合在一起。钥匙要勾上 daily-words 和 daily-words-data 两个仓库。
>
> 📝 **我的笔记**：认词看完意思后点「📝 写笔记」，可以写自己的造句、备注和「一句话串记」（把几个词串成一句）。
> 勾选「☁ 同步到 GitHub」，笔记会存进仓库的 `notes/notes.json`，换手机、换电脑打开也能看到。
> 每台设备第一次要在页面底部「☁ 笔记同步」粘贴一个 GitHub 钥匙（fine-grained token，只给这个仓库 Contents 读写权限）。

## 每天加新单词
把单词截图（或文字）和这句话发给任何 AI 工具：

```
请按照这个仓库的 AGENTS.md 把这些单词加进去：
https://github.com/skot-chen/daily-words
```

AI 会新建一个 `words/日期.json` 文件。大约 1 分钟后，网站上就会出现新的一组单词。

## For developers / AI
See [AGENTS.md](AGENTS.md). `npm run check` validates + builds, `npm run dev` previews locally. No dependencies.

## 📱 放到手机桌面（像 App 一样用）
- **iPhone（Safari）**：打开网站 → 点下方「分享」按钮 → 「添加到主屏幕」。
- **安卓（Chrome）**：打开网站 → 右上角 ⋮ → 「添加到主屏幕 / 安装应用」。

从桌面图标打开是全屏的，没有网络时也能打开上次看过的单词（进度和笔记都在手机里）。

## ❓ 疑问 → 🤖 AI 解答
练习时点「📝 写笔记」，在「❓ 疑问」里写下想不通的地方。到「📊 总结」页最下面「❓ 我的疑问」，点「📋 复制给 AI 解答」，粘贴给任何 AI。AI 按 AGENTS.md 把答案写进 `answers/answers.json`，约 1 分钟后答案出现在这个词的笔记里。

## 📥 随手记单词
遇到不会的词：在开始页最下面「📥 随手记单词」写下来（可以加备注，比如「我老写成 unlegal」），或者搜索找不到时点「📥 加到随手记」。
下次你截图让 AI 更新单词时，AI 会按 AGENTS.md 自动把随手记的词一起整理进新的一组，加好后随手记里就没了。
想马上加：点「📋 现在就交给 AI」，粘贴给任何 AI。
随手记存在私有仓库 skot-chen/daily-words-data 里：谁都能在网站上记词，但要输入密码才能看到记了什么。
