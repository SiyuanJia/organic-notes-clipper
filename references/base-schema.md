# Base Schema

Organic Notes syncs one article per Base record.

Field order:

1. 标题
2. Highlight笔记
3. 文章分类
4. 全文摘要
5. 深度洞察
6. 原文链接
7. 来源平台
8. 抓取时间
9. 文章日期
10. 封面图
11. 摘录笔记(md版)
12. 原文附件
13. 本地文章 ID
14. 同步时间

Default article categories:

```txt
AI 技术、Agent、工程实践、产品设计、工具效率、商业观察、行业动态、博客长文、观点思考、其他
```

Default source platforms:

```txt
微信公众号、知乎、小红书、官网、个人博客、其他
```

`文章分类` is a multi-select field. `来源平台` is a single-select field. `原文附件` must be an attachment field.
