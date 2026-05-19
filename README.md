# Anything to Markdown

Anything to Markdown is a local Markdown workbench with a FastAPI backend,
Microsoft MarkItDown conversion, Markdown-to-HTML preview, and a plain
HTML/CSS/JavaScript frontend.

It is designed for workstation use: run it locally, convert documents or pasted
text, preview Markdown safely, and copy or save the result.

## Features

- Convert pasted HTML to Markdown.
- Render pasted Markdown to sanitized HTML preview.
- Convert uploaded `.pdf`, `.doc`, `.docx`, `.ppt`, `.pptx`, `.xls`, `.xlsx`,
  `.html`, and `.htm` files to Markdown.
- Run backend and frontend services with a single local script.
- Keep generated logs, uploads, temporary files, and browser artifacts out of
  Git.

## Security Posture

The backend only accepts uploaded files, pasted HTML, and pasted Markdown. It
does not expose URL conversion, does not accept arbitrary local paths, binds to
`127.0.0.1` by default, sanitizes rendered Markdown HTML, and avoids returning
local file paths in error responses.

For vulnerability reporting, see [SECURITY.md](SECURITY.md).

## Requirements

- Python 3.12 or newer.
- `curl` for service health checks.
- A shell that can run `scripts/services.sh` for the background service helper.

## Project Layout

```text
backend/              FastAPI app and backend tests
frontend/             Static browser UI
scripts/services.sh   Local service manager
.github/              CI, Dependabot, and contribution templates
```

## Setup

From the project root:

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
```

## Run as Background Services

From the project root:

```bash
./scripts/services.sh start
```

The script checks both services before starting anything. If the backend or
frontend is already running and responding, it leaves that service alone. If one
service is missing, it starts only the missing service in the background.

Useful commands:

```bash
./scripts/services.sh status
./scripts/services.sh logs
./scripts/services.sh restart
./scripts/services.sh stop
```

The frontend is available at:

```text
http://127.0.0.1:5500
```

The backend is available at:

```text
http://127.0.0.1:8000
```

Background process IDs and logs are written to `.run/`, which is ignored by Git.

## Manual Development Commands

If you want to run the services in foreground terminals while developing, start
the backend from the project root with:

```bash
cd backend
source .venv/bin/activate
uvicorn main:app --host 127.0.0.1 --port 8000 --reload
```

In a second terminal, start the frontend:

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

GitHub Actions runs the backend test suite on pull requests and pushes to
`master` or `main`.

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

## Limits

- Maximum uploaded file size: 50MB.
- Maximum pasted HTML or Markdown input size: 50MB.
- Unsupported file extensions return HTTP 400.
- Oversized uploads return HTTP 413.
- Conversion failures return HTTP 500.
- CORS is restricted to localhost origins on ports `5500` and `8000`.

## Repository Standards

- `.gitignore` excludes virtual environments, caches, logs, local uploads,
  generated test artifacts, frontend build output, and secret files.
- `.gitattributes` normalizes text files to LF line endings and marks binary
  document/image formats correctly.
- `.editorconfig` keeps whitespace and line endings consistent across editors.
- Dependabot checks Python and GitHub Actions dependencies weekly.
- Issue templates, a pull request template, contribution notes, a code of
  conduct, and a security policy are included for public collaboration.

## Publishing

Before publishing, review the license and repository name. Then create an empty
GitHub repository and add it as the remote:

```bash
git remote add origin git@github.com:<your-username>/anything-to-markdown.git
git push -u origin master
```

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

This project is available under the [MIT License](LICENSE).
