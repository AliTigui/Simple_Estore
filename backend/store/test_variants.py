from copy import deepcopy
from uuid import uuid4
from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.test import TestCase
from rest_framework.test import APIClient
from .models import Category, Product
from .serializers import ProductSerializer


class ColorStockTests(TestCase):
    def setUp(self):
        cache.clear()
        self.addCleanup(cache.clear)
        category = Category.objects.create(id="bags", fr="Sacs", ar="حقائب")
        self.product = Product.objects.create(
            category=category, name_fr="Sac", name_ar="حقيبة", gender="unisex",
            description_fr="Sac de test", description_ar="حقيبة اختبار", price=2500,
            image="https://example.com/bag.jpg", size_type="dimensions",
            sizes=["24 * 46 cm", "30 × 50 × 12 cm"], stock_by_color=True, stock=5,
            colors=[
                {"hex": "#000000", "name_fr": "Noir", "name_ar": "أسود", "stock": 2},
                {"hex": "#ffffff", "name_fr": "Blanc", "name_ar": "أبيض", "stock": 0},
                {"hex": "#aabbcc", "name_fr": "Bleu", "name_ar": "أزرق", "stock": 3},
            ],
        )
        self.customer = APIClient()
        self.admin = APIClient()
        self.admin.force_authenticate(get_user_model().objects.create_user(username="variants", is_staff=True))
        self.url = f"/api/products/{self.product.pk}/"

    def payload(self, hex_code="#000000", quantity=1, size="24 * 46 cm"):
        return {
            "first_name": "Test", "last_name": "Variants", "phone": "0612345678",
            "address": "12 Rue des Tests, Alger",
            "items": [{"product_id": self.product.pk, "color_hex": hex_code, "quantity": quantity, "size": size}],
        }

    def buy(self, **kwargs):
        return self.customer.post("/api/orders/", self.payload(**kwargs), format="json")

    def test_sold_out_color_rejected_and_other_color_stays_available(self):
        self.assertEqual(self.buy(hex_code="#ffffff").status_code, 400)
        self.assertEqual(self.buy(quantity=3).status_code, 400)
        self.assertEqual(self.buy(quantity=2).status_code, 201)
        data = self.customer.get(self.url).data
        self.assertEqual(data["stock"], 5)
        self.assertEqual(data["reserved"], 2)
        self.assertEqual([c["available_stock"] for c in data["colors"]], [0, 0, 3])
        self.assertEqual(self.buy().status_code, 400)
        self.assertEqual(self.buy(hex_code="#AABBCC", quantity=3).status_code, 201)

    def test_color_quantities_are_aggregated_across_sizes_and_lines(self):
        payload = self.payload(quantity=2)
        payload["items"].append({**payload["items"][0], "size": "30 × 50 × 12 cm", "quantity": 1})
        self.assertEqual(self.customer.post("/api/orders/", payload, format="json").status_code, 400)
        self.product.refresh_from_db()
        self.assertEqual(self.product.reserved, 0)

    def test_dimensions_and_color_snapshot_survive_edits_and_tracking(self):
        created = self.buy(size="30 × 50 × 12 cm")
        self.assertEqual(created.status_code, 201)
        self.assertEqual(created.data["items"][0]["size"], "30 × 50 × 12 cm")
        self.assertNotIn("stock", created.data["items"][0]["color"])
        self.assertEqual(self.admin.patch(self.url, {"size_type": "standard", "sizes": ["XL"]}, format="json").status_code, 200)
        tracked = self.customer.post("/api/orders/track/", {"reference": created.data["reference"], "phone": "0612345678"})
        self.assertEqual(tracked.data["items"][0]["size"], "30 × 50 × 12 cm")

    def test_delivery_return_and_cancellation_update_only_the_ordered_color(self):
        for terminal in ("cancelled", "returned"):
            order = self.buy(quantity=2).data
            url = f'/api/admin/orders/{order["id"]}/'
            if terminal == "returned":
                self.assertEqual(self.admin.patch(url, {"status": "delivered"}, format="json").status_code, 200)
                self.product.refresh_from_db()
                self.assertEqual([c["stock"] for c in self.product.colors], [0, 0, 3])
                self.assertEqual((self.product.stock, self.product.reserved), (3, 0))
            for _ in range(2):
                self.assertEqual(self.admin.patch(url, {"status": terminal}, format="json").status_code, 200)
            self.product.refresh_from_db()
            self.assertEqual([c["stock"] for c in self.product.colors], [2, 0, 3])
            self.assertEqual((self.product.stock, self.product.reserved), (5, 0))
            self.assertEqual(self.customer.get(self.url).data["colors"][0]["available_stock"], 2)

    def test_carrier_return_releases_color_reservations_without_adding_stock(self):
        order = self.buy(quantity=2).data
        for target in ("shipped", "returned", "returned"):
            self.assertEqual(self.admin.patch(f'/api/admin/orders/{order["id"]}/', {"status": target}, format="json").status_code, 200)
        self.product.refresh_from_db()
        self.assertEqual((self.product.stock, self.product.reserved), (5, 0))
        self.assertEqual(self.product.colors[0]["stock"], 2)

    def test_retry_after_last_color_unit_is_reserved_returns_same_order(self):
        key = str(uuid4())
        payload = self.payload(quantity=2)
        first = self.customer.post("/api/orders/", payload, format="json", HTTP_IDEMPOTENCY_KEY=key)
        second = self.customer.post("/api/orders/", payload, format="json", HTTP_IDEMPOTENCY_KEY=key)
        self.assertEqual((first.status_code, second.status_code), (201, 200))
        self.assertEqual(first.data["reference"], second.data["reference"])
        self.assertEqual(self.customer.get(self.url).data["colors"][0]["reserved"], 2)

    def test_admin_cannot_erase_reservations_or_remove_a_returnable_color(self):
        order = self.buy(quantity=2).data
        colors = deepcopy(self.product.colors)
        colors[0]["stock"] = 1
        self.assertEqual(self.admin.patch(self.url, {"colors": colors}, format="json").status_code, 400)
        self.assertEqual(self.admin.patch(self.url, {"colors": colors[1:]}, format="json").status_code, 400)
        colors[0]["stock"] = 2
        colors[0]["reserved"] = 0
        colors[0]["available_stock"] = 999
        response = self.admin.patch(self.url, {"colors": colors, "stock": 999}, format="json")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["stock"], 5)
        self.assertEqual(response.data["colors"][0]["available_stock"], 0)
        self.admin.patch(f'/api/admin/orders/{order["id"]}/', {"status": "delivered"}, format="json")
        self.assertEqual(self.admin.patch(self.url, {"colors": colors[1:]}, format="json").status_code, 400)

    def test_legacy_stock_can_be_allocated_without_losing_existing_reservations(self):
        self.product.stock_by_color = False
        self.product.save()
        order = self.buy(hex_code="#ffffff", quantity=2).data
        self.assertEqual(self.admin.patch(self.url, {"stock_by_color": True}, format="json").status_code, 400)
        colors = deepcopy(self.product.colors)
        colors[0]["stock"], colors[1]["stock"] = 0, 2
        response = self.admin.patch(self.url, {"stock_by_color": True, "colors": colors}, format="json")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["stock"], 5)
        self.assertEqual(response.data["colors"][1]["available_stock"], 0)
        self.admin.patch(f'/api/admin/orders/{order["id"]}/', {"status": "delivered"}, format="json")
        self.product.refresh_from_db()
        self.assertEqual((self.product.stock, self.product.colors[1]["stock"]), (3, 0))

    def test_color_and_dimension_validation(self):
        for stock in (-1, 1.5, True, "2", 1000000):
            colors = deepcopy(self.product.colors)
            colors[0]["stock"] = stock
            self.assertEqual(self.admin.patch(self.url, {"colors": colors}, format="json").status_code, 400)
        colors = deepcopy(self.product.colors)
        colors.append({**colors[2], "hex": "#AABBCC"})
        self.assertEqual(self.admin.patch(self.url, {"colors": colors}, format="json").status_code, 400)
        for sizes in ([], [""], ["x" * 81], ["24\n46"], ["A"] * 21):
            self.assertEqual(self.admin.patch(self.url, {"sizes": sizes}, format="json").status_code, 400)
        self.assertEqual(self.admin.patch(self.url, {"size_type": "standard"}, format="json").status_code, 400)
        self.assertEqual(self.admin.patch(self.url, {"sizes": [" 24 * 46 ", "24 * 46"]}, format="json").data["sizes"], ["24 * 46"])
        serializer = ProductSerializer(data={
            **self.customer.get(self.url).data, "size_type": "standard", "sizes": ["M", "XL"],
        })
        self.assertTrue(serializer.is_valid(), serializer.errors)
