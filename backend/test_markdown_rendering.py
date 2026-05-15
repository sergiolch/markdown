import unittest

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
