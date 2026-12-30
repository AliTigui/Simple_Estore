from copy import deepcopy
from uuid import uuid4
from unittest.mock import patch
from io import BytesIO
from tempfile import TemporaryDirectory
from pathlib import Path
from PIL import Image
from django.core.files.uploadedfile import SimpleUploadedFile
from django.contrib.auth import get_user_model
from django.core.management import call_command
from django.test import TestCase, override_settings
from rest_framework.test import APIClient
from .models import Category, Product, Order, CheckoutAttempt, StoreSetting


class ReleaseTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        category = Category.objects.create(id="bags-release", fr="Sacs", ar="حقائب")
        self.product = Product.objects.create(
            name_fr="Sac", name_ar="حقيبة", description_fr="Sac en cuir", description_ar="حقيبة جلدية",
            category=category, gender="unisex", price=1200, stock=5,
            image="https://example.com/bag.jpg", sizes=["TU"],
            colors=[{"hex": "#000000", "name_fr": "Noir", "name_ar": "أسود"}],
        )
        self.payload = {
            "first_name": "Sara", "last_name": "Test", "phone": "0612345678",
            "address": "12 Rue du Test, Alger", "items": [
                {"product_id": self.product.pk, "size": "TU", "color_hex": "#000000", "quantity": 2},
            ],
        }

    def test_repeated_checkout_returns_same_order_and_reserves_once(self):
        key = str(uuid4())
        first = self.client.post("/api/orders/", self.payload, format="json", HTTP_IDEMPOTENCY_KEY=key)
        second = self.client.post("/api/orders/", self.payload, format="json", HTTP_IDEMPOTENCY_KEY=key)
        self.assertEqual((first.status_code, second.status_code), (201, 200))
        self.assertEqual(first.data["reference"], second.data["reference"])
        self.assertEqual(Order.objects.count(), 1)
        self.product.refresh_from_db()
        self.assertEqual(self.product.reserved, 2)
        modified = deepcopy(self.payload)
        modified["phone"] = "0712345678"
        response = self.client.post("/api/orders/", modified, format="json", HTTP_IDEMPOTENCY_KEY=key)
        self.assertEqual(response.status_code, 409)
        self.assertNotIn("address", response.data)
        self.assertEqual(Order.objects.count(), 1)

    def test_failed_checkout_does_not_consume_retry_key(self):
        key = str(uuid4())
        self.product.stock = 1
        self.product.save()
        self.assertEqual(self.client.post("/api/orders/", self.payload, format="json", HTTP_IDEMPOTENCY_KEY=key).status_code, 400)
        self.assertFalse(CheckoutAttempt.objects.exists())
        self.product.stock = 5
        self.product.save()
        self.assertEqual(self.client.post("/api/orders/", self.payload, format="json", HTTP_IDEMPOTENCY_KEY=key).status_code, 201)

    def test_health_does_not_consume_public_throttle_and_private_responses_are_not_cached(self):
        with patch("rest_framework.throttling.AnonRateThrottle.allow_request", return_value=False):
            self.assertEqual(self.client.get("/healthz/").status_code, 200)
        for url in ["/api/auth/session/", "/api/admin/orders/"]:
            self.assertEqual(self.client.get(url)["Cache-Control"], "private, no-store")

    def test_business_details_require_staff_and_validate_email(self):
        profile = {"legal_name": "MT_LUXE", "address": "Alger", "email": "contact@example.com", "phone": "0612345678", "delivery": {"fr": "Sur confirmation", "ar": "بعد التأكيد"}, "returns": {"fr": "Nous contacter", "ar": "تواصل معنا"}}
        self.assertEqual(self.client.put("/api/settings/profile/", profile, format="json").status_code, 403)
        self.client.force_authenticate(get_user_model().objects.create_user(username="release-admin", is_staff=True))
        self.assertEqual(self.client.put("/api/settings/profile/", profile, format="json").status_code, 200)
        self.assertEqual(APIClient().get("/api/settings/profile/").json(), profile)
        profile["email"] = "invalid"
        self.assertEqual(self.client.put("/api/settings/profile/", profile, format="json").status_code, 400)

    def test_upload_strips_metadata_orients_and_limits_dimensions(self):
        self.client.force_authenticate(get_user_model().objects.create_user(username="photo-admin", is_staff=True))
        source = Image.new("RGB", (3000, 1000), "purple")
        exif = Image.Exif()
        exif[274] = 6
        exif[315] = "Private photographer metadata"
        buffer = BytesIO()
        source.save(buffer, format="JPEG", exif=exif)
        with TemporaryDirectory() as directory, override_settings(MEDIA_ROOT=directory):
            response = self.client.post("/api/admin/images/", {
                "image": SimpleUploadedFile("photo.jpg", buffer.getvalue(), content_type="image/jpeg"),
            }, format="multipart")
            self.assertEqual(response.status_code, 201)
            with Image.open(Path(directory) / response.data["image"].removeprefix("/media/")) as saved:
                self.assertEqual(saved.size, (800, 2400))
                self.assertFalse(saved.getexif())

    def test_upload_rejects_unsupported_formats_and_excessive_dimensions(self):
        self.client.force_authenticate(get_user_model().objects.create_user(username="format-admin", is_staff=True))
        for image_format in ("TIFF", "GIF", "BMP"):
            buffer = BytesIO()
            Image.new("RGB", (10, 10)).save(buffer, format=image_format)
            response = self.client.post("/api/admin/images/", {
                "image": SimpleUploadedFile("disguised.jpg", buffer.getvalue(), content_type="image/jpeg"),
            }, format="multipart")
            self.assertEqual(response.status_code, 400, image_format)
        buffer = BytesIO()
        Image.new("1", (5001, 5000)).save(buffer, format="PNG")
        response = self.client.post("/api/admin/images/", {
            "image": SimpleUploadedFile("large.png", buffer.getvalue(), content_type="image/png"),
        }, format="multipart")
        self.assertEqual(response.status_code, 400)
        self.assertIn("25 mégapixels", str(response.data))

    @override_settings(SEED_DEMO_CATALOG=False)
    @patch.dict("os.environ", {"ADMIN_USERNAME": "", "ADMIN_PASSWORD": ""})
    def test_production_seed_does_not_insert_demo_products(self):
        self.product.delete()
        StoreSetting.objects.filter(key="catalog_seeded").delete()
        call_command("seed", verbosity=0)
        self.assertFalse(Product.objects.exists())
        self.assertFalse(StoreSetting.objects.filter(key="catalog_seeded").exists())
