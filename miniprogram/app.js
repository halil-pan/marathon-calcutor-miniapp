const fontFaces = require('./assets/hampe/font-faces');

App({
  onLaunch() {
    for (const [family, weight, data] of fontFaces) {
      wx.loadFontFace({
        global: true,
        family,
        source: `url("data:font/woff;base64,${data}")`,
        desc: { weight },
        scopes: ['webview'],
        // Keep rendering with the system fallback if a client cannot load a face.
        fail() {}
      });
    }
  }
});
