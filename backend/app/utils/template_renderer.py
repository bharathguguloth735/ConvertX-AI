"""
ConvertXAI — Jinja2 Email Template Renderer

Loads and renders email templates from the `app/templates/` directory.
Provides a centralized, maintainable alternative to inline HTML f-strings.
"""

import logging
import os
from typing import Any, Dict

from jinja2 import Environment, FileSystemLoader, select_autoescape

logger = logging.getLogger("convertxai.templates")

# Resolve template directory relative to this file's package root
_TEMPLATE_DIR = os.path.join(os.path.dirname(os.path.dirname(__file__)), "templates")

_jinja_env = Environment(
    loader=FileSystemLoader(_TEMPLATE_DIR),
    autoescape=select_autoescape(["html", "xml"]),
    trim_blocks=True,
    lstrip_blocks=True,
)


def render_email_template(template_name: str, context: Dict[str, Any]) -> str:
    """
    Render a Jinja2 email template by name.

    Args:
        template_name: Relative path within templates/ (e.g. "email/welcome.html")
        context: Template variables dict

    Returns:
        Rendered HTML string

    Raises:
        jinja2.TemplateNotFound: If the template file doesn't exist
    """
    try:
        template = _jinja_env.get_template(template_name)
        return template.render(**context)
    except Exception as e:
        logger.error(f"Failed to render email template '{template_name}': {e}")
        raise
