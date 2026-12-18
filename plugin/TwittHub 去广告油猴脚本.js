// ==UserScript==
// @name         JT影院 去广告
// @namespace    https://github.com/hzyhzc/clashrule
// @version      1.0.1
// @description  移除 jtmovies.com 的通栏横幅与信息流插入广告卡片
// @author       hzyhzc
// @match        https://www.jtmovies.com/*
// @match        https://jtmovies.com/*
// @run-at       document-start
// @grant        none
// ==/UserScript==

(function () {
  "use strict";

  // 广告特征（2026-12-18 实测）：联盟跳转 s.magsrv.com/click.php，
  // 素材图 *.bkcdn.net/library/...；通栏横幅为 link「广告」，
  // 信息流卡为 role=complementary「广告」容器。正常影视链接为 /video/ 开头，
  // 封面图在 hongniuzyimage.com，页脚友情链接为站外域名（不要误伤）。
  var AD_LINK = 'a[href*="magsrv.com"],a[href*="pemsrv.com"],a[href*="/click.php"]';
  var AD_IMG = 'img[src*="bkcdn.net"]';

  // 先注入 CSS，广告一出现就隐藏，减少闪烁
  var style = document.createElement("style");
  // 注意：不要用 CSS 隐藏 complementary 容器，播放器可能被包在里面；
  // 容器交给 clean() 在确认不含播放器后再移除
  style.textContent =
    AD_LINK + "," + AD_IMG + ',a[aria-label="广告"]' + "{display:none!important}";
  (document.head || document.documentElement).appendChild(style);

  // 向上爬到「不含正常影视链接/播放器的最高层容器」整块移除，不越过 body/main。
  // 播放页的广告可能与播放器同容器，凡是含 <video> 的一律不删（v1.0.0 误删播放器）。
  var kill = function (e) {
    if (e.querySelector && e.querySelector("video")) return;
    var el = e;
    for (var i = 0; i < 8; i++) {
      var p = el.parentElement;
      if (!p || p === document.body || p.tagName === "MAIN") break;
      if (p.querySelector('a[href*="/video/"],video')) break;
      el = p;
    }
    if (el.querySelector && el.querySelector("video")) return;
    if (el !== document.body && el.tagName !== "MAIN") el.remove();
  };

  var clean = function () {
    if (!document.body) return;

    // 联盟跳转链接 / 广告素材图（通栏横幅、信息流卡）
    document.querySelectorAll(AD_LINK + "," + AD_IMG).forEach(kill);

    // 「广告」容器兜底：complementary 容器或 aria-label 为广告且不含正常影视链接
    document
      .querySelectorAll(
        '[role="complementary"],[aria-label="广告"],[aria-label*="广告内容"]'
      )
      .forEach(function (e) {
        if (e.querySelector('a[href*="/video/"],video')) return;
        var label = e.getAttribute("aria-label") || "";
        if (
          label.indexOf("广告") >= 0 ||
          e.querySelector(AD_LINK) ||
          e.querySelector(AD_IMG)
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

  // 广告异步插入兜底：前 60 秒每 2 秒复查一次
  var n = 0;
  var iv = setInterval(function () {
    clean();
    if (++n >= 30) clearInterval(iv);
  }, 2000);
})();
