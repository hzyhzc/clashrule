// ==UserScript==
// @name         CosersLove 去广告
// @namespace    https://github.com/hzyhzc/clashrule
// @version      1.0.1
// @description  移除 coserslove.com / coserslove.xyz 的游戏推广卡、信息流原生广告与页尾横幅广告（含空白占位）
// @author       hzyhzc
// @match        https://coserslove.com/*
// @match        https://www.coserslove.com/*
// @match        https://coserslove.xyz/*
// @match        https://www.coserslove.xyz/*
// @run-at       document-start
// @grant        none
// ==/UserScript==

(function () {
  "use strict";

  // 先注入 CSS，广告容器一出现就隐藏，减少闪烁
  var style = document.createElement("style");
  style.textContent =
    '[role="complementary"]:has(a[href*="use.gameossip.com"]),' +
    '[aria-label*="推广内容"],' +
    '[aria-label="广告"],' +
    'iframe[src*="animeapp.org"]{display:none!important}';
  (document.head || document.documentElement).appendChild(style);

  // 向上爬到「不含正常图集/照片的最高层容器」整块移除，不越过 body/main
  var kill = function (e) {
    var el = e;
    for (var i = 0; i < 8; i++) {
      var p = el.parentElement;
      if (!p || p === document.body || p.tagName === "MAIN") break;
      if (
        p.querySelector(
          'a[href*="/album/"],img[src*="/pic/"]'
        )
      )
        break;
      el = p;
      if (el.getAttribute && el.getAttribute("role") === "complementary")
        break;
    }
    if (el !== document.body && el.tagName !== "MAIN") el.remove();
  };

  var clean = function () {
    if (!document.body) return;
    // 游戏推广卡：落地页链接 / 素材图
    document
      .querySelectorAll(
        'a[href*="use.gameossip.com"],img[src*="/features/jsgame/"]'
      )
      .forEach(kill);
    // 推广/广告容器（role=complementary 且含角标文本、无正常图集）
    document
      .querySelectorAll('[role="complementary"]')
      .forEach(function (e) {
        if (
          !e.querySelector('a[href*="/album/"]') &&
          (e.textContent.indexOf("推广") >= 0 ||
            e.textContent.indexOf("广告") >= 0)
        )
          kill(e);
      });
    // 「广告」位容器（aria-label 标识）
    document
      .querySelectorAll('[aria-label*="广告"]')
      .forEach(function (e) {
        if (!e.querySelector('a[href*="/album/"]')) kill(e);
      });
    // 页尾横幅 iframe（animeapp.org / ExoClick）
    document
      .querySelectorAll(
        'iframe[src*="animeapp.org"],iframe[src*="ag_custom"]'
      )
      .forEach(kill);
    // 角标元素：任意标签，自身文本恰为「广告/推广」
    document
      .querySelectorAll("span,div,p,a,button,small,em,i,b,strong,label")
      .forEach(function (e) {
        var t = e.textContent.trim();
        if (
          (t === "广告" || t === "推广") &&
          !e.querySelector('a[href*="/album/"],img')
        )
          kill(e);
      });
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

  // 异步注入/轮换兜底：前 60 秒每 2 秒复查一次
  var n = 0;
  var iv = setInterval(function () {
    clean();
    if (++n >= 30) clearInterval(iv);
  }, 2000);
})();
