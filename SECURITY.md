# Security Policy

## Supported versions

The `master` branch is the only supported development line.

## Reporting a vulnerability

Please do not open a public issue for a suspected vulnerability. Use GitHub's
private vulnerability reporting if it is enabled for the repository, or contact
the maintainer privately.

Useful reports include:

- The affected endpoint or workflow.
- A minimal reproduction.
- Expected and actual behavior.
- Any local environment details needed to reproduce the issue.

## Security model

Anything to Markdown is designed as a local workstation tool. The backend binds
to `127.0.0.1` by default, accepts only uploaded files or pasted text, rejects
unsupported extensions, uses temporary files for conversion work, sanitizes
rendered Markdown HTML, and avoids returning local file paths in errors.
