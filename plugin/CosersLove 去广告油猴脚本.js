// ==UserScript==
// @name         CosersLove 去广告
// @namespace    https://github.com/hzyhzc/clashrule
// @version      1.7.0
// @description  移除 coserslove.com / coserslove.xyz 的游戏推广卡、信息流原生广告与页尾横幅广告（含空白占位），并拦截点击弹出的广告新窗口（popunder）
// @author       hzyhzc
// @match        https://coserslove.com/*
// @match        https://www.coserslove.com/*
// @match        https://coserslove.xyz/*
// @match        https://www.coserslove.xyz/*
// @run-at       document-start
// @grant        none
// @inject-into  page
// ==/UserScript==

(function () {
  "use strict";


  // ---- popunder 拦截（2026-12-19 用户实测 s.pemsrv.com/v1/link.php?idzone=5835220）----
  // 注入页面上下文执行，避免隔离环境下改写不生效；堵 window.open、
  // 程序化锚点点击、表单提交、广告脚本的点击监听与节点插入。
  var pageBlocker = function () {
    var AD = ["pemsrv.com","magsrv.com","trcdom.pro","marzaent.com","exoclick.com","exosrv.com","gameossip.com"];
    var isAd = function (url) {
      try {
        var host = new URL(url, location.href).hostname;
        return AD.some(function (h) { return host === h || host.endsWith("." + h); });
      } catch (e) { return false; }
    };
    var rawOpen = window.open;
    window.open = function (url) {
      if (url && isAd(url)) {
        return { closed:false, close:function(){}, focus:function(){}, blur:function(){},
          postMessage:function(){}, location:{href:"about:blank"},
          document:{write:function(){},close:function(){}} };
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
      if (["click","mousedown","mouseup","pointerdown","pointerup","touchstart","touchend"].indexOf(type) >= 0) {
        var stack = "";
        try { stack = new Error().stack || ""; } catch (e) {}
        for (var i = 0; i < AD.length; i++) if (stack.indexOf(AD[i]) >= 0) return;
      }
      return rawAdd.apply(this, arguments);
    };
    var blockNode = function (node) {
      if (!node || node.nodeType !== 1) return false;
      var src = node.src || node.href || "";
      return (node.tagName === "SCRIPT" || node.tagName === "IFRAME") && src && isAd(src);
    };
    ["appendChild","insertBefore","replaceChild"].forEach(function (m) {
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

  // 首击保护：站内链接点击在捕获阶段截断传播（不阻止默认跳转）
  ["click","pointerdown","mousedown","touchstart"].forEach(function (type) {
    window.addEventListener(type, function (e) {
      var path = e.composedPath ? e.composedPath() : [e.target];
      for (var i = 0; i < path.length; i++) {
        var n = path[i];
        if (n && n.tagName === "A" && n.href) {
          try {
            if (new URL(n.href).hostname === location.hostname) e.stopPropagation();
          } catch (err) {}
          return;
        }
      }
    }, true);
  });

  // 先注入 CSS，广告容器一出现就隐藏，减少闪烁
  var style = document.createElement("style");
  style.textContent =
    '[role="complementary"]:has(a[href*="use.gameossip.com"]),' +
    '[aria-label*="推广内容"],' +
    '[aria-label="广告"],' +
    'iframe[src*="animeapp.org"],iframe[title="Advertisement"],' +
    'iframe[title="广告"]{display:none!important}';
  (document.head || document.documentElement).appendChild(style);

  // 向上爬到「不含正常图集/照片的最高层容器」整块移除，不越过 body/main
  var kill = function (e) {
    if (e.querySelector && e.querySelector("video")) return;
    var el = e;
    for (var i = 0; i < 8; i++) {
      var p = el.parentElement;
      if (!p || p === document.body || p.tagName === "MAIN") break;
      if (
        p.querySelector(
          'a[href*="/album/"],img[src*="/pic/"],video'
        )
      )
        break;
      el = p;
      if (el.getAttribute && el.getAttribute("role") === "complementary")
        break;
    }
    if (el.querySelector && el.querySelector("video")) return;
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
    // popunder 脚本/iframe 节点直接移除
    document.querySelectorAll(
      'script[src*="pemsrv.com"],script[src*="magsrv.com"],iframe[src*="pemsrv.com"],iframe[src*="magsrv.com"]'
    ).forEach(function (e) { e.remove(); });
    // 视频暂停广告遮罩（2026-12-19 实测）：暂停后播放器中央出现图片广告
    // （素材图 bkcdn.net，alt="Image"），右上角视觉 × 无 role/aria-label；
    // 广告被网络层拦截时框内文案为「广告加载失败」。处理：先找 × 并模拟点击
    // （站点正常恢复播放器），找不到才只移除广告图及其直接父级，
    // 绝不向上爬删容器（会带走播放控件、无法续播）。
    var pauseAd = function (anchor) {
      // 先按 × 文本找关闭元素
      var box = anchor;
      for (var i = 0; i < 5 && box; i++) {
        var els = box.querySelectorAll("span,div,button,a,i,svg");
        for (var j = 0; j < els.length; j++) {
          var tx = els[j].textContent.trim();
          if (tx === "×" || tx === "✕" || tx === "✖") {
            els[j].click();
            return true;
          }
        }
        box = box.parentElement;
      }
      // × 可能是纯 SVG 图标无文本：按位置找遮罩右上角的小元素点击
      box = anchor;
      for (var k = 0; k < 5 && box; k++) {
        var br = box.getBoundingClientRect();
        if (br.width > 100) {
          var cands = box.querySelectorAll("*");
          for (var m = 0; m < cands.length; m++) {
            var r = cands[m].getBoundingClientRect();
            if (
              r.width >= 10 && r.width <= 64 &&
              r.height >= 10 && r.height <= 64 &&
              Math.abs(r.right - br.right) < 80 &&
              Math.abs(r.top - br.top) < 80 &&
              !cands[m].querySelector("video,img")
            ) {
              cands[m].click();
              return true;
            }
          }
        }
        box = box.parentElement;
      }
      return false;
    };
    // 遮罩根节点：向上爬到不含 video/进度条的最高层（实测遮罩与控件平级）
    var overlayRoot = function (anchor) {
      var el = anchor;
      for (var i = 0; i < 8; i++) {
        var par = el.parentElement;
        if (!par || par === document.body || par.tagName === "MAIN") break;
        if (par.querySelector('video,input[type="range"]')) break;
        el = par;
      }
      return el;
    };
    var handlePauseAd = function (anchor) {
      var root = overlayRoot(anchor);
      var clicked = pauseAd(anchor);
      // 点了 × 还在（点错元素/× 无响应）或没找到 ×：直接移除遮罩根节点
      setTimeout(function () {
        if (document.contains(root) && !root.querySelector("video")) {
          root.remove();
        }
        document.querySelectorAll("video").forEach(function (v) {
          v.controls = true;
        });
      }, clicked ? 600 : 0);
    };
    document
      .querySelectorAll('iframe[title="Advertisement"],iframe[title="广告"]')
      .forEach(function (e) {
        e.remove();
      });
    document.querySelectorAll('img[src*="bkcdn.net"]').forEach(handlePauseAd);
    document.querySelectorAll("span,div,p").forEach(function (e) {
      var tx = e.textContent.trim();
      if (
        (tx === "广告加载失败" || tx.indexOf("正在加载广告") >= 0) &&
        !e.querySelector("video")
      ) {
        handlePauseAd(e);
      }
    });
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
  }).observe(document.documentElement, {
    childList: true,
    subtree: true,
    // 暂停遮罩可能是预渲染好、暂停时只改 style/class 显示出来，
    // 只监听 childList 会漏掉，必须监听属性变化
    attributes: true,
    attributeFilter: ["style", "class"],
  });

  // 持续复查兜底：暂停遮罩随时可能出现，不能只查前 60 秒
  setInterval(clean, 1000);
})();
