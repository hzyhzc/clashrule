// CosersLove 去广告 v6.2（双域名 coserslove.com/.xyz）：注入 CSS + DOM 清理，移除推广卡片与「广告」位
// v11：与油猴 v1.7.0 同步暂停遮罩修复——监听 style/class 属性变化（遮罩可能预渲染、
//   暂停时只改属性显示）、每秒持续复查（不再只查前 60 秒）、点 × 后 600ms 复查、
//   遮罩还在则移除不含播放器/进度条的遮罩根节点。
// v3：推广卡（role=complementary / use.gameossip.com 链接）整卡移除，已实测有效。
// v4：按 leaf span/div 文本恰好等于「广告」定位空白广告位，实测无效。
// v5 改进（基于 2026-12-18 页面实测）：
//   页面上有两个「广告」位：信息流内原生广告（4 张卡，角标「广告」）与
//   页尾横幅（animeapp.org 的 iframe，ExoClick 分发，角标「广告」）。
//   两者都是先出现只有角标的空容器、内容后异步注入；角标元素的标签名未知，
//   容器可访问名恰为「广告」（可能来自 aria-label）。因此 v5：
//   - CSS 直接隐藏 [aria-label*="广告"] 容器与 animeapp.org iframe 的祖先容器；
//   - 清理器放宽到任意标签：aria-label 含「广告」、或自身文本恰为「广告/推广」；
//   - 以 animeapp.org iframe 为锚点向上爬移除整个横幅容器；
//   - MutationObserver + 定时复查，应对异步注入与轮换重建。
const headers = Object.assign({}, $response.headers || {});
const contentType =
  headers["Content-Type"] || headers["content-type"] || "";
let body = $response.body;

if (!body || (contentType && !contentType.toLowerCase().includes("text/html"))) {
  $done({});
} else {
  // 去掉 CSP 头，否则注入的内联 <style>/<script> 可能被浏览器拦截
  for (const k of Object.keys(headers)) {
    const lk = k.toLowerCase();
    if (
      lk === "content-security-policy" ||
      lk === "content-security-policy-report-only"
    ) {
      delete headers[k];
    }
  }
  // 去掉 CSP meta 标签（同理）
  body = body.replace(
    /<meta[^>]+http-equiv=["']?Content-Security-Policy["']?[^>]*>/gi,
    ""
  );

  const css =
    "<style>" +
    '[role="complementary"]:has(a[href*="use.gameossip.com"]),' +
    '[aria-label*="推广内容"],' +
    '[aria-label="广告"],' +
    'iframe[src*="animeapp.org"],#pause-ad-container,' +
    'div.absolute.inset-0.z-30:has(#pause-ad-container)' +
    '{display:none!important}' +
    "</style>";

  const cleaner =
    "<script>(function(){" +
    // 向上爬到「不含正常图集/照片的最高层容器」整块移除，不越过 body/main
    "var kill=function(e){" +
    "var el=e;" +
    "for(var i=0;i<8;i++){" +
    "var p=el.parentElement;" +
    "if(!p||p===document.body||p.tagName==='MAIN')break;" +
    "if(p.querySelector('a[href*=\"/album/\"]," +
    "img[src*=\"/pic/\"]'))break;" +
    "el=p;" +
    "if(el.getAttribute&&el.getAttribute('role')==='complementary')break;" +
    "}" +
    "if(el!==document.body&&el.tagName!=='MAIN')el.remove()};" +
    "var f=function(){" +
    // 推广卡：落地页链接 / 素材图
    "document.querySelectorAll('a[href*=\"use.gameossip.com\"]," +
    "img[src*=\"/features/jsgame/\"]').forEach(kill);" +
    // 推广/广告容器（role=complementary 且含角标文本、无正常图集）
    "document.querySelectorAll('[role=\"complementary\"]').forEach(function(e){" +
    "if(!e.querySelector('a[href*=\"/album/\"]')&&" +
    "(e.textContent.indexOf('推广')>=0||" +
    "e.textContent.indexOf('广告')>=0))kill(e)});" +
    // 「广告」位容器：可访问名/aria-label 恰为或包含「广告」
    "document.querySelectorAll('[aria-label*=\"广告\"]').forEach(function(e){" +
    "if(!e.querySelector('a[href*=\"/album/\"]'))kill(e)});" +
    // 页尾横幅 iframe（animeapp.org / ExoClick）
    "document.querySelectorAll('iframe[src*=\"animeapp.org\"]," +
    "iframe[src*=\"ag_custom\"]').forEach(kill);" +
    // 角标元素：任意标签，自身文本恰为「广告/推广」且无正常内容子元素
    "document.querySelectorAll('span,div,p,a,button,small,em,i,b,strong,label')" +
    ".forEach(function(e){" +
    "var t=e.textContent.trim();" +
    "if((t==='广告'||t==='推广')&&" +
    "!e.querySelector('a[href*=\"/album/\"],img'))kill(e)});" +
    "};" +
    "f();" +
    "var timer=null;" +
    "new MutationObserver(function(){" +
    "if(timer)return;timer=setTimeout(function(){timer=null;f()},200)" +
    "}).observe(document.documentElement,{childList:true,subtree:true});" +
    // 异步注入/轮换兜底：前 60 秒每 2 秒复查一次
    "var n=0;var iv=setInterval(function(){f();if(++n>=30)clearInterval(iv)},2000);" +
    "})()</" +
    "script>";

  if (!body.includes('iframe[src*="animeapp.org"]')) {
    if (/<\/head>/i.test(body)) {
      body = body.replace(/<\/head>/i, css + "</head>");
    } else {
      body = css + body;
    }
    if (/<\/body>/i.test(body)) {
      body = body.replace(/<\/body>/i, cleaner + "</body>");
    } else {
      body = body + cleaner;
    }
  }
  $done({ body, headers });
}
