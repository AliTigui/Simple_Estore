from copy import deepcopy
from uuid import uuid4
from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.test import TestCase
from rest_framework.test import APIClient
from .models import Category, Order, Product


class SizeStockTests(TestCase):
    def setUp(self):
        cache.clear()
        self.addCleanup(cache.clear)
        self.admin = APIClient()
        self.admin.force_authenticate(get_user_model().objects.create_user(username="size-stock", is_staff=True))
        self.guest = APIClient()
        Category.objects.create(id="sizes", fr="Test", ar="اختبار")
        response = self.admin.post("/api/products/", {
            "name_fr": "Tailles", "name_ar": "مقاسات", "description_fr": "Test", "description_ar": "اختبار",
            "category": "sizes", "gender": "unisex", "price": 100, "image": "https://example.com/image.jpg",
            "sizes": ["XL", "XXL"], "stock_by_size": True,
            "colors": [
                {"hex": "#000000", "name_fr": "Noir", "name_ar": "أسود", "size_stock": {"XL": 0, "XXL": 2}},
                {"hex": "#ffffff", "name_fr": "Blanc", "name_ar": "أبيض", "size_stock": {"XL": 3, "XXL": 0}},
            ],
        }, format="json")
        self.assertEqual(response.status_code, 201, response.data)
        self.product = Product.objects.get(pk=response.data["id"])
        self.url = f"/api/products/{self.product.pk}/"
        self.payload = {
            "first_name": "Test", "last_name": "Sizes", "phone": "0612345678", "address": "12 Rue des Tests, Alger",
            "items": [{"product_id": self.product.pk, "size": "XXL", "color_hex": "#000000", "quantity": 1}],
        }

    def buy(self, size="XXL", hex_code="#000000", quantity=1, key=None):
        return self.guest.post("/api/orders/", {
            **self.payload, "items": [{**self.payload["items"][0], "size": size, "color_hex": hex_code, "quantity": quantity}],
        }, format="json", **({"HTTP_IDEMPOTENCY_KEY": key} if key else {}))

    def update_order(self, order, **data):
        result = self.admin.patch(f'/api/admin/orders/{order["id"]}/', data, format="json")
        self.assertEqual(result.status_code, 200, result.data)

    def test_totals_are_derived_and_zero_sizes_cannot_be_ordered(self):
        self.assertTrue(self.product.stock_by_color)
        self.assertEqual(self.product.stock, 5)
        self.assertEqual([color["stock"] for color in self.product.colors], [2, 3])
        self.assertEqual(self.buy(size="XL").status_code, 400)
        self.assertEqual(self.buy(hex_code="#ffffff").status_code, 400)
        self.assertEqual(self.buy(quantity=3).status_code, 400)
        self.assertEqual(Order.objects.count(), 0)
        self.assertEqual(self.buy(quantity=2).status_code, 201)
        self.assertEqual(self.buy(size="XL", hex_code="#ffffff", quantity=3).status_code, 201)
        data = self.guest.get(self.url).data
        self.assertEqual(data["colors"][0]["size_available_stock"], {"XL": 0, "XXL": 0})
        self.assertEqual(data["colors"][0]["size_reserved"], {"XL": 0, "XXL": 2})
        self.assertEqual(data["reserved"], 5)

    def test_split_duplicate_size_lines_are_aggregated_and_rolled_back(self):
        payload = deepcopy(self.payload)
        payload["items"] *= 3
        self.assertEqual(self.guest.post("/api/orders/", payload, format="json").status_code, 400)
        self.product.refresh_from_db()
        self.assertEqual(self.product.reserved, 0)
        self.assertFalse(Order.objects.exists())

    def test_same_size_is_independent_across_colors_and_sizes_share_color_total(self):
        colors = deepcopy(self.product.colors)
        colors[0]["size_stock"] = {"XL": 1, "XXL": 1}
        self.assertEqual(self.admin.patch(self.url, {"colors": colors}, format="json").status_code, 200)
        self.assertEqual(self.buy(size="XL").status_code, 201)
        self.assertEqual(self.buy(size="XL").status_code, 400)
        self.assertEqual(self.buy().status_code, 201)
        self.assertEqual(self.buy(size="XL", hex_code="#ffffff", quantity=3).status_code, 201)

    def test_deliver_return_cancel_and_carrier_return_preserve_exact_size_stock(self):
        order = self.buy(quantity=2).data
        self.update_order(order, status="delivered")
        self.update_order(order, status="delivered")
        self.product.refresh_from_db()
        self.assertEqual(self.product.colors[0]["size_stock"], {"XL": 0, "XXL": 0})
        self.assertEqual((self.product.stock, self.product.reserved), (3, 0))
        self.update_order(order, status="returned")
        self.update_order(order, status="returned")
        for statuses in (["cancelled", "cancelled"], ["shipped", "returned", "returned"]):
            order = self.buy(quantity=2).data
            for status in statuses:
                self.update_order(order, status=status)
            self.product.refresh_from_db()
            self.assertEqual(self.product.colors[0]["size_stock"], {"XL": 0, "XXL": 2})
            self.assertEqual(self.product.colors[1]["size_stock"], {"XL": 3, "XXL": 0})
            self.assertEqual((self.product.stock, self.product.reserved), (5, 0))

    def test_last_size_retry_does_not_duplicate_reservations(self):
        key = str(uuid4())
        first = self.buy(quantity=2, key=key)
        retry = self.buy(quantity=2, key=key)
        self.assertEqual((first.status_code, retry.status_code), (201, 200))
        self.assertEqual(first.data["reference"], retry.data["reference"])
        self.assertEqual(self.buy().status_code, 400)
        self.assertNotIn("size_stock", first.data["items"][0]["color"])
        self.assertEqual(self.guest.get(self.url).data["colors"][0]["size_reserved"]["XXL"], 2)

    def test_reserved_size_stock_cannot_be_lowered_and_calculated_fields_are_ignored(self):
        self.buy(quantity=2)
        data = self.guest.get(self.url).data
        colors = deepcopy(data["colors"])
        colors[0]["size_stock"]["XXL"] = 1
        self.assertEqual(self.admin.patch(self.url, {"colors": colors}, format="json").status_code, 400)
        colors[0]["size_stock"]["XXL"] = 2
        colors[0].update(stock=999, size_reserved={"XXL": 0}, size_available_stock={"XXL": 999})
        response = self.admin.patch(self.url, {"colors": colors, "stock": 999, "reserved": 0}, format="json")
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.data["stock"], 5)
        self.assertEqual(response.data["reserved"], 2)
        self.assertEqual(response.data["colors"][0]["size_available_stock"]["XXL"], 0)

    def test_active_and_delivered_sizes_remain_available_for_inventory_transitions(self):
        order = self.buy().data
        colors = deepcopy(self.product.colors)
        for color in colors:
            del color["size_stock"]["XXL"]
        for status in ("pending", "delivered"):
            if status == "delivered":
                self.update_order(order, status=status)
            self.assertEqual(self.admin.patch(self.url, {"sizes": ["XL"], "colors": colors}, format="json").status_code, 400)
        self.update_order(order, status="returned")
        self.assertEqual(self.admin.patch(self.url, {"sizes": ["XL"], "colors": colors}, format="json").status_code, 200)

    def test_size_map_validation(self):
        for value in (None, [], {}, {"XL": 0}, {"XL": 0, "XXL": 2, "L": 1}):
            colors = deepcopy(self.product.colors)
            colors[0]["size_stock"] = value
            self.assertEqual(self.admin.patch(self.url, {"colors": colors}, format="json").status_code, 400, value)
        for value in (-1, True, 1.5, "2", 1000000):
            colors = deepcopy(self.product.colors)
            colors[0]["size_stock"]["XL"] = value
            self.assertEqual(self.admin.patch(self.url, {"colors": colors}, format="json").status_code, 400, value)

    def test_legacy_color_stock_can_be_allocated_with_existing_reservations(self):
        self.assertEqual(self.admin.patch(self.url, {"stock_by_size": False}, format="json").status_code, 200)
        order = self.buy(size="XL", quantity=2).data
        self.assertEqual(self.admin.patch(self.url, {"stock_by_size": True}, format="json").status_code, 400)
        colors = deepcopy(self.product.colors)
        colors[0]["size_stock"] = {"XL": 2, "XXL": 0}
        response = self.admin.patch(self.url, {"stock_by_size": True, "colors": colors}, format="json")
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.data["colors"][0]["size_available_stock"]["XL"], 0)
        self.update_order(order, status="delivered")
        self.update_order(order, status="returned")
        self.product.refresh_from_db()
        self.assertEqual(self.product.colors[0]["size_stock"], {"XL": 2, "XXL": 0})

    def test_disabling_size_tracking_discards_obsolete_allocations(self):
        order = self.buy().data
        response = self.admin.patch(self.url, {"stock_by_size": False}, format="json")
        self.assertEqual(response.status_code, 200)
        self.assertNotIn("size_stock", response.data["colors"][0])
        self.update_order(order, status="delivered")
        self.update_order(order, status="returned")
        self.product.refresh_from_db()
        self.assertEqual((self.product.stock, self.product.colors[0]["stock"]), (5, 2))
        self.assertEqual(self.admin.patch(self.url, {"stock_by_size": True}, format="json").status_code, 400)

    def test_dimension_options_can_also_have_individual_stock(self):
        colors = deepcopy(self.product.colors)
        for color in colors:
            color["size_stock"] = {"24 * 46 cm": 0, "30 × 50 cm": 2}
        response = self.admin.patch(self.url, {
            "size_type": "dimensions", "sizes": ["24 * 46 cm", "30 × 50 cm"], "colors": colors,
        }, format="json")
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(self.buy(size="24 * 46 cm").status_code, 400)
        self.assertEqual(self.buy(size="30 × 50 cm").status_code, 201)
