// ==UserScript==
// @name         JT影院 去广告
// @namespace    https://github.com/hzyhzc/clashrule
// @version      1.1.0
// @description  移除 jtmovies.com 的通栏横幅与信息流插入广告卡片，并拦截点击视频弹出的广告新标签页（popunder）
// @author       hzyhzc
// @match        https://www.jtmovies.com/*
// @match        https://jtmovies.com/*
// @run-at       document-start
// @grant        none
// @inject-into  page
// ==/UserScript==

(function () {
  "use strict";

  // 广告特征（2026-12-18 实测）：联盟跳转 s.magsrv.com/click.php，
  // 素材图 *.bkcdn.net/library/...；通栏横幅为 link「广告」，
  // 信息流卡为 role=complementary「广告」容器。正常影视链接为 /video/ 开头，
  // 封面图在 hongniuzyimage.com，页脚友情链接为站外域名（不要误伤）。
  var AD_LINK = 'a[href*="magsrv.com"],a[href*="pemsrv.com"],a[href*="/click.php"]';
  var AD_IMG = 'img[src*="bkcdn.net"]';

  // ---- popunder 拦截（与 TwittHub 同一套，2026-12-19 用户实测
  // s.pemsrv.com/v1/link.php?idzone=5838528，间歇触发）----
  // 注入页面上下文执行，避免隔离环境下改写不生效；堵 window.open、
  // 程序化锚点点击、表单提交、广告脚本的点击监听与节点插入。
  var pageBlocker = function () {
    var AD = [
      "pemsrv.com",
      "magsrv.com",
      "trcdom.pro",
      "marzaent.com",
      "exoclick.com",
      "exosrv.com",
    ];
    var isAd = function (url) {
      try {
        var host = new URL(url, location.href).hostname;
        return AD.some(function (h) {
          return host === h || host.endsWith("." + h);
        });
      } catch (e) {
        return false;
      }
    };
    var rawOpen = window.open;
    window.open = function (url) {
      if (url && isAd(url)) {
        return {
          closed: false,
          close: function () {},
          focus: function () {},
          blur: function () {},
          postMessage: function () {},
          location: { href: "about:blank" },
          document: { write: function () {}, close: function () {} },
        };
      }
      return rawOpen.apply(window, arguments);
    };
    var rawAnchorClick = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function () {
      if (this.href && isAd(this.href)) return;
      return rawAnchorClick.apply(this, arguments);
    };
    var rawSubmit = HTMLFormElement.prototype.submit;
    HTMLFormElement.prototype.submit = function () {
      if (this.action && isAd(this.action)) return;
      return rawSubmit.apply(this, arguments);
    };
    var rawAdd = EventTarget.prototype.addEventListener;
    EventTarget.prototype.addEventListener = function (type) {
      if (
        type === "click" ||
        type === "mousedown" ||
        type === "mouseup" ||
        type === "pointerdown" ||
        type === "pointerup" ||
        type === "touchstart" ||
        type === "touchend"
      ) {
        var stack = "";
        try {
          stack = new Error().stack || "";
        } catch (e) {}
        for (var i = 0; i < AD.length; i++) {
          if (stack.indexOf(AD[i]) >= 0) return;
        }
      }
      return rawAdd.apply(this, arguments);
    };
    var blockNode = function (node) {
      if (!node || node.nodeType !== 1) return false;
      var src = node.src || node.href || "";
      return (
        (node.tagName === "SCRIPT" || node.tagName === "IFRAME") &&
        src &&
        isAd(src)
      );
    };
    ["appendChild", "insertBefore", "replaceChild"].forEach(function (m) {
      var raw = Node.prototype[m];
      Node.prototype[m] = function (node) {
        if (blockNode(node)) return node;
        return raw.apply(this, arguments);
      };
    });
  };
  try {
    var injected = document.createElement("script");
    injected.textContent = "(" + pageBlocker.toString() + ")()";
    (document.head || document.documentElement).appendChild(injected);
    injected.remove();
  } catch (e) {}

  // 首击保护：站内链接点击在捕获阶段截断传播（不阻止默认跳转），
  // 广告挂在 document/window 上的监听收不到点击，popunder 无从触发
  ["click", "pointerdown", "mousedown", "touchstart"].forEach(function (type) {
    window.addEventListener(
      type,
      function (e) {
        var path = e.composedPath ? e.composedPath() : [e.target];
        for (var i = 0; i < path.length; i++) {
          var n = path[i];
          if (n && n.tagName === "A" && n.href) {
            try {
              if (new URL(n.href).hostname === location.hostname) {
                e.stopPropagation();
              }
            } catch (err) {}
            return;
          }
        }
      },
      true
    );
  });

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

    // popunder 脚本/iframe 节点直接移除
    document
      .querySelectorAll(
        'script[src*="pemsrv.com"],script[src*="magsrv.com"],' +
          'iframe[src*="pemsrv.com"],iframe[src*="magsrv.com"]'
      )
      .forEach(function (e) {
        e.remove();
      });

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
