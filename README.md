# KuaiLeBozi.github.io

个人技术博客与学术主页 —— 聚焦 **VM 系统架构（Virtual Machine System Architecture）**（KVM/QEMU、内存虚拟化、分离式/分层内存、Host-Guest 协同调度），同时完整保留 **《蔚蓝档案》（Blue Archive）** 动态纪念大厅（Spine2D `CH0295_home` 语音互动）与沙勒（Schale）交互体验。

## 核心特性

- **零重载持久化外壳**：Astro 5 `<ClientRouter />` + 自定义 `astro:before-swap` 原地容器更新（跨页面阅读不断 OST 音乐、不重载 Spine2D WebGL 背景、圣娅点击语音与摸头音效随时响应）
- **圆润可爱字体体系**：引入开源 **寒蝉全圆体 / 寒蝉圆黑体（Chill Round）** `unicode-range` 按需分片 WebFont + `Nunito` 西文数字 + 本地大圆体兜底，顶栏支持一键切换「圆萌字 / 柔黑字」
- **网页端在线写博客工作台（`/studio/`）**：支持在浏览器中直接新建、编辑、删除文章，带左右分屏实时预览（含 KaTeX 公式与 Mermaid 流程图）、本地草稿自动防丢、图片一键上传以及连接 GitHub Token 一键发布上线
- **自研 MomoTalk 沙勒通讯评论系统**：无需第三方 GitHub 评论插件，访客免登录即可挑选光环头像（或填 QQ 号同步头像）、心情状态与颜文字进行评论、点赞与楼中楼回复（支持本地即时模式与 Supabase 免费云端同步模式）
- **全文检索 & 订阅**：[Pagefind](https://pagefind.app/) 纯静态全文检索 + RSS (`/rss.xml`) + Sitemap

## 本地开发与构建

```bash
npm install
npm run dev
npm run check
npm run build
npm run preview
```

## 开启自研 MomoTalk 评论全网云端同步（可选，1 分钟配置）

由于 GitHub Pages 本身不提供后端数据库，MomoTalk 评论默认以**本地即时存储模式**运行；如需让全网所有访客共享看到彼此的评论：

1. 在 [Supabase](https://supabase.com/) 创建一个免费项目，在 **SQL Editor** 中执行以下建表语句：

```sql
create table public.momotalk_comments (
  id text primary key,
  thread_key text not null,
  parent_id text,
  nickname text not null,
  qq text default '',
  avatar_icon text default '💠',
  avatar_bg text default '#dff3ff',
  mood text default '💙 喜欢',
  content text not null,
  likes integer default 0,
  is_author boolean default false,
  created_at timestamptz default now()
);

alter table public.momotalk_comments enable row level security;

create policy "Allow public read" on public.momotalk_comments
  for select using (true);

create policy "Allow public insert" on public.momotalk_comments
  for insert with check (char_length(nickname) <= 32 and char_length(content) <= 1200);

create policy "Allow public like update" on public.momotalk_comments
  for update using (true) with check (true);
```

2. 将项目的 `Project URL` 与 `anon public key` 填入 `src/data/site.ts` 的 `COMMENT_CONFIG`（或在 GitHub Actions Repository Variables 中配置 `PUBLIC_SUPABASE_URL` 与 `PUBLIC_SUPABASE_ANON_KEY`），重新构建后即自动开启全网云端同步。
