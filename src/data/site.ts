export interface MusicTrack {
  title: string;
  src: string;
}

export interface BlogFontOption {
  id: string;
  label: string;
  cssClass: string;
  stack: string;
  sample: string;
}

export const SITE_META = {
  siteUrl: "https://kuailebozi.github.io",
  siteTitle: "KuaileBozi | 技术乐趣与基沃托斯游乐场",
  brandName: "KuaileBozi",
  brandSubtitle: "Tech Fun · Schale Playground",
  description: "KuaileBozi 的个人技术乐趣博客 —— 写好玩的文章、折腾有趣的系统与代码、顺便在基沃托斯抽两发十连。",
  githubOwner: "KuaiLeBozi",
  githubRepo: "KuaiLeBozi.github.io",
  githubBranch: "main",
};

export const AUTHOR_PROFILE = {
  name: "KuaileBozi",
  greeting: "嗨，这里是 KuaileBozi ♪",
  tagline: "一个纯粹用来分享技术折腾乐趣、奇思妙想与好玩小玩具的个人博客角落。",
  avatar: "/media/kuailebozi-icon.png",
  githubUrl: "https://github.com/KuaiLeBozi",
};

export const BLOG_FONTS: BlogFontOption[] = [
  {
    id: "round",
    label: "圆萌大圆体（默认可爱）",
    cssClass: "bf-round",
    stack: '"寒蝉全圆体", ui-rounded, "PingFang SC", "Hiragino Sans GB", "YouYuan", sans-serif',
    sample: "圆润柔和的蔚蓝档案日常感",
  },
  {
    id: "wenkai",
    label: "霞鹜文楷（温润手写书卷）",
    cssClass: "bf-wenkai",
    stack: '"Nunito", "LXGW WenKai Screen", "LXGW WenKai", cursive, sans-serif',
    sample: "清风徐来，适合长文随笔阅读",
  },
  {
    id: "kuaile",
    label: "站酷快乐体（俏皮手绘趣味）",
    cssClass: "bf-kuaile",
    stack: '"Nunito", "ZCOOL KuaiLe", "SchaleRoundLocal", cursive',
    sample: "快乐脖子今天也在折腾好玩的代码！",
  },
  {
    id: "smiley",
    label: "得意黑（潮酷美术微斜体）",
    cssClass: "bf-smiley",
    stack: '"Nunito", "smiley-sans", sans-serif',
    sample: "极具力量感的标题与金句强调",
  },
  {
    id: "serif",
    label: "站酷小薇 / 雅宋（精致杂志衬线）",
    cssClass: "bf-serif",
    stack: '"Nunito", "ZCOOL XiaoWei", "Noto Serif SC", Georgia, serif',
    sample: "古典与现代交织的排版质感",
  },
  {
    id: "brush",
    label: "马善政毛笔体（潇洒手写签名）",
    cssClass: "bf-brush",
    stack: '"Nunito", "Ma Shan Zheng", cursive',
    sample: "一笔挥就的灵感批注与题词",
  },
  {
    id: "mono",
    label: "极客等宽体（代码与终端感）",
    cssClass: "bf-mono",
    stack: '"JetBrains Mono", "Cascadia Mono", Consolas, monospace',
    sample: "0x7F454C46 // Geek Terminal Mode",
  },
];

export const COMMENT_CONFIG = {
  supabaseUrl: import.meta.env.PUBLIC_SUPABASE_URL || "",
  supabaseAnonKey: import.meta.env.PUBLIC_SUPABASE_ANON_KEY || "",
  tableName: "momotalk_comments",
};

export const MUSIC_TRACKS: MusicTrack[] = [
  { title: "Hello to Halo", src: "/music/hello-to-halo-ost.mp3" },
  { title: "Thanks to (KR Ver.)", src: "/music/thanks-to-kr-ver.mp3" },
  { title: "Hifumi Daisuki", src: "/music/hifumi-daisuki-ost.mp3" },
  { title: "Dolce Biblioteca", src: "/music/dolce-biblioteca-ost.mp3" },
];
