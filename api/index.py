"""Vercel Python entrypoint: serves the Django backend as a WSGI app."""

import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "backend"))
os.environ.setdefault("DJANGO_SETTINGS_MODULE", "truckroute.settings")

from django.core.wsgi import get_wsgi_application  # noqa: E402

app = get_wsgi_application()
