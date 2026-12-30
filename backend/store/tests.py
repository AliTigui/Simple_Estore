from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.test import TestCase, override_settings
from django.core.management import call_command
from django.core.files.uploadedfile import SimpleUploadedFile
from tempfile import TemporaryDirectory
from io import BytesIO
from unittest.mock import patch
from PIL import Image
from rest_framework.test import APIClient
from .models import Category, Product, Order, StoreSetting


class CommerceTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        with patch.dict("os.environ", {"ADMIN_USERNAME": "", "ADMIN_PASSWORD": ""}):
            call_command("seed", verbosity=0)
        cls.admin = get_user_model().objects.create_user(username="manager", password="TestPassword123!", is_staff=True)

    def setUp(self):
        cache.clear()
        self.client = APIClient()
        self.product = Product.objects.first()
        self.payload = {
            "first_name": "Sara", "last_name": "Amrani", "phone": "0612345678",
            "address": "12 Rue des Fleurs, Alger 16000",
            "items": [{"product_id": self.product.pk, "size": "M", "color_hex": self.product.colors[0]["hex"], "quantity": 2}],
        }

    def checkout(self):
        return self.client.post("/api/orders/", self.payload, format="json")

    def test_checkout_uses_server_prices_and_reserves_stock(self):
        before = self.product.stock
        self.payload["total"] = "0.01"
        response = self.checkout()
        self.assertEqual(response.status_code, 201, response.data)
        self.assertEqual(response.data["total"], "380.00")
        self.assertFalse(response.data["shipping_confirmed"])
        self.assertEqual(response.data["currency"], "DZD")
        self.product.refresh_from_db()
        self.assertEqual(self.product.stock, before)
        self.assertEqual(self.product.reserved, 2)
        self.assertEqual(self.product.available_stock, before - 2)
        self.assertEqual(Order.objects.count(), 1)

    def test_new_orders_wait_for_manual_delivery_fee(self):
        self.payload["items"][0]["quantity"] = 3
        response = self.checkout()
        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.data["shipping"], "0.00")
        self.assertEqual(response.data["total"], "570.00")
        self.assertFalse(response.data["shipping_confirmed"])

    def test_split_lines_cannot_bypass_stock(self):
        self.product.stock = 3
        self.product.save()
        self.payload["items"].append({**self.payload["items"][0], "size": "L"})
        response = self.checkout()
        self.assertEqual(response.status_code, 400)
        self.product.refresh_from_db()
        self.assertEqual(self.product.stock, 3)
        self.assertEqual(Order.objects.count(), 0)

    def test_invalid_variant_does_not_create_order_or_change_stock(self):
        self.payload["items"][0]["size"] = "INVALID"
        self.assertEqual(self.checkout().status_code, 400)
        self.product.refresh_from_db()
        self.assertEqual(self.product.stock, 45)
        self.assertFalse(Order.objects.exists())

    def test_phone_validation(self):
        self.payload["phone"] = "invalid"
        self.assertEqual(self.checkout().status_code, 400)

    def test_tracking_requires_phone_and_does_not_return_address(self):
        response = self.checkout()
        reference = response.data["reference"]
        wrong = self.client.post("/api/orders/track/", {"reference": reference, "phone": "0699999999"})
        self.assertEqual(wrong.status_code, 404)
        correct = self.client.post("/api/orders/track/", {"reference": reference, "phone": "+213612345678"})
        self.assertEqual(correct.status_code, 200)
        self.assertNotIn("address", correct.data)
        self.assertNotIn("phone", correct.data)
        self.assertNotIn("last_name", correct.data)
        international = self.client.post("/api/orders/track/", {"reference": reference, "phone": "00213 612 34 56 78"})
        self.assertEqual(international.status_code, 200)
        arabic = self.client.post("/api/orders/track/", {"reference": reference, "phone": "٠٦١٢٣٤٥٦٧٨"})
        self.assertEqual(arabic.status_code, 200)

    def test_admin_requires_staff(self):
        self.assertEqual(self.client.get("/api/admin/orders/").status_code, 403)
        self.assertEqual(self.client.delete(f"/api/products/{self.product.pk}/").status_code, 403)
        self.assertEqual(self.client.post("/api/products/", {}, format="json").status_code, 403)

    def test_cancellation_releases_reservation_exactly_once(self):
        response = self.checkout()
        self.client.force_authenticate(self.admin)
        url = f'/api/admin/orders/{response.data["id"]}/status/'
        self.assertEqual(self.client.patch(url, {"status": "cancelled"}, format="json").status_code, 200)
        self.product.refresh_from_db()
        self.assertEqual(self.product.stock, 45)
        self.assertEqual(self.product.reserved, 0)
        self.assertEqual(self.client.patch(url, {"status": "cancelled"}, format="json").status_code, 200)
        self.product.refresh_from_db()
        self.assertEqual(self.product.stock, 45)
        self.assertEqual(self.client.patch(url, {"status": "shipped"}, format="json").status_code, 400)

    def test_delivery_status_transitions_and_tracking(self):
        response = self.checkout()
        self.client.force_authenticate(self.admin)
        url = f'/api/admin/orders/{response.data["id"]}/status/'
        for target in ("preparing", "shipped", "delivered"):
            response = self.client.patch(url, {"status": target, "tracking_number": "DZ-123"}, format="json")
            self.assertEqual(response.status_code, 200, response.data)
            self.product.refresh_from_db()
            self.assertEqual(self.product.stock, 43 if target == "delivered" else 45)
            self.assertEqual(self.product.reserved, 0 if target == "delivered" else 2)
        self.assertEqual(response.data["tracking_number"], "DZ-123")

    def test_product_deletion_preserves_order_snapshot(self):
        response = self.checkout()
        self.client.force_authenticate(self.admin)
        self.assertEqual(self.client.delete(f"/api/products/{self.product.pk}/").status_code, 400)
        self.client.patch(f'/api/admin/orders/{response.data["id"]}/', {"status": "cancelled"}, format="json")
        self.assertEqual(self.client.delete(f"/api/products/{self.product.pk}/").status_code, 204)
        order = Order.objects.get(pk=response.data["id"])
        self.assertEqual(order.items.first().name_fr, "Le t-shirt essentiel")
        self.assertIsNone(order.items.first().product)

    @patch.dict("os.environ", {"ADMIN_USERNAME": "", "ADMIN_PASSWORD": ""})
    def test_seed_does_not_overwrite_stock_or_restore_deleted_catalog(self):
        Product.objects.all().delete()
        call_command("seed", verbosity=0)
        self.assertFalse(Product.objects.exists())

    def test_login_requires_csrf(self):
        client = APIClient(enforce_csrf_checks=True)
        response = client.post("/api/auth/login/", {"username": "manager", "password": "TestPassword123!"})
        self.assertEqual(response.status_code, 403)
        session = client.get("/api/auth/session/")
        response = client.post("/api/auth/login/", {"username": "manager", "password": "TestPassword123!"}, HTTP_X_CSRFTOKEN=session.data["csrfToken"])
        self.assertEqual(response.status_code, 200)
        self.assertEqual(client.get("/api/admin/orders/").status_code, 200)

    def test_delivery_and_return_update_stock_only_once(self):
        response = self.checkout()
        self.client.force_authenticate(self.admin)
        url = f'/api/admin/orders/{response.data["id"]}/'
        for status, stock in [("delivered", 43), ("delivered", 43), ("returned", 45), ("returned", 45)]:
            result = self.client.patch(url, {"status": status}, format="json")
            self.assertEqual(result.status_code, 200, result.data)
            self.product.refresh_from_db()
            self.assertEqual(self.product.stock, stock)
            self.assertEqual(self.product.reserved, 0)
        self.assertEqual(self.client.patch(url, {"status": "delivered"}, format="json").status_code, 400)

    def test_failed_delivery_return_releases_without_inventing_stock(self):
        response = self.checkout()
        self.client.force_authenticate(self.admin)
        url = f'/api/admin/orders/{response.data["id"]}/'
        for status in ["shipped", "returned", "returned"]:
            self.assertEqual(self.client.patch(url, {"status": status}, format="json").status_code, 200)
        self.product.refresh_from_db()
        self.assertEqual((self.product.stock, self.product.reserved), (45, 0))

    def test_pending_orders_prevent_overselling_and_low_stock_edits(self):
        self.product.stock = 3
        self.product.save()
        self.assertEqual(self.checkout().status_code, 201)
        self.assertEqual(self.checkout().status_code, 400)
        self.client.force_authenticate(self.admin)
        result = self.client.patch(f"/api/products/{self.product.pk}/", {"stock": 1, "reserved": 0}, format="json")
        self.assertEqual(result.status_code, 400)
        self.product.refresh_from_db()
        self.assertEqual((self.product.stock, self.product.reserved), (3, 2))
        data = self.client.get(f"/api/products/{self.product.pk}/").data
        self.assertEqual(data["available_stock"], 1)

    def test_split_variants_are_delivered_and_returned_together(self):
        self.payload["items"].append({**self.payload["items"][0], "size": "L", "quantity": 3})
        response = self.checkout()
        self.client.force_authenticate(self.admin)
        url = f'/api/admin/orders/{response.data["id"]}/'
        self.client.patch(url, {"status": "delivered"}, format="json")
        self.product.refresh_from_db()
        self.assertEqual((self.product.stock, self.product.reserved), (40, 0))
        self.client.patch(url, {"status": "returned"}, format="json")
        self.product.refresh_from_db()
        self.assertEqual((self.product.stock, self.product.reserved), (45, 0))

    def test_admin_edits_customer_shipping_and_total_with_atomic_validation(self):
        response = self.checkout()
        self.client.force_authenticate(self.admin)
        url = f'/api/admin/orders/{response.data["id"]}/'
        result = self.client.patch(url, {"first_name": "Lina", "phone": "+213612345679", "address": "12 Rue Didouche, Alger", "shipping": "650.50", "total": "0.01"}, format="json")
        self.assertEqual(result.status_code, 200, result.data)
        self.assertEqual(result.data["first_name"], "Lina")
        self.assertEqual(result.data["phone"], "0612345679")
        self.assertEqual(result.data["shipping"], "650.50")
        self.assertEqual(result.data["total"], "1030.50")
        for fields in [{"shipping": "-1", "status": "delivered"}, {"phone": "bad", "status": "delivered"}, {"status": "returned"}]:
            self.assertEqual(self.client.patch(url, fields, format="json").status_code, 400)
        self.product.refresh_from_db()
        self.assertEqual((self.product.stock, self.product.reserved), (45, 2))
        self.assertEqual(Order.objects.get(pk=response.data["id"]).status, "pending")

    def test_reference_delivery_fee_is_not_automatically_applied(self):
        old = self.checkout()
        self.assertEqual(self.client.patch("/api/settings/delivery/", {"shipping_fee": "800"}, format="json").status_code, 403)
        self.client.force_authenticate(self.admin)
        for invalid in ["-1", "NaN", "10000", "10.123"]:
            self.assertEqual(self.client.patch("/api/settings/delivery/", {"shipping_fee": invalid}, format="json").status_code, 400)
        self.assertEqual(self.client.patch("/api/settings/delivery/", {"shipping_fee": "800"}, format="json").status_code, 200)
        self.assertEqual(self.client.get("/api/settings/delivery/").data["shipping_fee"], "800.00")
        self.payload["shipping"] = "0"
        self.assertEqual(self.checkout().data["shipping"], "0.00")
        self.assertEqual(Order.objects.get(pk=old.data["id"]).shipping, 0)
        self.client.patch("/api/settings/delivery/", {"shipping_fee": "0"}, format="json")
        self.assertEqual(self.checkout().data["shipping"], "0.00")

    def test_tracking_payment_is_confirmed_only_by_an_admin_fee_update(self):
        self.payload.update(shipping="999", shipping_confirmed=True)
        response = self.checkout()
        self.assertFalse(response.data["shipping_confirmed"])
        track = {"reference": response.data["reference"], "phone": self.payload["phone"]}
        self.assertFalse(self.client.post("/api/orders/track/", track).data["shipping_confirmed"])
        url = f'/api/admin/orders/{response.data["id"]}/'
        self.assertEqual(self.client.patch(url, {"shipping": "600"}, format="json").status_code, 403)
        self.client.force_authenticate(self.admin)
        self.client.patch(url, {"status": "preparing", "shipping_confirmed": True}, format="json")
        self.assertFalse(self.client.post("/api/orders/track/", track).data["shipping_confirmed"])
        for fee, total in [("600.00", "980.00"), ("750.00", "1130.00"), ("0.00", "380.00")]:
            result = self.client.patch(url, {"shipping": fee}, format="json")
            self.assertEqual(result.status_code, 200, result.data)
            tracked = self.client.post("/api/orders/track/", track).data
            self.assertTrue(tracked["shipping_confirmed"])
            self.assertEqual(tracked["subtotal"], "380.00")
            self.assertEqual(tracked["shipping"], fee)
            self.assertEqual(tracked["total"], total)

    def test_order_filters_combine_status_search_and_dates(self):
        first = self.checkout().data
        self.payload["first_name"] = "Lina"
        second = self.checkout().data
        self.client.force_authenticate(self.admin)
        self.client.patch(f'/api/admin/orders/{second["id"]}/', {"status": "delivered"}, format="json")
        result = self.client.get("/api/admin/orders/", {"status": "pending", "search": "Sara", "from": "2020-01-01", "to": "2099-12-31"})
        self.assertEqual([o["reference"] for o in result.data], [first["reference"]])
        self.assertEqual(self.client.get("/api/admin/orders/", {"status": "returned"}).data, [])
        self.assertEqual(self.client.get("/api/admin/orders/", {"from": "2099-01-01"}).data, [])
        for query in [{"from": "bad"}, {"to": "2026-02-31"}, {"status": "invalid"}]:
            self.assertEqual(self.client.get("/api/admin/orders/", query).status_code, 400)

    def test_categories_are_managed_and_referenced_by_products(self):
        data = {"id": "vestes", "fr": "Vestes", "ar": "سترات"}
        self.assertEqual(self.client.post("/api/categories/", data, format="json").status_code, 403)
        self.client.force_authenticate(self.admin)
        self.assertEqual(self.client.post("/api/categories/", data, format="json").status_code, 201)
        self.assertEqual(self.client.patch(f"/api/products/{self.product.pk}/", {"category": "vestes"}, format="json").status_code, 200)
        self.assertEqual(self.client.patch("/api/categories/vestes/", {"fr": "Vestes & manteaux"}, format="json").status_code, 200)
        self.assertEqual(self.client.patch("/api/categories/vestes/", {"id": "other"}, format="json").status_code, 400)
        self.assertEqual(self.client.delete("/api/categories/vestes/").status_code, 400)
        self.assertEqual(self.client.patch(f"/api/products/{self.product.pk}/", {"category": "missing"}, format="json").status_code, 400)
        self.client.patch(f"/api/products/{self.product.pk}/", {"category": "tshirts"}, format="json")
        self.assertEqual(self.client.delete("/api/categories/vestes/").status_code, 204)
        self.assertEqual(self.client.post("/api/categories/", {**data, "id": "all"}, format="json").status_code, 400)

    def test_image_upload_validates_files_and_keeps_order_snapshot(self):
        self.assertEqual(self.client.post("/api/admin/images/", {}, format="multipart").status_code, 403)
        self.client.force_authenticate(self.admin)
        with TemporaryDirectory() as directory, override_settings(MEDIA_ROOT=directory):
            invalid = SimpleUploadedFile("fake.png", b"not an image", content_type="image/png")
            self.assertEqual(self.client.post("/api/admin/images/", {"image": invalid}, format="multipart").status_code, 400)
            buffer = BytesIO()
            Image.new("RGB", (10, 10), "green").save(buffer, format="PNG")
            image = SimpleUploadedFile("photo.png", buffer.getvalue(), content_type="image/png")
            response = self.client.post("/api/admin/images/", {"image": image}, format="multipart")
            self.assertEqual(response.status_code, 201, response.data)
            path = response.data["image"]
            self.assertTrue(path.startswith("/media/products/"))
            result = self.client.patch(f"/api/products/{self.product.pk}/", {"image": path}, format="json")
            self.assertEqual(result.status_code, 200, result.data)
            order = self.checkout()
            self.assertEqual(order.data["items"][0]["image"], path)
            self.assertEqual(self.client.patch(f"/api/products/{self.product.pk}/", {"image": "/media/products/missing.png"}, format="json").status_code, 400)
            oversized = SimpleUploadedFile("big.png", buffer.getvalue() + b"0" * (5 * 1024 * 1024), content_type="image/png")
            self.assertEqual(self.client.post("/api/admin/images/", {"image": oversized}, format="multipart").status_code, 400)
