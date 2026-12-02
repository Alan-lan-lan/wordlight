# Wordlight · 单词小站

输入英文单词，查看中文意思、音标、英文释义和例句，并支持美式朗读、慢速跟读、收藏和最近查询。

## 本地启动

在本目录执行 `python -m http.server 5173 --directory dist`，打开 http://localhost:5173 。也可直接打开 dist/index.html。

无构建步骤、无 npm 依赖、无 API 密钥。浏览器需要支持 speechSynthesis，并安装或提供英语语音。

## 数据

12 个常用词使用内置学习词条，无网络也可查询。其他单词通过 Free Dictionary API 查询英文词条，使用 MyMemory 翻译中文释义和例句；机器翻译仅供学习参考。外部服务可能存在限额或网络限制，失败时显示提示，不会生成虚假释义。第三方查词会向这些服务发送查询词及相关释义。

收藏及最近 8 次查询保存在当前浏览器 localStorage，不跨设备同步。
