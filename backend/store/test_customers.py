from concurrent.futures import ThreadPoolExecutor
from threading import Event
from unittest import skipUnless
from uuid import uuid4
from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.db import connection, close_old_connections, transaction
from django.db.migrations.executor import MigrationExecutor
from django.test import TestCase, TransactionTestCase
from rest_framework.test import APIClient
from .models import Category, CheckoutAttempt, Customer, CustomerActivity, Order, Product


class CustomerHistoryTests(TestCase):
    def setUp(self):
        cache.clear()
        self.addCleanup(cache.clear)
        self.staff = get_user_model().objects.create_user(username="customers", is_staff=True)
        self.admin = APIClient()
        self.admin.force_authenticate(self.staff)
        self.guest = APIClient()
        category = Category.objects.create(id="customers", fr="Test", ar="اختبار")
        self.product = Product.objects.create(
            category=category, name_fr="Sac", name_ar="حقيبة", gender="unisex",
            description_fr="Test", description_ar="اختبار", price=100, stock=50,
            image="/brand/product-placeholder.svg", sizes=["24 * 46 cm"], size_type="dimensions",
            stock_by_color=True,
            colors=[{"hex": "#000000", "name_fr": "Noir", "name_ar": "أسود", "stock": 50}],
        )
        self.payload = {
            "first_name": "Sara", "last_name": "Amrani", "phone": "0612345678",
            "address": "12 Rue des Tests, Alger",
            "items": [{"product_id": self.product.pk, "size": "24 * 46 cm", "color_hex": "#000000", "quantity": 1}],
        }

    def buy(self, **overrides):
        response = self.guest.post("/api/orders/", {**self.payload, **overrides}, format="json")
        self.assertEqual(response.status_code, 201, response.data)
        return Order.objects.get(pk=response.data["id"])

    def url(self, customer):
        return f"/api/admin/customers/{customer.pk}/"

    def test_phone_formats_share_history_and_historical_names_remain_searchable(self):
        first = self.buy()
        second = self.buy(first_name="سارة", last_name="أمراني", phone="+213 612 34 56 78")
        self.assertEqual(first.customer_id, second.customer_id)
        for search in ("Amrani Sara", "سارة أمراني", "61234", "+213 612 34 56 78", "٠٦١٢٣٤٥٦٧٨", "00213612345678", "213612345678"):
            result = self.admin.get("/api/admin/customers/", {"search": search})
            self.assertEqual(result.status_code, 200, result.data)
            self.assertEqual(result.data["count"], 1, search)
            self.assertEqual(result.data["results"][0]["total_orders"], 2)
        self.assertEqual(self.admin.get("/api/admin/customers/", {"search": "Missing"}).data["count"], 0)

    def test_counts_distinguish_returns_refusals_and_successful_orders(self):
        customer = self.buy().customer
        for status, reason in [
            ("delivered", ""), ("returned", "damaged"), ("returned", "refused"),
            ("cancelled", "customer_cancelled"), ("shipped", ""),
        ]:
            Order.objects.create(
                customer=customer, first_name="Earlier", last_name="Name", phone=customer.phone,
                address=self.payload["address"], status=status, incident_reason=reason,
                subtotal=100, shipping=0, total=100,
            )
        result = self.admin.get("/api/admin/customers/", {"search": "Earlier Name"}).data["results"][0]
        self.assertEqual(
            [result[key] for key in ("total_orders", "delivered_orders", "returned_orders", "cancelled_orders", "active_orders", "refused_orders")],
            [6, 1, 2, 1, 2, 1],
        )
        self.assertEqual(result["review_status"], "normal")
        self.assertEqual(self.admin.get("/api/admin/customers/", {"review_status": "blocked"}).data["count"], 0)
        self.assertEqual(self.admin.get("/api/admin/customers/", {"review_status": "invalid"}).status_code, 400)

    def test_customer_endpoints_are_staff_only_and_not_cached(self):
        customer = self.buy().customer
        regular = APIClient()
        regular.force_authenticate(get_user_model().objects.create_user(username="regular"))
        for client in (self.guest, regular):
            for url in ("/api/admin/customers/", self.url(customer), self.url(customer) + "orders/"):
                self.assertEqual(client.get(url).status_code, 403)
            self.assertEqual(client.patch(self.url(customer), {"review_status": "blocked"}, format="json").status_code, 403)
        response = self.admin.get(self.url(customer))
        self.assertIn("no-store", response["Cache-Control"])
        self.assertEqual(self.admin.post("/api/admin/customers/", {}, format="json").status_code, 405)
        self.assertEqual(self.admin.delete(self.url(customer)).status_code, 405)

    def test_session_writes_require_csrf(self):
        customer = self.buy().customer
        client = APIClient(enforce_csrf_checks=True)
        client.force_login(self.staff)
        self.assertEqual(client.patch(self.url(customer), {"review_status": "blocked"}, format="json").status_code, 403)
        token = client.get("/api/auth/session/").data["csrfToken"]
        self.assertEqual(client.patch(self.url(customer), {"review_status": "blocked"}, format="json", HTTP_X_CSRFTOKEN=token).status_code, 200)

    def test_private_fields_never_reach_checkout_retry_or_tracking(self):
        key = str(uuid4())
        response = self.guest.post("/api/orders/", self.payload, format="json", HTTP_IDEMPOTENCY_KEY=key)
        order = Order.objects.get(pk=response.data["id"])
        self.admin.patch(self.url(order.customer), {"review_status": "watch", "notes": "Private customer note"}, format="json")
        edited = self.admin.patch(
            f"/api/admin/orders/{order.pk}/", {"incident_reason": "refused", "staff_note": "Private order note"}, format="json",
        )
        self.assertEqual(edited.data["staff_note"], "Private order note")
        retried = self.guest.post("/api/orders/", self.payload, format="json", HTTP_IDEMPOTENCY_KEY=key)
        tracking = self.guest.post("/api/orders/track/", {"reference": order.reference, "phone": order.phone})
        for result in (response, retried, tracking):
            for field in ("customer", "customer_id", "notes", "review_status", "incident_reason", "staff_note", "activities"):
                self.assertNotIn(field, result.data)
            self.assertNotIn("Private", str(result.data))
        history = self.admin.get(self.url(order.customer) + "orders/")
        self.assertEqual(history.data["results"][0]["incident_reason"], "refused")

    def test_blocking_all_phone_formats_rolls_back_without_reservations(self):
        customer = self.buy().customer
        self.admin.patch(self.url(customer), {"review_status": "blocked", "notes": "Repeated refusal"}, format="json")
        for phone in ("0612345678", "+213 612 34 56 78", "00213-612345678", "٠٦١٢٣٤٥٦٧٨", "213612345678", "+213 (0) 612345678"):
            key = str(uuid4())
            result = self.guest.post(
                "/api/orders/", {**self.payload, "phone": phone, "first_name": "Changed"},
                format="json", HTTP_IDEMPOTENCY_KEY=key,
            )
            self.assertEqual(result.status_code, 403, (phone, result.data))
            self.assertEqual(result.data["code"], "phone_blocked")
            self.assertFalse(CheckoutAttempt.objects.filter(pk=key).exists())
        self.product.refresh_from_db()
        customer.refresh_from_db()
        self.assertEqual((self.product.stock, self.product.reserved), (50, 1))
        self.assertEqual(customer.first_name, "Sara")
        self.assertEqual(Order.objects.count(), 1)

    def test_unblock_and_manage_existing_orders_while_blocked(self):
        order = self.buy()
        self.admin.patch(self.url(order.customer), {"review_status": "blocked"}, format="json")
        for status in ("delivered", "returned"):
            response = self.admin.patch(f"/api/admin/orders/{order.pk}/", {"status": status}, format="json")
            self.assertEqual(response.status_code, 200)
        response = self.admin.patch(self.url(order.customer), {"review_status": "good"}, format="json")
        self.assertEqual(response.status_code, 200)
        self.buy(phone="+213612345678")
        self.product.refresh_from_db()
        self.assertEqual((self.product.stock, self.product.reserved), (50, 1))

    def test_completed_retry_is_allowed_after_block_but_new_order_is_rejected(self):
        key = str(uuid4())
        first = self.guest.post("/api/orders/", self.payload, format="json", HTTP_IDEMPOTENCY_KEY=key)
        customer = Order.objects.get(pk=first.data["id"]).customer
        self.admin.patch(self.url(customer), {"review_status": "blocked"}, format="json")
        retried = self.guest.post("/api/orders/", self.payload, format="json", HTTP_IDEMPOTENCY_KEY=key)
        self.assertEqual(retried.status_code, 200)
        self.assertEqual(retried.data["reference"], first.data["reference"])
        self.assertEqual(self.guest.post("/api/orders/", self.payload, format="json").status_code, 403)
        self.assertEqual(Order.objects.count(), 1)

    def test_activity_logs_changed_reviews_and_notes_with_actor(self):
        customer = self.buy().customer
        url = self.url(customer)
        for payload in ({"review_status": "watch", "notes": "Call first"}, {"notes": "Confirmed"}, {"review_status": "blocked"}):
            self.assertEqual(self.admin.patch(url, payload, format="json").status_code, 200)
        self.admin.patch(url, {"review_status": "blocked", "notes": "Confirmed"}, format="json")
        activities = self.admin.get(url).data["activities"]
        self.assertEqual(len(activities), 3)
        self.assertEqual(activities[0]["previous_status"], "watch")
        self.assertEqual(activities[0]["actor_name"], self.staff.username)
        self.assertEqual(activities[-1]["notes"], "Call first")
        self.assertEqual(self.admin.patch(url, {"review_status": "bad"}, format="json").status_code, 400)
        self.assertEqual(self.admin.patch(url, {"notes": "x" * 2001}, format="json").status_code, 400)
        self.assertEqual(CustomerActivity.objects.count(), 3)

    def test_phone_and_name_are_read_only_and_public_cannot_set_private_fields(self):
        order = self.buy(review_status="good", notes="Ignore", staff_note="Ignore", incident_reason="refused")
        self.admin.patch(self.url(order.customer), {"phone": "0777777777", "first_name": "Fake"}, format="json")
        order.customer.refresh_from_db()
        self.assertEqual(order.customer.phone, self.payload["phone"])
        self.assertEqual(order.customer.first_name, "Sara")
        self.assertEqual((order.staff_note, order.incident_reason, order.customer.notes), ("", "", ""))
        self.assertEqual(order.customer.review_status, "normal")

    def test_admin_phone_correction_reassigns_history_without_moving_block(self):
        order = self.buy()
        original_customer = order.customer
        self.admin.patch(self.url(original_customer), {"review_status": "blocked"}, format="json")
        changed = self.admin.patch(f"/api/admin/orders/{order.pk}/", {"phone": "+213 712345678", "first_name": "Corrected"}, format="json")
        self.assertEqual(changed.status_code, 200)
        order.refresh_from_db()
        self.assertNotEqual(order.customer_id, original_customer.pk)
        self.assertEqual(order.customer.phone, "0712345678")
        self.assertEqual(order.customer.review_status, "normal")
        self.assertEqual(self.admin.get(self.url(original_customer)).data["total_orders"], 0)
        original_customer.refresh_from_db()
        self.assertEqual(original_customer.review_status, "blocked")

    def test_failed_checkout_or_order_update_rolls_back_customer_changes(self):
        payload = {**self.payload, "items": [{**self.payload["items"][0], "size": "Missing"}]}
        self.assertEqual(self.guest.post("/api/orders/", payload, format="json").status_code, 400)
        self.assertFalse(Customer.objects.exists())
        order = self.buy()
        self.assertEqual(self.admin.patch(
            f"/api/admin/orders/{order.pk}/", {"phone": "0712345678", "status": "returned"}, format="json",
        ).status_code, 400)
        self.assertFalse(Customer.objects.filter(phone="0712345678").exists())
        order.refresh_from_db()
        self.assertEqual(order.customer.phone, self.payload["phone"])

    def test_customer_and_order_pagination_and_missing_records(self):
        customer = self.buy().customer
        for index in range(21):
            Customer.objects.create(phone=f"07{index:08d}", first_name="Page", last_name=str(index))
            Order.objects.create(
                customer=customer, first_name="Sara", last_name="Amrani", phone=customer.phone,
                address="Test", subtotal=0, shipping=0, total=0,
            )
        for url in ("/api/admin/customers/", self.url(customer) + "orders/"):
            first = self.admin.get(url).data
            second = self.admin.get(url, {"page": 2}).data
            self.assertEqual((first["count"], len(first["results"]), len(second["results"])), (22, 20, 2))
            self.assertFalse(set(row["id"] for row in first["results"]) & set(row["id"] for row in second["results"]))
            self.assertEqual(self.admin.get(url, {"page": 3}).status_code, 404)
        self.assertEqual(self.admin.get("/api/admin/customers/999999/").status_code, 404)


