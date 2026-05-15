from __future__ import annotations

import os
import tempfile
from pathlib import Path, PurePath
from typing import Final

import nh3
from fastapi import FastAPI, File, HTTPException, UploadFile, status
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from markitdown import MarkItDown
from markdown_it import MarkdownIt
from pydantic import BaseModel, Field
from pygments import highlight
from pygments.formatters import HtmlFormatter
from pygments.lexers import get_lexer_by_name
from pygments.util import ClassNotFound


MAX_UPLOAD_BYTES: Final[int] = 50 * 1024 * 1024
CHUNK_SIZE: Final[int] = 1024 * 1024
ALLOWED_EXTENSIONS: Final[set[str]] = {
    ".pdf",
    ".doc",
    ".docx",
    ".ppt",
    ".pptx",
    ".xls",
    ".xlsx",
    ".html",
    ".htm",
}

LOCALHOST_ORIGINS: Final[list[str]] = [
    "http://127.0.0.1:5500",
    "http://localhost:5500",
    "http://127.0.0.1:8000",
    "http://localhost:8000",
]
MARKDOWN_TAGS: Final[set[str]] = {
    "a",
    "abbr",
    "b",
    "blockquote",
    "br",
    "caption",
    "code",
    "del",
    "em",
    "h1",
    "h2",
    "h3",
    "h4",
    "h5",
    "h6",
    "hr",
    "i",
    "img",
    "kbd",
    "li",
    "ol",
    "p",
    "pre",
    "s",
    "span",
    "strong",
    "sub",
    "sup",
    "table",
    "tbody",
    "td",
    "tfoot",
    "th",
    "thead",
    "tr",
    "u",
    "ul",
}
MARKDOWN_CLEAN_CONTENT_TAGS: Final[set[str]] = {
    "base",
    "button",
    "canvas",
    "embed",
    "form",
    "frame",
    "frameset",
    "iframe",
    "input",
    "link",
    "math",
    "meta",
    "object",
    "option",
    "script",
    "select",
    "source",
    "style",
    "svg",
    "textarea",
    "track",
    "video",
}
MARKDOWN_ATTRIBUTES: Final[dict[str, set[str]]] = {
    "a": {"href", "title"},
    "abbr": {"title"},
    "code": {"class"},
    "img": {"alt", "height", "src", "title", "width"},
    "ol": {"start"},
    "span": {"class"},
    "td": {"colspan", "rowspan"},
    "th": {"colspan", "rowspan"},
}
MARKDOWN_URL_SCHEMES: Final[set[str]] = {"http", "https", "mailto"}

app = FastAPI(title="Anything to Markdown", version="1.0.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=LOCALHOST_ORIGINS,
    allow_credentials=False,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["Content-Type"],
)

converter = MarkItDown()
code_formatter = HtmlFormatter(nowrap=True)
markdown_renderer = MarkdownIt(
    "commonmark",
    {"html": True, "highlight": lambda code, lang, _: highlight_code(code, lang)},
)
markdown_renderer.enable("table")
markdown_renderer.enable("strikethrough")


class HtmlPayload(BaseModel):
    html: str = Field(..., min_length=1)


class MarkdownPayload(BaseModel):
    markdown: str = Field(..., min_length=1)


@app.exception_handler(HTTPException)
async def handle_http_exception(_, exc: HTTPException) -> JSONResponse:
    return JSONResponse(status_code=exc.status_code, content={"error": str(exc.detail)})


@app.exception_handler(RequestValidationError)
async def handle_validation_exception(_, __: RequestValidationError) -> JSONResponse:
    return JSONResponse(
        status_code=status.HTTP_400_BAD_REQUEST,
        content={"error": "Invalid request payload."},
    )


@app.exception_handler(Exception)
async def handle_unexpected_exception(_, __: Exception) -> JSONResponse:
    return JSONResponse(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        content={"error": "Internal server error."},
    )


@app.get("/health")
async def health() -> dict[str, str]:
    return {"status": "ok"}


@app.post("/convert/html")
async def convert_html(payload: HtmlPayload) -> dict[str, str]:
    html_bytes = payload.html.encode("utf-8")
    if len(html_bytes) > MAX_UPLOAD_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail="HTML input is too large. Maximum size is 50MB.",
        )

    temp_path: Path | None = None
    try:
        fd, temp_name = tempfile.mkstemp(suffix=".html")
        temp_path = Path(temp_name)
        with os.fdopen(fd, "wb") as temp_file:
            temp_file.write(html_bytes)

        markdown = convert_local_file(temp_path)
        return {"markdown": markdown, "filename": "converted.md"}
    finally:
        delete_file(temp_path)


@app.post("/convert/markdown")
async def convert_markdown(payload: MarkdownPayload) -> dict[str, str]:
    markdown_bytes = payload.markdown.encode("utf-8")
    if len(markdown_bytes) > MAX_UPLOAD_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail="Markdown input is too large. Maximum size is 50MB.",
        )

    html = render_markdown(payload.markdown)
    return {"html": html, "filename": "converted.html"}


@app.post("/convert/file")
async def convert_file(file: UploadFile = File(...)) -> dict[str, str]:
    original_name = clean_upload_name(file.filename)
    extension = get_allowed_extension(original_name)

    with tempfile.TemporaryDirectory() as temp_dir:
        temp_path = Path(temp_dir) / f"upload{extension}"
        written = 0

        try:
            with temp_path.open("wb") as output_file:
                while chunk := await file.read(CHUNK_SIZE):
                    written += len(chunk)
                    if written > MAX_UPLOAD_BYTES:
                        raise HTTPException(
                            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
                            detail="File is too large. Maximum upload size is 50MB.",
                        )
                    output_file.write(chunk)
        finally:
            await file.close()

        if written == 0:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Uploaded file is empty.",
            )

        markdown = convert_local_file(temp_path)

    return {"markdown": markdown, "filename": markdown_filename(original_name)}


def render_markdown(markdown: str) -> str:
    try:
        rendered_html = markdown_renderer.render(markdown)
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Markdown rendering failed.",
        ) from exc

    return nh3.clean(
        rendered_html,
        tags=MARKDOWN_TAGS,
        clean_content_tags=MARKDOWN_CLEAN_CONTENT_TAGS,
        attributes=MARKDOWN_ATTRIBUTES,
        url_schemes=MARKDOWN_URL_SCHEMES,
    )


def highlight_code(code: str, language: str) -> str | None:
    if not language:
        return None

    try:
        lexer = get_lexer_by_name(language, stripall=False)
    except ClassNotFound:
        return None

    return highlight(code, lexer, code_formatter)


def convert_local_file(path: Path) -> str:
    try:
        result = converter.convert(str(path))
        markdown = result.text_content
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Conversion failed.",
        ) from exc

    if not isinstance(markdown, str):
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Conversion failed.",
        )

    return markdown


def clean_upload_name(filename: str | None) -> str:
    name = PurePath(filename or "").name
    if not name:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Uploaded file must include a filename.",
        )
    return name


def get_allowed_extension(filename: str) -> str:
    extension = Path(filename).suffix.lower()
    if extension not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Unsupported file type.",
        )
    return extension


def markdown_filename(original_name: str) -> str:
    stem = Path(original_name).stem.strip()
    safe_stem = "".join(
        character if character.isalnum() or character in {" ", "-", "_", "."} else "-"
        for character in stem
    ).strip(" .")
    return f"{safe_stem or 'converted'}.md"


def delete_file(path: Path | None) -> None:
    if path is None:
        return

    try:
        path.unlink()
    except FileNotFoundError:
        return
