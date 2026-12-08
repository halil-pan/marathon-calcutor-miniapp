const fontFaces = require('./assets/hampe/font-faces');
const { createLanguageSettings } = require('./i18n/index');

// Decode the compact font assets before passing WOFF data URLs to WeChat.
const fontAlphabet = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz!#$%&()*+-;<=>?@^_`{|}~';
function fontData(data) {
  const bytes = new Uint8Array(Math.floor(data.length * 4 / 5));
  for (let offset = 0, index = 0; offset < data.length; offset += 5, index += 4) {
    let word = 0;
    for (let digit = 0; digit < 5; digit++) {
      word = word * 85 + fontAlphabet.indexOf(data[offset + digit] ?? '~');
    }
    bytes[index] = word >>> 24;
    bytes[index + 1] = word >>> 16;
    bytes[index + 2] = word >>> 8;
    bytes[index + 3] = word;
  }
  return wx.arrayBufferToBase64(bytes.buffer);
}

App({
  onLaunch() {
    this.languageSettings = createLanguageSettings(wx);
    if (typeof wx.arrayBufferToBase64 !== 'function') return;
    for (const [family, weight, data] of fontFaces) {
      wx.loadFontFace({
        global: true,
        family,
        source: `url("data:font/woff;base64,${fontData(data)}")`,
        desc: { weight },
        scopes: ['webview'],
        // Keep rendering with the system fallback if a client cannot load a face.
        fail() {}
      });
    }
  }
});
