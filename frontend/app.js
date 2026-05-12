const API_BASE_URL = "http://127.0.0.1:8000";

const htmlInput = document.querySelector("#htmlInput");
const fileInput = document.querySelector("#fileInput");
const convertHtmlButton = document.querySelector("#convertHtmlButton");
const convertFileButton = document.querySelector("#convertFileButton");
const copyButton = document.querySelector("#copyButton");
const downloadButton = document.querySelector("#downloadButton");
const statusMessage = document.querySelector("#statusMessage");
const markdownOutput = document.querySelector("#markdownOutput");

let currentMarkdown = "";
let currentFilename = "converted.md";
let isLoading = false;

convertHtmlButton.addEventListener("click", convertHtml);
convertFileButton.addEventListener("click", convertFile);
copyButton.addEventListener("click", copyMarkdown);
downloadButton.addEventListener("click", downloadMarkdown);

async function convertHtml() {
  const html = htmlInput.value;

  if (!html.trim()) {
    showError("Paste some HTML before converting.");
    htmlInput.focus();
    return;
  }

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
    showError("Choose a file before converting.");
    fileInput.focus();
    return;
  }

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
    updateOutputButtons();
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
  copyButton.disabled = isLoading || !hasOutput;
  downloadButton.disabled = isLoading || !hasOutput;
}

function showError(message) {
  statusMessage.textContent = message;
  statusMessage.className = "status-message status-message-error";
}

function friendlyErrorMessage(error) {
  if (error instanceof TypeError) {
    return "Could not reach the local backend at 127.0.0.1:8000.";
  }

  return error.message || "Conversion failed.";
}
