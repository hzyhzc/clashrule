// CosersLove 去广告 v3：注入 CSS + DOM 清理，移除推广卡片（含空白格）
// v3 改进：不再依赖 aria-label 是否存在。实测推广卡容器是 role=complementary
// 且与图集卡同级；清理时从推广链接向上爬到「不含正常图集/照片的最高层容器」整卡移除。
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
    '[aria-label*="推广内容"]{display:none!important}' +
    "</style>";

  const cleaner =
    "<script>(function(){" +
    "var f=function(){" +
    "document.querySelectorAll('a[href*=\"use.gameossip.com\"]," +
    "img[src*=\"/features/jsgame/\"]').forEach(function(e){" +
    "var el=e;" +
    "for(var i=0;i<6;i++){" +
    "var p=el.parentElement;" +
    "if(!p||p===document.body)break;" +
    "if(p.querySelector('a[href*=\"/album/\"]," +
    "img[src*=\"img.coserslove.com/pic/\"]'))break;" +
    "el=p;" +
    "if(el.getAttribute&&el.getAttribute('role')==='complementary')break;" +
    "}" +
    "el.remove()});" +
    "document.querySelectorAll('[role=\"complementary\"]').forEach(function(e){" +
    "if(!e.querySelector('a[href*=\"/album/\"]')&&" +
    "e.textContent.indexOf('推广')>=0)e.remove()});" +
    "};" +
    "f();new MutationObserver(f).observe(document.documentElement," +
    "{childList:true,subtree:true})})()</" +
    "script>";

  if (!body.includes('role="complementary"]:has')) {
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
