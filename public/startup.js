// Kept as a classic script so it can report failures before the module runs.
(function () {
  var panel = document.getElementById('startup');
  var version = /(?:Chrome|Version)\/(\d+)/.exec(navigator.userAgent.replace(/Version\/\S+ /,''));
  var night = false;
  try {
    night = window.Connect && window.Connect.systemTheme && window.Connect.systemTheme() === 'dark';
  } catch (e) {}
  if (!night && window.matchMedia) night = matchMedia('(prefers-color-scheme: dark)').matches;
  if (night) {
    document.documentElement.dataset.mode = 'dark';
    panel.style.background = '#12223c';
    panel.style.borderColor = '#1f3454';
    panel.style.color = '#ecf3ff';
    document.getElementById('boot-message').style.color = '#91a6c7';
    document.getElementById('boot-detail').style.color = '#91a6c7';
  }
  var ready = false;
  function fail(code) {
    if (ready && code !== 'UI') return;
    clearTimeout(timer);
    panel.hidden = false;
    document.getElementById('boot-message').textContent = code === 'DATA'
      ? '无法读取本机数据。请检查可用空间，保留应用数据后重试。'
      : '页面加载失败。请重试，仍然失败时请更新系统 WebView 或浏览器。';
    document.getElementById('boot-detail').textContent = code + (version ? ' · 内核 ' + version[1] : '');
    document.getElementById('boot-retry').hidden = false;
    document.getElementById('boot-reset').hidden = false;
  }
  var timer = setTimeout(function () { fail('TIME'); },12000);
  document.getElementById('boot-retry').onclick = function () { location.reload(); };
  document.getElementById('boot-reset').onclick = function () {
    if (!confirm('将清除本机的课表、快递、提醒与设置，且无法恢复。确定继续？')) return;
    try { if (window.Connect && window.Connect.clearWebData) window.Connect.clearWebData(); } catch (e) {}
    try { if (window.Connect && window.Connect.schedule) window.Connect.schedule('[]'); } catch (e) {}
    var finished = false;
    function done() {
      if (finished) return;
      finished = true;
      location.reload();
    }
    try {
      var request = indexedDB.deleteDatabase('keyval-store');
      request.onsuccess = done;
      request.onerror = done;
      request.onblocked = done;
      setTimeout(done, 2000);
    } catch (e) {
      done();
    }
  };
  window.addEventListener('error',function (e) {
    if (e.target && e.target.tagName === 'SCRIPT') fail('JS');
    else if (e.message) fail('START');
  },true);
  window.startupFailed = fail;
  window.startupReady = function () {
    ready = true;
    clearTimeout(timer);
    panel.hidden = true;
  };
})();
