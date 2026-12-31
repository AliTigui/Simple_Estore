from collections import Counter
from django.db import transaction
from rest_framework.exceptions import ValidationError
from .models import Product
from .customers import customer_for_order

ACTIVE = {"pending", "preparing", "shipped"}


def reserved_by_color(product):
    items = getattr(product, "active_color_items", None)
    if items is None:
        items = product.orderitem_set.filter(order__status__in=ACTIVE).only("color", "quantity")
    quantities = Counter()
    for item in items:
        quantities[item.color.get("hex", "").lower()] += item.quantity
    return quantities


def reserved_by_size(product):
    items = getattr(product, "active_color_items", None)
    if items is None:
        items = product.orderitem_set.filter(order__status__in=ACTIVE).only("color", "size", "quantity")
    quantities = Counter()
    for item in items:
        quantities[(item.color.get("hex", "").lower(), item.size)] += item.quantity
    return quantities


@transaction.atomic
def update_order(order, data):
    # Lock order, then customer, then products in ID order.
    if order.customer_id is None or any(key in data for key in ("phone", "first_name", "last_name")):
        order.customer = customer_for_order(
            data.get("phone", order.phone), data.get("first_name", order.first_name), data.get("last_name", order.last_name),
        )
    target = data.get("status", order.status)
    allowed = {
        "pending": ACTIVE | {"delivered", "cancelled"},
        "preparing": ACTIVE | {"delivered", "cancelled"},
        "shipped": ACTIVE | {"delivered", "returned"},
        "delivered": {"delivered", "returned"},
        "returned": {"returned"},
        "cancelled": {"cancelled"},
    }
    if target not in allowed[order.status]:
        raise ValidationError({"status": "Cette transition de statut n'est pas autorisée."})
    if target != order.status:
        quantities = Counter()
        color_quantities = Counter()
        size_quantities = Counter()
        for item in order.items.all():
            if item.product_id:
                quantities[item.product_id] += item.quantity
                color_quantities[(item.product_id, item.color.get("hex", "").lower())] += item.quantity
                size_quantities[(item.product_id, item.color.get("hex", "").lower(), item.size)] += item.quantity
        products = Product.objects.select_for_update().filter(pk__in=quantities).order_by("pk")
        for product in products:
            quantity = quantities[product.pk]
            if order.status in ACTIVE and target not in ACTIVE:
                product.reserved -= quantity
                if target == "delivered":
                    product.stock -= quantity
            elif order.status == "delivered" and target == "returned":
                product.stock += quantity
            if product.stock_by_color:
                for color in product.colors:
                    amount = color_quantities[(product.pk, color["hex"].lower())]
                    if product.stock_by_size:
                        for size in color["size_stock"]:
                            size_amount = size_quantities[(product.pk, color["hex"].lower(), size)]
                            if order.status in ACTIVE and target == "delivered":
                                color["size_stock"][size] -= size_amount
                            elif order.status == "delivered" and target == "returned":
                                color["size_stock"][size] += size_amount
                    if order.status in ACTIVE and target == "delivered":
                        color["stock"] -= amount
                    elif order.status == "delivered" and target == "returned":
                        color["stock"] += amount
                product.stock = sum(color["stock"] for color in product.colors)
            product.save(update_fields=["stock", "reserved", "colors"])
    for key, value in data.items():
        setattr(order, key, value)
    if "shipping" in data:
        order.shipping_confirmed = True
    order.total = order.subtotal + order.shipping
    order.save()
    return order
