---
title: "极客玩具：用几十行 C 代码直接调 /dev/kvm 跑起一颗最迷你的虚拟 CPU"
summary: "不用庞大的 QEMU，直接打开 Linux 的 /dev/kvm 文件描述符，往一段内存里塞几条 16 位汇编指令让虚拟 CPU 跑出 'Hi' —— 底层系统最好玩的地方就在于亲手拆开黑盒！"
pubDate: 2026-12-06
category: "系统乐趣"
tags: ["linux", "c", "kvm", "geek-fun"]
font: "wenkai"
featured: false
draft: false
---

很多人第一次听说虚拟机（Hypervisor）时，总会觉得它是个动辄上百万行代码的庞然大物。但其实在 Linux 上，内核早就把硬件虚拟化能力包装成了一个干干净净的字符设备文件：`/dev/kvm`。

只要几十行纯 C 代码，不依赖任何第三方库，我们就能自己动手捏出一台“全世界最小的虚拟机”，给它塞几字节机器码，看着一颗真实的硬件虚拟 CPU 把结果从虚拟串口吐出来！

## 全世界最小的虚拟 CPU 需要几步？

其实总共只有四步，像拼乐高积木一样直观：

1. `open("/dev/kvm")` 拿到虚拟化总开关，再用 `KVM_CREATE_VM` 创建一台空虚拟机；
2. 用 `mmap` 申请一页 `4096` 字节的普通用户态内存，把几条 x86 机器码拷进去，通过 `KVM_SET_USER_MEMORY_REGION` 告诉内核：“这就是这台虚拟机的物理内存条！”
3. 调用 `KVM_CREATE_VCPU` 捏出一颗虚拟 CPU，把它的指令指针 `RIP` 指向 `0x0000`；
4. 在循环里调用 `ioctl(vcpu_fd, KVM_RUN, 0)` —— 只要虚拟 CPU 执行了 `out` 端口输出指令，它就会乖乖退回到我们的 C 程序里把字符打印出来！

```c
/* 塞进虚拟机物理内存 0x0000 处的 8 字节 x86 实模式小机器码：
 *   mov al, 'H'
 *   out 0xE9, al    ; 往调试端口 0xE9 吐出字符 'H'
 *   mov al, 'i'
 *   out 0xE9, al    ; 往调试端口 0xE9 吐出字符 'i'
 *   hlt             ; 停机收工！
 */
const uint8_t tiny_guest_code[] = {
    0xB0, 'H',
    0xE6, 0xE9,
    0xB0, 'i',
    0xE6, 0xE9,
    0xF4
};
```

<div class="ba-callout">
  <div class="ba-callout-title"><strong>✨ 为什么这种小实验特别解压？</strong></div>
  <div>平时面对层层封装的复杂框架很容易审美疲劳；偶尔用几十行代码直接触碰最底层的硬件接口，看着终端蹦出那两个字符 <code>Hi</code> 的瞬间，大概就是写代码最纯粹的快乐了。</div>
</div>

这篇小随笔也特意把文章主字体设成了 **「霞鹜文楷」** —— 写不同心情的文章时在 `/studio/` 里换一种字体，整篇博客的气质都会跟着变，超级好玩！
