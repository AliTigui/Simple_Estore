from collections import Counter
from django.db import transaction
from rest_framework.exceptions import ValidationError
from .models import Product

ACTIVE = {"pending", "preparing", "shipped"}


@transaction.atomic
def update_order(order, data):
    # The caller locks the order first; products are always locked in ID order.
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
        for item in order.items.all():
            if item.product_id:
                quantities[item.product_id] += item.quantity
        products = Product.objects.select_for_update().filter(pk__in=quantities).order_by("pk")
        for product in products:
            quantity = quantities[product.pk]
            if order.status in ACTIVE and target not in ACTIVE:
                product.reserved -= quantity
                if target == "delivered":
                    product.stock -= quantity
            elif order.status == "delivered" and target == "returned":
                product.stock += quantity
            product.save(update_fields=["stock", "reserved"])
    for key, value in data.items():
        setattr(order, key, value)
    if "shipping" in data:
        order.shipping_confirmed = True
    order.total = order.subtotal + order.shipping
    order.save()
    return order
