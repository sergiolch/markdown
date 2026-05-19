# Contributing

Thanks for taking the time to improve Anything to Markdown.

## Development setup

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
```

Start both local services from the project root:

```bash
./scripts/services.sh start
```

Run the test suite:

```bash
backend/.venv/bin/python -m unittest discover -s backend/tests
```

## Pull request checklist

- Keep changes focused on one behavior or maintenance concern.
- Add or update tests for backend behavior changes.
- Update `README.md` when setup, API behavior, limits, or supported file types change.
- Do not commit virtual environments, local logs, uploads, screenshots, caches, or secret files.
- Run the test suite before opening a pull request.

## Security-sensitive changes

This app is intended to run locally. Changes that touch upload handling, CORS,
HTML rendering, path handling, temporary files, or error reporting should be
reviewed especially carefully.
