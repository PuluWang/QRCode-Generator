(function (window) {
  "use strict";

  function hexToRgb(hex) {
    const normalized = hex.replace("#", "");
    const value = parseInt(normalized, 16);

    return {
      r: (value >> 16) & 255,
      g: (value >> 8) & 255,
      b: value & 255
    };
  }

  function colorDistance(a, b) {
    const first = hexToRgb(a);
    const second = hexToRgb(b);
    const r = first.r - second.r;
    const g = first.g - second.g;
    const bDiff = first.b - second.b;

    return Math.sqrt(r * r + g * g + bDiff * bDiff);
  }

  function drawRoundRect(context, x, y, width, height, radius) {
    const r = Math.min(radius, width / 2, height / 2);

    context.beginPath();
    context.moveTo(x + r, y);
    context.lineTo(x + width - r, y);
    context.quadraticCurveTo(x + width, y, x + width, y + r);
    context.lineTo(x + width, y + height - r);
    context.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
    context.lineTo(x + r, y + height);
    context.quadraticCurveTo(x, y + height, x, y + height - r);
    context.lineTo(x, y + r);
    context.quadraticCurveTo(x, y, x + r, y);
    context.closePath();
    context.fill();
  }

  function drawModule(context, x, y, scale, style) {
    if (style === "dots") {
      context.beginPath();
      context.arc(x + scale / 2, y + scale / 2, scale * 0.42, 0, Math.PI * 2);
      context.fill();
      return;
    }

    if (style === "rounded") {
      drawRoundRect(context, x + scale * 0.07, y + scale * 0.07, scale * 0.86, scale * 0.86, scale * 0.22);
      return;
    }

    context.fillRect(x, y, scale, scale);
  }

  function drawQrToCanvas(canvas, text, options = {}) {
    const modules = window.QrEncoder.createQrMatrix(text);
    const quiet = 4;
    const targetSize = Number(options.size) || 900;
    const scale = Math.floor(targetSize / (modules.length + quiet * 2));
    const size = (modules.length + quiet * 2) * scale;
    const context = canvas.getContext("2d");
    const darkColor = options.darkColor || "#111827";
    const lightColor = options.lightColor || "#ffffff";
    const moduleStyle = options.moduleStyle || "square";

    canvas.width = size;
    canvas.height = size;
    context.fillStyle = lightColor;
    context.fillRect(0, 0, size, size);
    context.fillStyle = darkColor;

    for (let y = 0; y < modules.length; y++) {
      for (let x = 0; x < modules.length; x++) {
        if (modules[y][x]) {
          drawModule(context, (x + quiet) * scale, (y + quiet) * scale, scale, moduleStyle);
        }
      }
    }
  }

  window.QrRenderer = {
    colorDistance,
    drawQrToCanvas
  };
})(window);
