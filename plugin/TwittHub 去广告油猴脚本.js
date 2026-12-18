// ==UserScript==
// @name         TwittHub 去广告
// @namespace    https://github.com/hzyhzc/clashrule
// @version      1.5.1
// @description  移除 twitthub.com 信息流伪装广告卡、详情页广告位、播放/暂停广告遮罩，并拦截点击弹出的广告新标签页（popunder）
// @author       hzyhzc
// @match        https://www.twitthub.com/*
// @match        https://twitthub.com/*
// @run-at       document-start
// @grant        none
// @inject-into  page
// ==/UserScript==

(function () {
  "use strict";

  // ---- 1. 拦截 popunder：全页点击劫持跳广告联盟 ----
  // 实测点击任意位置都可能弹新标签页，落地 URL 形如
  // s.pemsrv.com/v1/link.php?idzone=5987160...（也见过 trcdom.pro 跳转）。
  // 它不一定走 window.open，也可能动态创建 <a target=_blank> 并 click()，
  // 或用表单提交，所以三条路都堵：window.open、锚点 click、表单 submit，
  // 外加捕获阶段拦截指向广告域名的真实点击。
  var AD_HOSTS = [
    "pemsrv.com",
    "magsrv.com",
    "trcdom.pro",
    "marzaent.com",
    "bkcdn.net",
    "exoclick.com",
    "exosrv.com",
  ];
  var isAdUrl = function (url) {
    try {
      var host = new URL(url, location.href).hostname;
      return AD_HOSTS.some(function (h) {
        return host === h || host.endsWith("." + h);
      });
    } catch (e) {
      return false;
    }
  };
  var isAllowedUrl = function (url) {
    try {
      var host = new URL(url, location.href).hostname;
      return (
        host === location.hostname ||
        host === "x.com" ||
        host === "twitter.com" ||
        host.endsWith(".x.com") ||
        host.endsWith(".twitter.com")
      );
    } catch (e) {
      return false;
    }
  };

  // 1a. window.open：只放行本站与 x.com/twitter.com，其余吞掉
  var rawOpen = window.open;
  window.open = function (url) {
    if (url && !isAllowedUrl(url)) {
      // 广告弹窗：返回假窗口对象，避免站点脚本因 null 报错或重试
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

  // 1b. 程序化锚点点击：动态创建 <a> 再 click() 是 popunder 常见手法
  var rawAnchorClick = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () {
    if (this.href && isAdUrl(this.href)) return;
    return rawAnchorClick.apply(this, arguments);
  };

  // 1c. 表单提交到广告域名
  var rawFormSubmit = HTMLFormElement.prototype.submit;
  HTMLFormElement.prototype.submit = function () {
    if (this.action && isAdUrl(this.action)) return;
    return rawFormSubmit.apply(this, arguments);
  };
  document.addEventListener(
    "submit",
    function (e) {
      var f = e.target;
      if (f && f.action && isAdUrl(f.action)) {
        e.preventDefault();
        e.stopPropagation();
      }
    },
    true
  );

  // 1d. 真实点击捕获：点到指向广告域名的链接（含透明覆盖层里的链接）直接拦下
  document.addEventListener(
    "click",
    function (e) {
      var path = e.composedPath ? e.composedPath() : [e.target];
      for (var i = 0; i < path.length; i++) {
        var n = path[i];
        if (n && n.tagName === "A" && n.href && isAdUrl(n.href)) {
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();
          return;
        }
      }
    },
    true
  );

  // 1e. 页面上下文注入：有些脚本管理器把油猴脚本跑在隔离环境，
  // 上面的 window.open 等改写只作用于隔离环境、页面脚本不受影响，
  // 这正是 v1.2 仍弹的原因之一。把拦截器以 <script> 注入页面本身，
  // 并额外堵两条路：广告脚本注册的点击监听（按调用栈识别来源）、
  // 广告 script/iframe/链接节点的插入。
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
    var allowed = function (url) {
      try {
        var host = new URL(url, location.href).hostname;
        return (
          host === location.hostname ||
          host === "x.com" ||
          host === "twitter.com" ||
          host.endsWith(".x.com") ||
          host.endsWith(".twitter.com")
        );
      } catch (e) {
        return false;
      }
    };
    var rawOpen = window.open;
    window.open = function (url) {
      if (url && !allowed(url)) {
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
    // 广告脚本给 document/window 注册的点击类监听直接丢弃（按调用栈识别）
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
    // 阻止广告 script/iframe 节点插入页面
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

  // 1f. 首击保护：实测第一次点击仍跳、之后不跳，说明广告的点击监听
  // 在拦截器生效前就已注册好、只触发一次。对站内链接（/v/ 视频等）的点击
  // 在捕获阶段截断传播（不阻止默认跳转），广告挂在 document/window 上的
  // 冒泡监听就收不到这次点击，popunder 无从触发。
  ["click", "pointerdown", "mousedown", "touchstart"].forEach(function (type) {
    window.addEventListener(
      type,
      function (e) {
        var path = e.composedPath ? e.composedPath() : [e.target];
        for (var i = 0; i < path.length; i++) {
          var n = path[i];
          if (n && n.tagName === "A" && n.href) {
            try {
              var u = new URL(n.href);
              if (u.hostname === location.hostname) {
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

  // ---- 2. 广告容器清理 ----
  // 首页信息流卡：role=complementary、名称「Advertisement」；
  // 详情页广告位：role=complementary、名称「广告」（图片横幅 bkcdn.net
  // 或直播推荐 iframe，链接 go.marzaent.com）；
  // 播放/暂停遮罩：title="Advertisement" 的 iframe 覆盖播放器。
  // 正常视频链接为 /v/<数字ID>，页脚友情链接与「广告合作」邮箱不要误伤。
  var AD_CONTAINER =
    '[role="complementary"][aria-label*="Advertisement"],' +
    '[role="complementary"][aria-label="广告"],' +
    'aside[aria-label*="Advertisement"],aside[aria-label="广告"]';
  var AD_FRAME = 'iframe[title="Advertisement"],iframe[title="广告"]';
  var AD_LINK =
    'a[href*="marzaent.com"],a[href*="magsrv.com"],a[href*="pemsrv.com"],a[href*="trcdom.pro"]';
  var AD_NODE =
    'script[src*="pemsrv.com"],script[src*="magsrv.com"],' +
    'script[src*="trcdom.pro"],iframe[src*="pemsrv.com"],' +
    'iframe[src*="magsrv.com"],iframe[src*="trcdom.pro"]';
  var AD_IMG = 'img[src*="bkcdn.net"]';
  // 文案兜底（广告主可能轮换，按需增删）
  var AD_TEXT = ["黄果", "原创成人短剧", "RedhandsTube"];

  // 先注入 CSS，广告一出现就隐藏（容器先于内容注入，隐藏可防闪烁和占位）
  var style = document.createElement("style");
  // 注意：容器若包着播放器不能隐藏（JT影院 v1.0.0 曾因此误删播放器）
  style.textContent =
    AD_CONTAINER.split(",")
      .map(function (sel) {
        return sel + ":not(:has(video))";
      })
      .join(",") +
    "," +
    AD_FRAME +
    "{display:none!important}";
  (document.head || document.documentElement).appendChild(style);

  // 向上爬到「不含正常视频链接/播放器的最高层容器」整块移除
  var kill = function (e) {
    // 元素本身含播放器时绝不删（广告与播放器可能同容器）
    if (e.querySelector && e.querySelector("video")) return;
    var el = e;
    for (var i = 0; i < 8; i++) {
      var p = el.parentElement;
      if (!p || p === document.body || p.tagName === "MAIN") break;
      if (p.querySelector('a[href*="/v/"],video')) break;
      el = p;
    }
    if (el !== document.body && el.tagName !== "MAIN") el.remove();
  };

  var clean = function () {
    if (!document.body) return;

    // 广告容器（首页信息流卡 + 详情页广告位）
    document.querySelectorAll(AD_CONTAINER).forEach(function (e) {
      if (!e.querySelector('a[href*="/v/"],video')) kill(e);
    });

    // 播放/暂停广告遮罩 iframe（只删遮罩，不强制播放，避免暂停时被自动续播）
    document.querySelectorAll(AD_FRAME).forEach(kill);

    // 广告链接/素材图兜底
    document.querySelectorAll(AD_LINK + "," + AD_IMG).forEach(kill);

    // popunder 脚本/iframe 节点直接移除（已加载的靠上面的点击拦截兜底）
    document.querySelectorAll(AD_NODE).forEach(function (e) {
      e.remove();
    });

    // 文案兜底：complementary 容器命中广告词且不含正常视频链接
    document
      .querySelectorAll('[role="complementary"],aside')
      .forEach(function (e) {
        if (e.querySelector('a[href*="/v/"],video')) return;
        var t = e.textContent;
        for (var i = 0; i < AD_TEXT.length; i++) {
          if (t.indexOf(AD_TEXT[i]) >= 0) {
            kill(e);
            break;
          }
        }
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

  // 广告延迟注入兜底：前 60 秒每 2 秒复查一次
  var n = 0;
  var iv = setInterval(function () {
    clean();
    if (++n >= 30) clearInterval(iv);
  }, 2000);
})();
