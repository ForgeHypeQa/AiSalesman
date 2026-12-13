/*
 * AiSalesman website chat.
 * Add to any page:  <script src="https://YOUR-APP/widget.js" data-key="wk_..." async></script>
 * It adds a round chat button; tapping it opens the chat window (loaded only when first opened).
 */
(function () {
  var script = document.currentScript;
  if (!script || window.__aisalesmanChat) return;
  var key = script.getAttribute('data-key');
  if (!key) return;
  window.__aisalesmanChat = true;

  var origin = new URL(script.src, location.href).origin;
  var color = script.getAttribute('data-color') || '#FF5D00';
  var open = false;
  var frame = null;

  var button = document.createElement('button');
  button.type = 'button';
  button.setAttribute('aria-label', 'Chat with us');
  button.setAttribute('aria-expanded', 'false');
  button.style.cssText =
    'position:fixed;right:16px;bottom:16px;z-index:2147483000;width:56px;height:56px;border-radius:50%;border:0;' +
    'cursor:pointer;box-shadow:0 6px 20px rgba(0,0,0,.25);display:flex;align-items:center;justify-content:center;' +
    'color:#020102;background:' + color;
  var chatIcon =
    '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/></svg>';
  var closeIcon =
    '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
  button.innerHTML = chatIcon;

  function toggle() {
    open = !open;
    if (open && !frame) {
      frame = document.createElement('iframe');
      frame.src = origin + '/widget/' + encodeURIComponent(key);
      frame.title = 'Chat with us';
      frame.style.cssText =
        'position:fixed;right:16px;bottom:84px;z-index:2147483000;border:0;border-radius:14px;background:#fff;' +
        'width:min(380px,calc(100vw - 32px));height:min(560px,calc(100dvh - 104px));box-shadow:0 12px 40px rgba(0,0,0,.28)';
      document.body.appendChild(frame);
    }
    if (frame) frame.style.display = open ? 'block' : 'none';
    button.innerHTML = open ? closeIcon : chatIcon;
    button.setAttribute('aria-label', open ? 'Close chat' : 'Chat with us');
    button.setAttribute('aria-expanded', open ? 'true' : 'false');
  }

  button.addEventListener('click', toggle);
  document.addEventListener('keydown', function (event) {
    if (event.key === 'Escape' && open) toggle();
  });
  (document.body || document.documentElement).appendChild(button);
})();
