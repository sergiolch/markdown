const API_BASE_URL = "http://127.0.0.1:8000";
const MARKDOWN_RENDER_DELAY_MS = 300;
const SOURCE_MODES = ["html", "file", "markdown"];

const htmlInput = document.querySelector("#htmlInput");
const fileInput = document.querySelector("#fileInput");
const markdownInput = document.querySelector("#markdownInput");
const htmlModeButton = document.querySelector("#htmlModeButton");
const fileModeButton = document.querySelector("#fileModeButton");
const markdownModeButton = document.querySelector("#markdownModeButton");
const htmlSource = document.querySelector("#htmlSource");
const fileSource = document.querySelector("#fileSource");
const markdownSource = document.querySelector("#markdownSource");
const fileDropZone = document.querySelector("#fileDropZone");
const convertHtmlButton = document.querySelector("#convertHtmlButton");
const convertFileButton = document.querySelector("#convertFileButton");
const newButton = document.querySelector("#newButton");
const copyButton = document.querySelector("#copyButton");
const downloadButton = document.querySelector("#downloadButton");
const backendStatus = document.querySelector("#backendStatus");
const resultMeta = document.querySelector("#resultMeta");
const statusMessage = document.querySelector("#statusMessage");
const outputTitle = document.querySelector("#output-title");
const markdownOutput = document.querySelector("#markdownOutput");
const htmlPreview = document.querySelector("#htmlPreview");
const outputPanel = document.querySelector(".output-panel");

let currentMarkdown = "";
let currentMarkdownFilename = "converted.md";
let currentHtml = "";
let currentHtmlFilename = "converted.html";
let isLoading = false;
let activeSource = "html";
let markdownRenderTimer = 0;
let markdownRequestController = null;
let markdownRequestSerial = 0;

htmlModeButton.addEventListener("click", () => setSourceMode("html"));
fileModeButton.addEventListener("click", () => setSourceMode("file"));
markdownModeButton.addEventListener("click", () => setSourceMode("markdown"));
htmlModeButton.addEventListener("keydown", handleSourceModeKeydown);
fileModeButton.addEventListener("keydown", handleSourceModeKeydown);
markdownModeButton.addEventListener("keydown", handleSourceModeKeydown);
convertHtmlButton.addEventListener("click", convertHtml);
convertFileButton.addEventListener("click", convertFile);
newButton.addEventListener("click", startNewConversion);
copyButton.addEventListener("click", copyOutput);
downloadButton.addEventListener("click", downloadOutput);
htmlInput.addEventListener("input", () => clearFieldError(htmlInput));
markdownInput.addEventListener("input", handleMarkdownInput);
fileInput.addEventListener("change", () => clearFieldError(fileInput));
fileDropZone.addEventListener("dragenter", handleFileDrag);
fileDropZone.addEventListener("dragover", handleFileDrag);
fileDropZone.addEventListener("dragleave", clearFileDrag);
fileDropZone.addEventListener("drop", handleFileDrop);
document.addEventListener("keydown", handleKeyboardShortcut);

checkBackendHealth();
updateOutputView();

function setSourceMode(source) {
  if (!SOURCE_MODES.includes(source)) {
    return;
  }

  activeSource = source;
  const isHtml = source === "html";
  const isFile = source === "file";
  const isMarkdown = source === "markdown";

  htmlSource.hidden = !isHtml;
  fileSource.hidden = !isFile;
  markdownSource.hidden = !isMarkdown;
  setTabState(htmlModeButton, isHtml);
  setTabState(fileModeButton, isFile);
  setTabState(markdownModeButton, isMarkdown);
  document.body.dataset.source = source;

  if (!isMarkdown) {
    cancelPendingMarkdownRender();
  } else if (markdownInput.value.trim() && !currentHtml) {
    scheduleMarkdownPreview();
  }

  updateOutputView();
  focusActiveSource();
}

function setTabState(button, isActive) {
  button.classList.toggle("is-active", isActive);
  button.setAttribute("aria-selected", String(isActive));
}

