# Anything to Markdown

A local-only Markdown workbench with a FastAPI backend, Microsoft MarkItDown conversion, Markdown-to-HTML preview, and a plain HTML/CSS/JavaScript frontend.

## Supported v1 Inputs

- Pasted HTML text
- Pasted Markdown text for rendered HTML preview
- `.pdf`
- `.doc`
- `.docx`
- `.ppt`
- `.pptx`
- `.xls`
- `.xlsx`
- `.html`
- `.htm`

The backend only accepts uploaded files, pasted HTML, and pasted Markdown. It does not expose URL conversion, does not accept arbitrary local paths, and binds to `127.0.0.1`.

## Setup

From the project root:

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn main:app --host 127.0.0.1 --port 8000 --reload
```

In a second terminal:

```bash
cd frontend
python3 -m http.server 5500
```

Then open:

```text
http://127.0.0.1:5500
```

## Tests

From the project root:

```bash
backend/.venv/bin/python -m unittest discover -s backend/tests
```

Or from `backend/`:

```bash
.venv/bin/python -m unittest discover tests
```

## API

### `GET /health`

Returns:

```json
{ "status": "ok" }
```

### `POST /convert/html`

Accepts:

```json
{
  "html": "<h1>Hello</h1>"
}
```

Returns:

```json
{
  "markdown": "# Hello",
  "filename": "converted.md"
}
```

### `POST /convert/file`

Accepts `multipart/form-data` with field name `file`.

Returns:

```json
{
  "markdown": "...",
  "filename": "original-filename.md"
}
```

### `POST /convert/markdown`

Accepts:

```json
{
  "markdown": "# Hello"
}
```

Returns sanitized rendered HTML:

```json
{
  "html": "<h1>Hello</h1>\n",
  "filename": "converted.html"
}
```

## Limits and Safety

- Maximum uploaded file size: 50MB.
- Maximum pasted HTML or Markdown input size: 50MB.
- Unsupported file extensions return HTTP 400.
- Oversized uploads return HTTP 413.
- Conversion failures return HTTP 500.
- Markdown preview HTML is sanitized before it is returned to the browser.
- Error responses do not include local file paths.
- CORS is restricted to localhost origins on ports `5500` and `8000`.
