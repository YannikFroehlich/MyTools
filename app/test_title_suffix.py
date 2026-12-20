import re
from pathlib import Path

from django.conf import settings
from django.test import TestCase, override_settings
from django.urls import reverse


class TitleSuffixTests(TestCase):
    def test_login_title_ends_with_mytools_by_default(self):
        response = self.client.get(reverse("login"))

        self.assertContains(response, " MyTools</title>")

    @override_settings(TITLE_SUFFIX="-dev")
    def test_title_suffix_marks_the_dev_instance(self):
        response = self.client.get(reverse("login"))

        self.assertContains(response, " MyTools-dev</title>")

    def test_every_title_carries_the_suffix_without_gap(self):
        # A newline before the suffix would show up as "MyTools -dev" in the tab, and a
        # standalone page without the variable would not show it at all.
        root = Path(settings.BASE_DIR, "app", "templates")
        block = re.compile(r"\{% block title %\}(.*?)\{% endblock", re.S)
        for template in root.rglob("*.html"):
            text = template.read_text(encoding="utf-8")
            with self.subTest(template=str(template.relative_to(root))):
                for title in block.findall(text):
                    self.assertEqual(title, title.strip())
                if "<title>" in text and "{% block title %}" not in text:
                    self.assertIn("{{ title_suffix }}</title>", text)

    def test_dev_instance_uses_the_dev_badge_and_icons(self):
        manifest = self.client.get(reverse("pwa_manifest")).json()
        self.assertEqual(manifest["name"], "MyTools")
        self.assertTrue(all("/icons/dev/" not in icon["src"] for icon in manifest["icons"]))
        login = self.client.get(reverse("login"))
        self.assertNotContains(login, "data-yf-env")
        self.assertNotContains(login, "/icons/dev/")

        with override_settings(TITLE_SUFFIX="-dev"):
            manifest = self.client.get(reverse("pwa_manifest")).json()
            self.assertEqual(manifest["name"], "MyTools-Dev")
            for icon in [*manifest["icons"], *[i for s in manifest["shortcuts"] for i in s["icons"]]]:
                self.assertIn("/static/app/icons/dev/", icon["src"])
                self.assertTrue(
                    Path(settings.BASE_DIR, "app", "static", icon["src"].split("/static/", 1)[1]).exists()
                )
            login = self.client.get(reverse("login"))
            self.assertContains(login, 'data-yf-env="dev"')
            self.assertContains(login, 'href="/static/app/icons/dev/cloud-solid.png"')
            self.assertContains(self.client.get(reverse("offline")), 'data-yf-env="dev"')
            self.assertContains(self.client.get(reverse("pwa_service_worker")), "/static/app/icons/dev/pwa-icon-192.png")