async function convertHtml() {
  const html = htmlInput.value;

  if (!html.trim()) {
    showError("Paste some HTML before converting.", htmlInput);
    htmlInput.focus();
    return;
  }

  clearFieldError(htmlInput);

  await runConversion(async () => {
    const response = await fetch(`${API_BASE_URL}/convert/html`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ html }),
    });

    return parseResponse(response, "HTML conversion failed.");
  }, "Converting HTML...");
}

async function convertFile() {
  const file = fileInput.files[0];

  if (!file) {
    showError("Choose a file before converting.", fileInput);
    fileInput.focus();
    return;
  }

  clearFieldError(fileInput);

  const formData = new FormData();
  formData.append("file", file);

  await runConversion(async () => {
    const response = await fetch(`${API_BASE_URL}/convert/file`, {
      method: "POST",
      body: formData,
    });

    return parseResponse(response, "File conversion failed.");
  }, "Converting file...");
}

async function runConversion(request, loadingMessage) {
  setLoading(true, loadingMessage);

  try {
    const data = await request();
    currentMarkdown = data.markdown || "";
    currentMarkdownFilename = data.filename || "converted.md";
    markdownOutput.textContent = currentMarkdown;
    statusMessage.textContent = "Conversion complete.";
    statusMessage.className = "status-message status-message-success";
    updateOutputView();
    revealOutput();
  } catch (error) {
    showError(friendlyErrorMessage(error));
  } finally {
    setLoading(false);
  }
}

function handleMarkdownInput() {
  clearFieldError(markdownInput);
  scheduleMarkdownPreview();
}

function scheduleMarkdownPreview() {
  window.clearTimeout(markdownRenderTimer);
  markdownRenderTimer = 0;

  if (markdownRequestController) {
    markdownRequestController.abort();
    markdownRequestController = null;
    markdownRequestSerial += 1;
  }

  if (!markdownInput.value.trim()) {
    currentHtml = "";
    currentHtmlFilename = "converted.html";
    htmlPreview.innerHTML = "";
    statusMessage.textContent = "";
    statusMessage.className = "status-message";
    updateOutputView();
    return;
  }

  statusMessage.textContent = "Rendering preview...";
  statusMessage.className = "status-message";
  markdownRenderTimer = window.setTimeout(renderMarkdownPreview, MARKDOWN_RENDER_DELAY_MS);
  updateOutputButtons();
}

async function renderMarkdownPreview() {
  window.clearTimeout(markdownRenderTimer);
  markdownRenderTimer = 0;

  const markdown = markdownInput.value;
  if (!markdown.trim()) {
    currentHtml = "";
    currentHtmlFilename = "converted.html";
    htmlPreview.innerHTML = "";
    statusMessage.textContent = "";
    statusMessage.className = "status-message";
    updateOutputView();
    return;
  }

  if (markdownRequestController) {
    markdownRequestController.abort();
    markdownRequestController = null;
  }

  const requestId = markdownRequestSerial + 1;
  markdownRequestSerial = requestId;
  const controller = new AbortController();
  markdownRequestController = controller;

  if (activeSource === "markdown") {
    statusMessage.textContent = "Rendering preview...";
    statusMessage.className = "status-message";
  }

  try {
    const response = await fetch(`${API_BASE_URL}/convert/markdown`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ markdown }),
      signal: controller.signal,
    });
    const data = await parseResponse(response, "Markdown rendering failed.");

    if (requestId !== markdownRequestSerial) {
      return;
    }

    currentHtml = data.html || "";
    currentHtmlFilename = data.filename || "converted.html";
    htmlPreview.innerHTML = currentHtml;
    enhancePreviewCodeBlocks();

    if (activeSource === "markdown") {
      statusMessage.textContent = "Preview updated.";
      statusMessage.className = "status-message status-message-success";
      updateOutputView();
      revealOutput();
    }
  } catch (error) {
    if (error.name === "AbortError" || requestId !== markdownRequestSerial) {
      return;
    }

    if (activeSource === "markdown") {
      showError(friendlyErrorMessage(error), markdownInput);
    }
  } finally {
    if (requestId === markdownRequestSerial) {
      markdownRequestController = null;
      updateOutputButtons();
    }
  }
}

