// CosersLove 去广告 v2：注入 CSS + DOM 清理，移除推广卡片（含空白格）
// 修正 v1 的 bug：属性选择器值含 "." 必须加引号，否则整条选择器非法、
// CSS 规则被丢弃且 querySelectorAll 抛错，清理完全不执行。
const headers = Object.assign({}, $response.headers || {});
const contentType =
  headers["Content-Type"] || headers["content-type"] || "";
let body = $response.body;

if (!body || (contentType && !contentType.toLowerCase().includes("text/html"))) {
  $done({});
} else {
  // 去掉 CSP，否则注入的内联 <style>/<script> 可能被浏览器拦截
  for (const k of Object.keys(headers)) {
    const lk = k.toLowerCase();
    if (
      lk === "content-security-policy" ||
      lk === "content-security-policy-report-only"
    ) {
      delete headers[k];
    }
  }

  const css =
    '<style>[aria-label*="推广内容"],' +
    'a[href*="use.gameossip.com"],' +
    'img[src*="/features/jsgame/"]{display:none!important}</style>';

  const cleaner =
    "<script>(function(){" +
    "var sel='[aria-label*=\"推广内容\"],a[href*=\"use.gameossip.com\"]," +
    "img[src*=\"/features/jsgame/\"]';" +
    "var f=function(){document.querySelectorAll(sel).forEach(function(e){" +
    "var box=e.closest?e.closest('[aria-label*=\"推广内容\"]'):null;" +
    "(box||e).remove()})};" +
    "f();new MutationObserver(f).observe(document.documentElement," +
    "{childList:true,subtree:true})})()</" +
    "script>";

  if (!body.includes("use.gameossip.com\"]")) {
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
