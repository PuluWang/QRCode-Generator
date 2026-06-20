(function (window, document) {
  "use strict";

  const form = document.querySelector("#qrForm");
  const input = document.querySelector("#urlInput");
  const message = document.querySelector("#message");
  const frame = document.querySelector("#qrFrame");
  const emptyState = document.querySelector("#emptyState");
  const downloadBtn = document.querySelector("#downloadBtn");
  const clearBtn = document.querySelector("#clearBtn");
  const moduleStyle = document.querySelector("#moduleStyle");
  const qrSize = document.querySelector("#qrSize");
  const darkColor = document.querySelector("#darkColor");
  const lightColor = document.querySelector("#lightColor");
  const colorPickerButtons = document.querySelectorAll("[data-color-target]");

  let qrCanvas = null;
  let currentUrl = "";

  function normalizeUrl(value) {
    const trimmed = value.trim();
    if (!trimmed) return "";
    return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  }

  function setMessage(text, isError = false) {
    message.textContent = text;
    message.classList.toggle("error", isError);
  }

  function getStyleOptions() {
    return {
      moduleStyle: moduleStyle.value,
      size: qrSize.value,
      darkColor: darkColor.value,
      lightColor: lightColor.value
    };
  }

  function renderQr(url) {
    if (qrCanvas) {
      qrCanvas.remove();
    }

    emptyState.hidden = true;
    qrCanvas = document.createElement("canvas");
    window.QrRenderer.drawQrToCanvas(qrCanvas, url, getStyleOptions());
    frame.appendChild(qrCanvas);
    downloadBtn.disabled = false;
  }

  function refreshQrStyle() {
    if (!currentUrl) return;

    renderQr(currentUrl);
    const contrast = window.QrRenderer.colorDistance(darkColor.value, lightColor.value);
    if (contrast < 120) {
      setMessage("前景色和背景色太接近，可能影响扫码。", true);
      return;
    }

    setMessage(`已生成：${currentUrl}`);
  }

  function handleSubmit(event) {
    event.preventDefault();
    const url = normalizeUrl(input.value);

    try {
      new URL(url);
      currentUrl = url;
      renderQr(url);
      setMessage(`已生成：${url}`);
    } catch (error) {
      setMessage(error.message || "请输入有效的网址。", true);
      input.focus();
    }
  }

  function downloadQr() {
    if (!qrCanvas) return;

    const link = document.createElement("a");
    link.download = "qrcode.png";
    link.href = qrCanvas.toDataURL("image/png");
    link.click();
  }

  function clearQr() {
    input.value = "";
    if (qrCanvas) {
      qrCanvas.remove();
      qrCanvas = null;
    }
    currentUrl = "";
    emptyState.hidden = false;
    downloadBtn.disabled = true;
    setMessage("支持 http、https，也可以输入不带协议的网址。");
    input.focus();
  }

  async function pickColor(targetInput) {
    if (!window.EyeDropper) {
      targetInput.click();
      return;
    }

    try {
      const picker = new window.EyeDropper();
      const result = await picker.open();
      targetInput.value = result.sRGBHex;
      refreshQrStyle();
    } catch (error) {
      if (error.name !== "AbortError") {
        setMessage("取色失败，请使用颜色面板选择。", true);
      }
    }
  }

  function handlePickerClick(event) {
    const targetId = event.currentTarget.dataset.colorTarget;
    const targetInput = document.querySelector(`#${targetId}`);
    if (!targetInput) return;
    pickColor(targetInput);
  }

  function bindEvents() {
    form.addEventListener("submit", handleSubmit);
    downloadBtn.addEventListener("click", downloadQr);
    clearBtn.addEventListener("click", clearQr);
    colorPickerButtons.forEach((button) => {
      button.addEventListener("click", handlePickerClick);
    });

    [moduleStyle, qrSize, darkColor, lightColor].forEach((control) => {
      control.addEventListener("input", refreshQrStyle);
      control.addEventListener("change", refreshQrStyle);
    });
  }

  bindEvents();
})(window, document);