function cancelPendingMarkdownRender() {
  window.clearTimeout(markdownRenderTimer);
  markdownRenderTimer = 0;

  if (markdownRequestController) {
    markdownRequestController.abort();
    markdownRequestController = null;
  }

  markdownRequestSerial += 1;
}

function enhancePreviewCodeBlocks() {
  htmlPreview.querySelectorAll("pre").forEach((pre) => {
    if (pre.closest(".code-block-wrapper")) {
      return;
    }

    const codeText = pre.querySelector("code")?.textContent ?? pre.textContent ?? "";

    if (!codeText) {
      return;
    }

    const wrapper = document.createElement("div");
    wrapper.className = "code-block-wrapper";

    pre.classList.add("code-block");
    pre.before(wrapper);
    wrapper.append(createCodeCopyButton(codeText), pre);
  });
}

function createCodeCopyButton(codeText) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "code-copy-button";
  button.setAttribute("aria-label", "Copy code block");
  button.title = "Copy code";
  button.innerHTML = `
    <svg class="copy-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <rect x="9" y="9" width="10" height="10" rx="2"></rect>
      <path d="M5 15V7a2 2 0 0 1 2-2h8"></path>
    </svg>
    <svg class="check-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d="m6 12 4 4 8-8"></path>
    </svg>
  `;

  button.addEventListener("click", async (event) => {
    event.preventDefault();
    event.stopPropagation();

    try {
      await navigator.clipboard.writeText(codeText);
      button.classList.add("is-copied");
      button.setAttribute("aria-label", "Code copied");
      button.title = "Copied";

      window.setTimeout(() => {
        button.classList.remove("is-copied");
        button.setAttribute("aria-label", "Copy code block");
        button.title = "Copy code";
      }, 1400);
    } catch {
      showError("Clipboard access was blocked by the browser.");
    }
  });

  return button;
}

async function parseResponse(response, fallbackMessage) {
  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.error || data.detail || fallbackMessage);
  }

  return data;
}

async function copyOutput() {
  const output = getActiveOutput();
  if (!output.content) {
    return;
  }

  try {
    await navigator.clipboard.writeText(output.content);
    statusMessage.textContent = `${output.label} copied.`;
    statusMessage.className = "status-message status-message-success";
  } catch {
    showError("Clipboard access was blocked by the browser.");
  }
}

