// ==UserScript==
// @name         Bili影院 去广告
// @namespace    https://github.com/hzyhzc/clashrule
// @version      1.2.0
// @description  移除 bili-fun.com / bili-fun.club 的全屏弹窗、底部悬浮横幅、信息流伪装卡片、通栏条幅，以及详情/播放页的图片横幅与 in-stream 视频广告条，并拦截点击弹出的广告新标签页（popunder）
// @author       hzyhzc
// @match        https://www.bili-fun.com/*
// @match        https://bili-fun.com/*
// @match        https://www.bili-fun.club/*
// @match        https://bili-fun.club/*
// @run-at       document-start
// @grant        none
// @inject-into  page
// ==/UserScript==

(function () {
  "use strict";

  // 广告特征（2026-12-18 实测）：
  // 首页：联盟跳转 magsrv.com / pemsrv.com（/click.php），素材图 *.bkcdn.net，
  //   弹窗 role=dialog 且名称为「广告」，带「关闭广告」按钮；
  //   通栏条幅 href 为空、靠 JS 跳转，只能按文案兜底。
  // 详情页即播放页（/video/<id>，无独立 /watch/ 页）：播放器下方、简介下方、
  //   相关推荐上方各一张 bkcdn 图片横幅（无 href，alt 恒为 "Image"）；
  //   相关推荐里混一张 magsrv 伪装卡；滚动时顶部吸附一条 in-stream 视频广告条，
  //   带英文 "VIEW MORE" 按钮与 "Close" 关闭元素（广告主域名会轮换，不写死）。
  // 正常视频链接均为 /video/ 开头，正常封面图在 img.omutf.com。
  var AD_LINK =
    'a[href*="magsrv.com"],a[href*="pemsrv.com"],a[href*="/click.php"]';
  var AD_IMG = 'img[src*="bkcdn.net"]';
  var AD_IFRAME =
    'iframe[src*="magsrv.com"],iframe[src*="pemsrv.com"],iframe[src*="bkcdn.net"]';
  // 条幅/伪装卡文案兜底（广告主可能轮换，按需增删）
  var AD_TEXT = ["黄果", "原创成人短剧", "成人短剧，每日更新"];

  // ---- popunder 拦截（与 TwittHub/JT影院同一套；本站广告同为
  // magsrv/pemsrv 联盟，那两个站已实测点击弹 s.pemsrv.com 新标签页）----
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
  style.textContent =
    AD_LINK +
    "," +
    AD_IMG +
    "," +
    AD_IFRAME +
    ',[role="dialog"][aria-label="广告"]{display:none!important}';
  (document.head || document.documentElement).appendChild(style);

  // 向上爬到「不含正常内容的最高层容器」整块移除，不越过 body/main。
  // 正常内容标记：/video/ 链接、播放器 video、标题 h1、正常封面图 omutf.com。
  var NORMAL =
    'a[href*="/video/"],video,h1,img[src*="omutf.com"]';
  var kill = function (e) {
    var el = e;
    for (var i = 0; i < 8; i++) {
      var p = el.parentElement;
      if (!p || p === document.body || p.tagName === "MAIN") break;
      if (p.querySelector(NORMAL)) break;
      el = p;
    }
    if (el !== document.body && el.tagName !== "MAIN") el.remove();
  };

  // 找自身文本恰为某文案的叶子元素（in-stream 广告条的 VIEW MORE / Close）
  var leafByText = function (text) {
    var out = [];
    document
      .querySelectorAll("a,button,span,div,p,small,em,i,b,strong,label")
      .forEach(function (e) {
        if (e.textContent.trim() === text && !e.querySelector("a,button"))
          out.push(e);
      });
    return out;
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

    // 联盟跳转链接 / 广告素材图 / 广告 iframe
    // （信息流与相关推荐伪装卡、底部悬浮、弹窗内图、详情页三处图片横幅）
    document
      .querySelectorAll(AD_LINK + "," + AD_IMG + "," + AD_IFRAME)
      .forEach(kill);

    // popunder 脚本/iframe 节点直接移除
    document
      .querySelectorAll(
        'script[src*="pemsrv.com"],script[src*="magsrv.com"],' +
          'iframe[src*="pemsrv.com"],iframe[src*="magsrv.com"]'
      )
      .forEach(function (e) {
        e.remove();
      });

    // in-stream 视频广告条（详情页滚动时顶部吸附）：以 "VIEW MORE" 为锚，
    // 连同同条的英文 "Close" 一起整块移除；广告主域名会轮换，故不写死域名。
    // 单独的 Close 太泛，只在同页存在 VIEW MORE 时才处理。
    var viewMore = leafByText("VIEW MORE");
    if (viewMore.length) {
      viewMore.forEach(kill);
      leafByText("Close").forEach(kill);
    }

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
