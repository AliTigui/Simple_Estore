from concurrent.futures import ThreadPoolExecutor
from threading import Barrier
from unittest import skipUnless
from django.contrib.auth import get_user_model
from django.db import connection, close_old_connections
from django.db.migrations.executor import MigrationExecutor
from django.test import TransactionTestCase
from rest_framework.test import APIClient
from .models import Category, Product, StoreSetting
from uuid import uuid4


class InventoryMigrationTests(TransactionTestCase):
    def test_existing_orders_are_preserved_and_active_deductions_become_reservations(self):
        executor = MigrationExecutor(connection)
        executor.migrate([("store", "0001_initial")])
        old = executor.loader.project_state([("store", "0001_initial")]).apps
        ProductBefore = old.get_model("store", "Product")
        OrderBefore = old.get_model("store", "Order")
        ItemBefore = old.get_model("store", "OrderItem")
        product = ProductBefore.objects.create(
            name_fr="Migration", name_ar="اختبار", description_fr="Test", description_ar="اختبار",
            category="tshirts", gender="unisex", price=100, stock=5,
            image="https://example.com/image.jpg", sizes=["M"], colors=[],
        )
        for index, (status, quantity) in enumerate([("pending", 2), ("shipped", 3), ("delivered", 4), ("cancelled", 1)]):
            order = OrderBefore.objects.create(
                reference=f"EP-MIGRATION-{index}", first_name="Test", last_name="Migration",
                phone="0612345678", address="12 Rue du Test, Alger", status=status,
                subtotal=quantity * 100, shipping=35, total=quantity * 100 + 35,
            )
            ItemBefore.objects.create(order=order, product=product, name_fr="Migration", name_ar="اختبار",
                                      image=product.image, size="M", color={}, quantity=quantity, price=100)
        snapshot = list(OrderBefore.objects.order_by("pk").values())
        try:
            executor = MigrationExecutor(connection)
            executor.migrate([("store", "0002_inventory_categories")])
            current = executor.loader.project_state([("store", "0002_inventory_categories")]).apps
            after = current.get_model("store", "Product").objects.get(pk=product.pk)
            self.assertEqual((after.stock, after.reserved), (10, 5))
            self.assertEqual(after.category_id, "tshirts")
            self.assertEqual(list(current.get_model("store", "Order").objects.order_by("pk").values()), snapshot)
        finally:
            executor = MigrationExecutor(connection)
            executor.migrate(executor.loader.graph.leaf_nodes("store"))


@skipUnless(connection.vendor == "postgresql", "Row-lock concurrency is verified against PostgreSQL.")
class ConcurrentInventoryTests(TransactionTestCase):
    def setUp(self):
        category, _ = Category.objects.get_or_create(id="test", defaults={"fr": "Test", "ar": "اختبار"})
        self.product = Product.objects.create(
            name_fr="Concurrency", name_ar="اختبار", description_fr="Test", description_ar="اختبار",
            category=category, gender="unisex", price=100, stock=2,
            image="https://example.com/image.jpg", sizes=["M"],
            colors=[{"hex": "#ffffff", "name_fr": "Blanc", "name_ar": "أبيض"}],
        )
        StoreSetting.objects.update_or_create(key="delivery", defaults={"value": {"shipping_fee": "35.00"}})
        self.admin = get_user_model().objects.create_user(username="concurrency", is_staff=True)
        self.payload = {
            "first_name": "Test", "last_name": "Concurrency", "phone": "0612345678",
            "address": "12 Rue des Tests, Alger", "items": [
                {"product_id": self.product.pk, "size": "M", "color_hex": "#ffffff", "quantity": 2},
            ],
        }

    def race(self, action):
        barrier = Barrier(2)

        def run():
            close_old_connections()
            try:
                client = APIClient()
                client.force_authenticate(self.admin)
                barrier.wait(timeout=10)
                return action(client)
            finally:
                close_old_connections()

        with ThreadPoolExecutor(max_workers=2) as pool:
            futures = [pool.submit(run) for _ in range(2)]
            return [future.result(timeout=20) for future in futures]

    def test_concurrent_checkouts_cannot_reserve_the_same_units(self):
        statuses = self.race(lambda client: client.post("/api/orders/", self.payload, format="json").status_code)
        self.assertEqual(sorted(statuses), [201, 400])
        self.product.refresh_from_db()
        self.assertEqual((self.product.stock, self.product.reserved), (2, 2))

    def test_concurrent_checkout_retries_create_one_order(self):
        key = str(uuid4())
        codes = self.race(lambda client: client.post("/api/orders/", self.payload, format="json", HTTP_IDEMPOTENCY_KEY=key).status_code)
        self.assertEqual(sorted(codes), [200, 201])
        self.product.refresh_from_db()
        self.assertEqual(self.product.reserved, 2)
        self.assertEqual(self.product.orderitem_set.count(), 1)

    def test_concurrent_checkouts_cannot_oversell_one_color_with_other_stock_remaining(self):
        self.product.stock_by_color = True
        self.product.colors[0]["stock"] = 2
        self.product.colors.append({"hex": "#000000", "name_fr": "Noir", "name_ar": "أسود", "stock": 8})
        self.product.stock = 10
        self.product.save()
        codes = self.race(lambda client: client.post("/api/orders/", self.payload, format="json").status_code)
        self.assertEqual(sorted(codes), [201, 400])
        self.product.refresh_from_db()
        self.assertEqual((self.product.stock, self.product.reserved), (10, 2))

    def test_concurrent_delivery_and_return_requests_are_idempotent(self):
        client = APIClient()
        client.force_authenticate(self.admin)
        order = client.post("/api/orders/", self.payload, format="json").data
        for status, stock in [("delivered", 0), ("returned", 2)]:
            codes = self.race(lambda client: client.patch(f'/api/admin/orders/{order["id"]}/', {"status": status}, format="json").status_code)
            self.assertEqual(codes, [200, 200])
            self.product.refresh_from_db()
            self.assertEqual((self.product.stock, self.product.reserved), (stock, 0))

    def test_concurrent_different_customers_cannot_oversell_one_size(self):
        self.product.stock_by_color = True
        self.product.stock_by_size = True
        self.product.sizes = ["M", "XL"]
        self.product.colors[0].update(stock=10, size_stock={"M": 2, "XL": 8})
        self.product.stock = 10
        self.product.save()
        codes = self.race(lambda client: client.post(
            "/api/orders/", {**self.payload, "phone": f"07{uuid4().int % 10**8:08d}"}, format="json",
        ).status_code)
        self.assertEqual(sorted(codes), [201, 400])
        self.product.refresh_from_db()
        self.assertEqual((self.product.stock, self.product.reserved), (10, 2))

    def test_concurrent_size_delivery_and_return_updates_are_idempotent(self):
        self.product.stock_by_color = True
        self.product.stock_by_size = True
        self.product.colors[0].update(stock=2, size_stock={"M": 2})
        self.product.save()
        client = APIClient()
        client.force_authenticate(self.admin)
        order = client.post("/api/orders/", self.payload, format="json").data
        for status, stock in [("delivered", 0), ("returned", 2)]:
            codes = self.race(lambda client: client.patch(
                f'/api/admin/orders/{order["id"]}/', {"status": status}, format="json",
            ).status_code)
            self.assertEqual(codes, [200, 200])
            self.product.refresh_from_db()
            self.assertEqual((self.product.stock, self.product.reserved, self.product.colors[0]["size_stock"]["M"]), (stock, 0, stock))
