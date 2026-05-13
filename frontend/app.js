const API_BASE_URL = "http://127.0.0.1:8000";

const htmlInput = document.querySelector("#htmlInput");
const fileInput = document.querySelector("#fileInput");
const htmlModeButton = document.querySelector("#htmlModeButton");
const fileModeButton = document.querySelector("#fileModeButton");
const htmlSource = document.querySelector("#htmlSource");
const fileSource = document.querySelector("#fileSource");
const fileDropZone = document.querySelector("#fileDropZone");
const convertHtmlButton = document.querySelector("#convertHtmlButton");
const convertFileButton = document.querySelector("#convertFileButton");
const newButton = document.querySelector("#newButton");
const copyButton = document.querySelector("#copyButton");
const downloadButton = document.querySelector("#downloadButton");
const backendStatus = document.querySelector("#backendStatus");
const resultMeta = document.querySelector("#resultMeta");
const statusMessage = document.querySelector("#statusMessage");
const markdownOutput = document.querySelector("#markdownOutput");
const outputPanel = document.querySelector(".output-panel");

let currentMarkdown = "";
let currentFilename = "converted.md";
let isLoading = false;
let activeSource = "html";

htmlModeButton.addEventListener("click", () => setSourceMode("html"));
fileModeButton.addEventListener("click", () => setSourceMode("file"));
htmlModeButton.addEventListener("keydown", handleSourceModeKeydown);
fileModeButton.addEventListener("keydown", handleSourceModeKeydown);
convertHtmlButton.addEventListener("click", convertHtml);
convertFileButton.addEventListener("click", convertFile);
newButton.addEventListener("click", startNewConversion);
copyButton.addEventListener("click", copyMarkdown);
downloadButton.addEventListener("click", downloadMarkdown);
htmlInput.addEventListener("input", () => clearFieldError(htmlInput));
fileInput.addEventListener("change", () => clearFieldError(fileInput));
fileDropZone.addEventListener("dragenter", handleFileDrag);
fileDropZone.addEventListener("dragover", handleFileDrag);
fileDropZone.addEventListener("dragleave", clearFileDrag);
fileDropZone.addEventListener("drop", handleFileDrop);
document.addEventListener("keydown", handleKeyboardShortcut);

checkBackendHealth();
updateResultMeta();

function setSourceMode(source) {
  activeSource = source;
  const isHtml = source === "html";

  htmlSource.hidden = !isHtml;
  fileSource.hidden = isHtml;
  htmlModeButton.classList.toggle("is-active", isHtml);
  fileModeButton.classList.toggle("is-active", !isHtml);
  htmlModeButton.setAttribute("aria-selected", String(isHtml));
  fileModeButton.setAttribute("aria-selected", String(!isHtml));
  focusActiveSource();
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
    currentFilename = data.filename || "converted.md";
    markdownOutput.textContent = currentMarkdown;
    statusMessage.textContent = "Conversion complete.";
    statusMessage.className = "status-message status-message-success";
    updateResultMeta();
    updateOutputButtons();
    revealOutput();
  } catch (error) {
    showError(friendlyErrorMessage(error));
  } finally {
    setLoading(false);
  }
}

async function parseResponse(response, fallbackMessage) {
  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.error || data.detail || fallbackMessage);
  }

  return data;
}

async function copyMarkdown() {
  if (!currentMarkdown) {
    return;
  }

  try {
    await navigator.clipboard.writeText(currentMarkdown);
    statusMessage.textContent = "Markdown copied.";
    statusMessage.className = "status-message status-message-success";
  } catch {
    showError("Clipboard access was blocked by the browser.");
  }
}

function downloadMarkdown() {
  if (!currentMarkdown) {
    return;
  }

  const blob = new Blob([currentMarkdown], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = currentFilename;
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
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

function updateOutputButtons() {
  const hasOutput = currentMarkdown.length > 0;
  document.body.toggleAttribute("data-has-output", hasOutput);
  newButton.disabled = isLoading || !hasOutput;
  copyButton.disabled = isLoading || !hasOutput;
  downloadButton.disabled = isLoading || !hasOutput;
}

function startNewConversion() {
  currentMarkdown = "";
  currentFilename = "converted.md";
  htmlInput.value = "";
  fileInput.value = "";
  clearFieldError(htmlInput);
  clearFieldError(fileInput);
  markdownOutput.textContent = "";
  markdownOutput.scrollTop = 0;
  statusMessage.textContent = "";
  statusMessage.className = "status-message";
  updateResultMeta();
  updateOutputButtons();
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
  const target = activeSource === "html" ? htmlInput : fileInput;
  const behavior = prefersReducedMotion() ? "auto" : "smooth";

  target.focus({ preventScroll: true });
  target.scrollIntoView({ block: "nearest", behavior });
}

function handleKeyboardShortcut(event) {
  if (!(event.metaKey || event.ctrlKey) || event.key !== "Enter" || isLoading) {
    return;
  }

  event.preventDefault();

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
  setSourceMode(activeSource === "html" ? "file" : "html");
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
  if (!currentMarkdown) {
    resultMeta.textContent = "";
    return;
  }

  const lines = currentMarkdown.split("\n").length;
  const bytes = new TextEncoder().encode(currentMarkdown).length;
  resultMeta.textContent = `${currentFilename} / ${lines} lines / ${formatBytes(bytes)}`;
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
