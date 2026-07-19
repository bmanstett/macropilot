/* MacroPilot — boot. Kicks off the app once the DOM is ready. */
(function () {
  'use strict';
  function start() {
    App.init().catch((err) => {
      console.error('MacroPilot failed to start:', err);
      var main = document.getElementById('main');
      if (main) {
        main.innerHTML =
          '<div class="card notice danger"><h2>MacroPilot could not start</h2>' +
          '<p class="small">' + String(err && err.message || err).replace(/</g, '&lt;') + '</p>' +
          '<button class="btn btn-primary" onclick="location.reload()">Reload</button></div>';
      }
    });
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start);
  } else {
    start();
  }
})();