class CustomerMigrationTests(TransactionTestCase):
    def test_migration_groups_existing_formats_preserving_orders(self):
        executor = MigrationExecutor(connection)
        executor.migrate([("store", "0007_color_stock_dimensions")])
        try:
            before = executor.loader.project_state([("store", "0007_color_stock_dimensions")]).apps.get_model("store", "Order")
            ids = []
            for index, phone in enumerate(("0612345678", "+213 612345678", "00213612345678", "٠٦١٢٣٤٥٦٧٨", "213612345678", "+213(0)612345678")):
                ids.append(before.objects.create(
                    first_name=f"Name{index}", last_name="Migration", phone=phone,
                    address="Historic address", status="returned", subtotal=200, shipping=50, total=250,
                ).pk)
            snapshot = list(before.objects.filter(pk__in=ids).order_by("pk").values())
            executor = MigrationExecutor(connection)
            executor.migrate([("store", "0008_customer_history")])
            orders = Order.objects.filter(pk__in=ids).order_by("pk")
            self.assertEqual(orders.values("customer_id").distinct().count(), 1)
            customer = orders.first().customer
            self.assertEqual(customer.phone, "0612345678")
            self.assertEqual(customer.first_name, "Name5")
            self.assertEqual(customer.review_status, "normal")
            for previous, current in zip(snapshot, orders.values()):
                self.assertEqual(previous, {key: current[key] for key in previous})
            # Historical international phone text still tracks via the linked identity.
            response = APIClient().post("/api/orders/track/", {"reference": orders[1].reference, "phone": "0612345678"})
            self.assertEqual(response.status_code, 200)
        finally:
            executor = MigrationExecutor(connection)
            executor.migrate(executor.loader.graph.leaf_nodes("store"))


