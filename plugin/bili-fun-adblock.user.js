// ==UserScript==
// @name         Bili影院 去广告
// @namespace    https://github.com/hzyhzc/clashrule
// @version      1.0.1
// @description  移除 bili-fun.com / bili-fun.club 的全屏弹窗、底部悬浮横幅、信息流伪装卡片与通栏条幅广告
// @author       hzyhzc
// @match        https://www.bili-fun.com/*
// @match        https://bili-fun.com/*
// @match        https://www.bili-fun.club/*
// @match        https://bili-fun.club/*
// @run-at       document-start
// @grant        none
// ==/UserScript==

(function () {
  "use strict";

  // 广告特征（2026-12-18 实测）：联盟跳转 magsrv.com / pemsrv.com（/click.php），
  // 素材图 *.bkcdn.net，弹窗 role=dialog 且名称为「广告」，带「关闭广告」按钮；
  // 通栏条幅 href 为空、靠 JS 跳转，只能按文案兜底。正常视频链接均为 /video/ 开头。
  var AD_LINK =
    'a[href*="magsrv.com"],a[href*="pemsrv.com"],a[href*="/click.php"]';
  var AD_IMG = 'img[src*="bkcdn.net"]';
  // 条幅/伪装卡文案兜底（广告主可能轮换，按需增删）
  var AD_TEXT = ["黄果", "原创成人短剧", "成人短剧，每日更新"];

  // 先注入 CSS，广告一出现就隐藏，减少闪烁
  var style = document.createElement("style");
  style.textContent =
    AD_LINK +
    "," +
    AD_IMG +
    ',[role="dialog"][aria-label="广告"]{display:none!important}';
  (document.head || document.documentElement).appendChild(style);

  // 向上爬到「不含正常视频链接的最高层容器」整块移除，不越过 body/main
  var kill = function (e) {
    var el = e;
    for (var i = 0; i < 8; i++) {
      var p = el.parentElement;
      if (!p || p === document.body || p.tagName === "MAIN") break;
      if (p.querySelector('a[href*="/video/"]')) break;
      el = p;
    }
    if (el !== document.body && el.tagName !== "MAIN") el.remove();
  };

  var clean = function () {
    if (!document.body) return;
    var removedDialog = false;

    // 全屏弹窗
    document.querySelectorAll('[role="dialog"]').forEach(function (e) {
      var label = e.getAttribute("aria-label") || "";
      if (
        label.indexOf("广告") >= 0 ||
        e.querySelector(AD_LINK) ||
        e.querySelector(AD_IMG)
      ) {
        kill(e);
        removedDialog = true;
      }
    });

    // 联盟跳转链接 / 广告素材图（信息流伪装卡、底部悬浮、弹窗内图）
    document.querySelectorAll(AD_LINK + "," + AD_IMG).forEach(kill);

    // 「关闭广告」按钮所在的悬浮容器（按钮与广告链接同级时靠它定位）
    document
      .querySelectorAll('button,[role="button"]')
      .forEach(function (e) {
        var t =
          (e.getAttribute("aria-label") || "") + e.textContent.trim();
        if (t.indexOf("关闭广告") >= 0) kill(e);
      });

    // 通栏条幅兜底：href 为空/缺失且文案命中广告词的链接
    // （正常外链如友情链接、地址发布页都有 href，不会误伤；页脚「广告合作」是标题不是链接）
    document.querySelectorAll("a").forEach(function (e) {
      var href = e.getAttribute("href");
      if (href && href !== "#" && href.indexOf("javascript:") !== 0) return;
      var t = e.textContent;
      for (var i = 0; i < AD_TEXT.length; i++) {
        if (t.indexOf(AD_TEXT[i]) >= 0) {
          kill(e);
          break;
        }
      }
    });

    // 弹窗可能锁了页面滚动，移除后恢复
    if (removedDialog) {
      if (document.body.style.overflow === "hidden")
        document.body.style.overflow = "";
      if (document.documentElement.style.overflow === "hidden")
        document.documentElement.style.overflow = "";
    }
  };

  clean();
  var timer = null;
  new MutationObserver(function () {
    if (timer) return;
    timer = setTimeout(function () {
      timer = null;
      clean();
    }, 200);
  }).observe(document.documentElement, { childList: true, subtree: true });

  // 广告延迟异步插入兜底：前 60 秒每 2 秒复查一次
  var n = 0;
  var iv = setInterval(function () {
    clean();
    if (++n >= 30) clearInterval(iv);
  }, 2000);
})();
