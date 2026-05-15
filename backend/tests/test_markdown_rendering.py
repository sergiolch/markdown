import sys
import unittest
from pathlib import Path


BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from main import render_markdown


class MarkdownRenderingTest(unittest.TestCase):
    def test_heading_renders_as_html(self):
        html = render_markdown("# Hello")

        self.assertIn("<h1>Hello</h1>", html)

    def test_tables_render_as_html(self):
        html = render_markdown("| A | B |\n| - | - |\n| 1 | 2 |")

        self.assertIn("<table>", html)
        self.assertIn("<td>1</td>", html)

    def test_safe_inline_html_survives_sanitizing(self):
        html = render_markdown("This is <span>safe</span> and <strong>bold</strong>.")

        self.assertIn("<span>safe</span>", html)
        self.assertIn("<strong>bold</strong>", html)

    def test_shell_code_fences_are_highlighted(self):
        html = render_markdown("```sh\necho \"$HOME\"\n```")

        self.assertIn('class="language-sh"', html)
        self.assertIn('class="nb"', html)
        self.assertIn('class="nv"', html)

    def test_json_code_fences_are_highlighted(self):
        html = render_markdown("```json\n{\"ok\": true, \"count\": 2}\n```")

        self.assertIn('class="language-json"', html)
        self.assertIn('class="nt"', html)
        self.assertIn('class="kc"', html)
        self.assertIn('class="mi"', html)

    def test_unknown_code_fence_language_falls_back_to_plain_code(self):
        html = render_markdown("```not-a-real-language\nhello\n```")

        self.assertIn('class="language-not-a-real-language"', html)
        self.assertIn("hello", html)
        self.assertNotIn("<span", html)

    def test_script_event_handlers_and_javascript_urls_are_removed(self):
        html = render_markdown(
            "<script>alert('x')</script>"
            "<img src=\"https://example.com/a.png\" onerror=\"alert('x')\">"
            "<a href=\"javascript:alert('x')\">bad</a>"
        )

        self.assertNotIn("<script", html)
        self.assertNotIn("alert('x')", html)
        self.assertNotIn("onerror", html)
        self.assertNotIn("javascript:", html)
        self.assertIn('<img src="https://example.com/a.png">', html)


if __name__ == "__main__":
    unittest.main()