@skipUnless(connection.vendor == "postgresql", "Row locks require PostgreSQL.")
class ConcurrentCustomerTests(TransactionTestCase):
    def test_checkout_waiting_for_admin_block_cannot_create_order(self):
        cache.clear()
        customer = Customer.objects.create(phone="0612345678", first_name="Test", last_name="Lock")
        category = Category.objects.create(id="lock", fr="Test", ar="اختبار")
        product = Product.objects.create(
            category=category, name_fr="Test", name_ar="اختبار", gender="unisex", price=100, stock=2,
            sizes=["M"], colors=[{"hex": "#000000", "name_fr": "Noir", "name_ar": "أسود"}],
        )
        started = Event()

        def checkout():
            close_old_connections()
            try:
                started.set()
                return APIClient().post("/api/orders/", {
                    "first_name": "Test", "last_name": "Lock", "phone": "+213612345678",
                    "address": "12 Rue du Test, Alger",
                    "items": [{"product_id": product.pk, "size": "M", "color_hex": "#000000", "quantity": 1}],
                }, format="json").status_code
            finally:
                close_old_connections()

        # The admin holds the same row lock as checkout until the block commits.
        with ThreadPoolExecutor(max_workers=1) as pool:
            with transaction.atomic():
                locked = Customer.objects.select_for_update().get(pk=customer.pk)
                future = pool.submit(checkout)
                self.assertTrue(started.wait(timeout=10))
                locked.review_status = "blocked"
                locked.save()
            self.assertEqual(future.result(timeout=20), 403)
        self.assertFalse(Order.objects.exists())
        product.refresh_from_db()
        self.assertEqual(product.reserved, 0)
