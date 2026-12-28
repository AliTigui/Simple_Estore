from copy import deepcopy
from io import BytesIO
from importlib import import_module
from tempfile import TemporaryDirectory

from django.contrib.auth import get_user_model
from django.apps import apps
from django.core.files.storage import default_storage
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase, override_settings
from PIL import Image
from rest_framework.test import APIClient

from .landing import DEFAULT_LANDING
from .models import StoreSetting


class LandingTests(TestCase):
    endpoint = "/api/settings/landing/"

    def setUp(self):
        self.client = APIClient()
        self.staff = get_user_model().objects.create_user(
            username="landing-admin", password="Landing-test-2026!", is_staff=True,
        )
        self.content = deepcopy(DEFAULT_LANDING)

    def test_defaults_are_public_and_only_staff_can_publish(self):
        self.assertEqual(self.client.get(self.endpoint).json(), self.content)
        self.assertEqual(self.client.put(self.endpoint, self.content, format="json").status_code, 403)
        customer = get_user_model().objects.create_user(username="customer")
        self.client.force_authenticate(customer)
        self.assertEqual(self.client.put(self.endpoint, self.content, format="json").status_code, 403)
        self.assertFalse(StoreSetting.objects.filter(key="landing").exists())

    def test_full_bilingual_document_persists_and_optional_fields_can_be_cleared(self):
        self.client.force_authenticate(self.staff)
        self.content["hero"].update(
            title={"fr": "Votre nouvelle saison", "ar": "موسمكم الجديد"},
            image_top={"fr": "", "ar": ""}, image_x=0, mobile_image_y=100,
            button_link="/boutique?categorie=chemises",
        )
        self.content["editorial"].update(visible=False, description={"fr": "Ligne 1\nLigne 2", "ar": "سطر أول\nسطر ثان"})
        response = self.client.put(self.endpoint, self.content, format="json")
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(StoreSetting.objects.get(key="landing").value, self.content)
        self.assertEqual(APIClient().get(self.endpoint).json(), self.content)

    def test_invalid_documents_never_replace_published_content(self):
        self.client.force_authenticate(self.staff)
        self.client.put(self.endpoint, self.content, format="json")
        invalid = [
            ("image", "javascript:alert(1)"), ("image", "/media/landing/missing.png"),
            ("mobile_image", "data:image/png;base64,test"), ("image_x", -1),
            ("mobile_image_y", 101), ("title", {"fr": "", "ar": "عنوان"}),
            ("title", {"fr": "Titre"}), ("description", {"fr": "x" * 1501, "ar": ""}),
            *[("button_link", link) for link in [
                "https://example.com", "//example.com", "//[invalid", "/admin",
                "/\\example.com", "javascript:alert(1)", "/boutique\n/else",
            ]],
        ]
        for key, value in invalid:
            with self.subTest(key=key, value=value):
                draft = deepcopy(self.content)
                draft["hero"][key] = value
                self.assertEqual(self.client.put(self.endpoint, draft, format="json").status_code, 400)
                self.assertEqual(self.client.get(self.endpoint).json(), self.content)
        self.assertEqual(self.client.put(self.endpoint, {"hero": self.content["hero"]}, format="json").status_code, 400)

    def test_landing_upload_can_be_published_for_both_screen_sizes(self):
        self.client.force_authenticate(self.staff)
        with TemporaryDirectory() as media, override_settings(MEDIA_ROOT=media):
            buffer = BytesIO()
            Image.new("RGB", (24, 32), "#667755").save(buffer, format="PNG")
            response = self.client.post("/api/admin/images/", {
                "image": SimpleUploadedFile("landing.png", buffer.getvalue(), content_type="image/png"),
                "purpose": "landing",
            }, format="multipart")
            self.assertEqual(response.status_code, 201, response.data)
            path = response.data["image"]
            self.assertTrue(path.startswith("/media/landing/"))
            self.assertTrue(default_storage.exists(path.removeprefix("/media/")))
            self.content["hero"]["image"] = path
            self.content["hero"]["mobile_image"] = path
            self.content["editorial"]["image"] = path
            self.assertEqual(self.client.put(self.endpoint, self.content, format="json").status_code, 200)
            bad = self.client.post("/api/admin/images/", {
                "image": SimpleUploadedFile("fake.png", b"not an image", content_type="image/png"),
                "purpose": "landing",
            }, format="multipart")
            self.assertEqual(bad.status_code, 400)

    def test_session_publishing_requires_csrf(self):
        client = APIClient(enforce_csrf_checks=True)
        client.force_login(self.staff)
        self.assertEqual(client.put(self.endpoint, self.content, format="json").status_code, 403)
        token = client.get("/api/auth/session/").data["csrfToken"]
        self.assertEqual(client.put(
            self.endpoint, self.content, format="json", HTTP_X_CSRFTOKEN=token,
        ).status_code, 200)

    def test_rebrand_migration_preserves_custom_content_and_hides_old_section(self):
        content = deepcopy(self.content)
        content["hero"]["eyebrow"] = {"fr": "LE NOUVEAU QUOTIDIEN", "ar": "عنوان خاص بمتجري"}
        content["hero"]["description"]["fr"] = "Mon texte personnel"
        content["hero"]["image"] = "https://example.com/my-photo.jpg"
        content["editorial"]["visible"] = True
        setting = StoreSetting.objects.create(key="landing", value=content)
        migrate = import_module("store.migrations.0004_mt_luxe_brand").update_landing
        migrate(apps, None)
        setting.refresh_from_db()
        self.assertEqual(setting.value["hero"]["eyebrow"]["fr"], "MT_LUXE — ACCESSORIES & BAGS")
        self.assertEqual(setting.value["hero"]["eyebrow"]["ar"], "عنوان خاص بمتجري")
        self.assertEqual(setting.value["hero"]["description"]["fr"], "Mon texte personnel")
        self.assertEqual(setting.value["hero"]["image"], content["hero"]["image"])
        self.assertFalse(setting.value["editorial"]["visible"])
        saved = deepcopy(setting.value)
        migrate(apps, None)
        setting.refresh_from_db()
        self.assertEqual(setting.value, saved)
