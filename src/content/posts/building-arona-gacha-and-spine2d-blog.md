---
title: "在纯静态博客里手搓「阿罗娜手绘签字抽卡机」与零重载动态大厅"
summary: "分享把这个博客改造成基沃托斯游乐场的两个前端小把戏：如何让网页切路由时音乐和 Spine2D 永远不断，以及用 Canvas 还原阿罗娜签字出彩光的快乐。"
pubDate: 2026-12-10
category: "前端整活"
tags: ["blue-archive", "gacha", "astro", "canvas"]
font: "round"
featured: true
draft: false
---

静态博客如果只能规规矩矩地看黑白文字，未免太无聊了一点。这次折腾博客时，我给自己定了两个好玩的小目标：**切页面绝不断音乐和动态背景**，以及**在博客里内置一台能亲手画签名的《蔚蓝档案》抽卡模拟器**。

## 把戏一：不让浏览器重载 `<iframe>` 的秘密

浏览器有一条很冷门的 DOM 铁律：**只要一个 `<iframe>` 节点在 DOM 树里被摘下来重新插入（哪怕用了常规的 `transition:persist`），里面的 WebGL 画布就会瞬间灰飞烟灭重新加载**。

解决办法反倒特别优雅——把背景 `<iframe>` 和音乐 `<audio>` 钉死在外层 `<body>` 上，路由跳转时只把中间装文章的 `#blogShell` 盒子原地换掉：

```typescript
document.addEventListener("astro:before-swap", (event) => {
  const currentShell = document.getElementById("blogShell");
  const incomingShell = event.newDocument.getElementById("blogShell");
  if (!currentShell || !incomingShell) return;

  event.swap = () => {
    document.title = event.newDocument.title;
    currentShell.replaceWith(incomingShell);
  };
});
```

## 把戏二：阿罗娜平板手写签字与十连保底状态机

《蔚蓝档案》抽卡最有仪式感的一刻，就是阿罗娜递上什亭之匣平板、信封边缘突然泛起**紫粉彩光**，然后用手指在屏幕上签下名字的瞬间！

在 [💎 模拟抽卡](/gacha/) 页面里，我们直接按原汁原味的概率规则实现了一套前端募集状态机：

$$
P(3\star) = 3.0\%, \quad P(2\star) = 18.5\%, \quad P(1\star) = 78.5\%
$$

```mermaid
flowchart TD
    START["消耗 120 / 1200 青辉石发起募集"] --> ROLL["按概率生成结果 (十连第 10 发保底 ≥ 2★)"]
    ROLL --> CHECK{"本轮是否包含 3★ 彩光？"}
    CHECK -- "出彩了！" --> RAINBOW["什亭之匣绽放紫粉彩光信封"]
    CHECK -- "蓝天白云 / 金光" --> BLUE["标准蓝金光芒信封"]
    RAINBOW --> SIGN["Canvas 手绘签名感应解锁"]
    BLUE --> SIGN
    SIGN --> REVEAL["翻牌揭晓学生卡片 & 累计招募点数 (200 点可井)"]
```

快去 **[💎 模拟抽卡](/gacha/)** 画个鬼画符签名试试看今天几发能出三星吧 (≧▽≦)！
