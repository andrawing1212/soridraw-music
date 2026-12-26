// index.html 맨 앞에서 실행. 다른 origin 으로 나가는 스크립트 요청을 같은 origin mock 으로 돌리고 기록한다.
// CSP(connect-src 'self')가 2차 차단이다.
(function () {
  var state = window.__localSandbox = { external: [], violations: [] };
  var here = window.location.origin;
  var reroute = function (value, via) {
    var url = new URL(value, window.location.href);
    if (url.origin === here || url.protocol === 'data:' || url.protocol === 'blob:') return null;
    state.external.push(via + ' ' + url.host + url.pathname);
    return here + '/__mock/ext/' + url.host + url.pathname + url.search;
  };
  var realFetch = window.fetch.bind(window);
  window.fetch = function (input, init) {
    var isRequest = input instanceof Request;
    var next = reroute(isRequest ? input.url : input, 'fetch');
    if (!next) return realFetch(input, init);
    return realFetch(isRequest ? new Request(next, input) : next, init);
  };
  var open = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function (method, url) {
    var args = Array.prototype.slice.call(arguments);
    args[1] = reroute(url, 'xhr') || url;
    return open.apply(this, args);
  };
  var RealSocket = window.WebSocket;
  window.WebSocket = new Proxy(RealSocket, {
    construct: function (target, args) {
      var url = new URL(args[0], window.location.href);
      if (url.host !== window.location.host) {
        state.external.push('ws-blocked ' + url.host);
        throw new Error('[LOCAL] 외부 WebSocket 차단: ' + url.host);
      }
      return Reflect.construct(target, args);
    }
  });
  if (navigator.sendBeacon) navigator.sendBeacon = function (url) {
    state.external.push('beacon-blocked ' + String(url));
    return true;
  };
  document.addEventListener('securitypolicyviolation', function (event) {
    state.violations.push(event.violatedDirective + ' ' + event.blockedURI);
  });
})();