function downloadOutput() {
  const output = getActiveOutput();
  if (!output.content) {
    return;
  }

  const blob = new Blob([output.content], { type: output.mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = output.filename;
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function getActiveOutput() {
  if (activeSource === "markdown") {
    return {
      content: currentHtml,
      filename: currentHtmlFilename,
      label: "HTML",
      mimeType: "text/html;charset=utf-8",
    };
  }

  return {
    content: currentMarkdown,
    filename: currentMarkdownFilename,
    label: "Markdown",
    mimeType: "text/markdown;charset=utf-8",
  };
}

function setLoading(nextLoading, message = "") {
  isLoading = nextLoading;
  document.body.toggleAttribute("data-loading", isLoading);
  convertHtmlButton.disabled = isLoading;
  convertFileButton.disabled = isLoading;

  if (isLoading) {
    statusMessage.textContent = message;
    statusMessage.className = "status-message";
  }

  updateOutputButtons();
}

function updateOutputView() {
  const isPreviewMode = activeSource === "markdown";

  markdownOutput.hidden = isPreviewMode;
  htmlPreview.hidden = !isPreviewMode;
  outputTitle.textContent = isPreviewMode ? "HTML Preview" : "Markdown Result";
  newButton.textContent = isPreviewMode ? "Clear" : "New conversion";
  downloadButton.textContent = isPreviewMode ? "Download .html" : "Download .md";
  updateResultMeta();
  updateOutputButtons();
}

function updateOutputButtons() {
  const hasOutput = getActiveOutput().content.length > 0;
  document.body.toggleAttribute("data-has-output", hasOutput);
  newButton.disabled = isLoading || !hasOutput;
  copyButton.disabled = isLoading || !hasOutput;
  downloadButton.disabled = isLoading || !hasOutput;
}

function startNewConversion() {
  cancelPendingMarkdownRender();
  currentMarkdown = "";
  currentMarkdownFilename = "converted.md";
  currentHtml = "";
  currentHtmlFilename = "converted.html";
  htmlInput.value = "";
  markdownInput.value = "";
  fileInput.value = "";
  clearFieldError(htmlInput);
  clearFieldError(markdownInput);
  clearFieldError(fileInput);
  markdownOutput.textContent = "";
  markdownOutput.scrollTop = 0;
  htmlPreview.innerHTML = "";
  htmlPreview.scrollTop = 0;
  statusMessage.textContent = "";
  statusMessage.className = "status-message";
  updateOutputView();
  focusActiveSource();
}

function showError(message, field = null) {
  if (field) {
    field.setAttribute("aria-invalid", "true");
  }

  statusMessage.textContent = message;
  statusMessage.className = "status-message status-message-error";
}

function clearFieldError(field) {
  field.removeAttribute("aria-invalid");
}

function friendlyErrorMessage(error) {
  if (error instanceof TypeError) {
    return "Could not reach the local backend at 127.0.0.1:8000.";
  }

  return error.message || "Conversion failed.";
}

function focusActiveSource() {
  const sourceTargets = {
    html: htmlInput,
    file: fileInput,
    markdown: markdownInput,
  };
  const behavior = prefersReducedMotion() ? "auto" : "smooth";
  const target = sourceTargets[activeSource];

  target.focus({ preventScroll: true });
  target.scrollIntoView({ block: "nearest", behavior });
}

function handleKeyboardShortcut(event) {
  if (!(event.metaKey || event.ctrlKey) || event.key !== "Enter") {
    return;
  }

  event.preventDefault();

  if (activeSource === "markdown") {
    renderMarkdownPreview();
    return;
  }

  if (isLoading) {
    return;
  }

  if (activeSource === "html") {
    convertHtml();
  } else {
    convertFile();
  }
}

function handleSourceModeKeydown(event) {
  if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") {
    return;
  }

  event.preventDefault();

  const currentIndex = SOURCE_MODES.indexOf(activeSource);
  const direction = event.key === "ArrowRight" ? 1 : -1;
  const nextIndex = (currentIndex + direction + SOURCE_MODES.length) % SOURCE_MODES.length;
  setSourceMode(SOURCE_MODES[nextIndex]);
}

function handleFileDrag(event) {
  event.preventDefault();
  fileDropZone.classList.add("is-dragging");
}

function clearFileDrag() {
  fileDropZone.classList.remove("is-dragging");
}

function handleFileDrop(event) {
  event.preventDefault();
  clearFileDrag();

  const file = event.dataTransfer.files[0];

  if (!file) {
    return;
  }

  const transfer = new DataTransfer();
  transfer.items.add(file);
  fileInput.files = transfer.files;
  clearFieldError(fileInput);
}

async function checkBackendHealth() {
  setBackendStatus("Checking backend", "muted");

  try {
    const response = await fetch(`${API_BASE_URL}/health`);
    const data = await response.json().catch(() => ({}));

    if (!response.ok || data.status !== "ok") {
      throw new Error("Backend did not report ready.");
    }

    setBackendStatus("Backend ready", "ok");
  } catch {
    setBackendStatus("Backend offline", "error");
  }
}

function setBackendStatus(message, tone) {
  backendStatus.textContent = message;
  backendStatus.className = "status-chip";
  backendStatus.classList.add(`status-chip-${tone}`);
}

function updateResultMeta() {
  const output = getActiveOutput();
  if (!output.content) {
    resultMeta.textContent = "";
    return;
  }

  const lines = output.content.split("\n").length;
  const bytes = new TextEncoder().encode(output.content).length;
  resultMeta.textContent = `${output.filename} / ${lines} lines / ${formatBytes(bytes)}`;
}

function formatBytes(bytes) {
  if (bytes < 1024) {
    return `${bytes} B`;
  }

  return `${(bytes / 1024).toFixed(1)} KB`;
}

function revealOutput() {
  if (!window.matchMedia("(max-width: 860px)").matches) {
    return;
  }

  const behavior = prefersReducedMotion() ? "auto" : "smooth";
  outputPanel.scrollIntoView({ block: "start", behavior });
}

function prefersReducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}
