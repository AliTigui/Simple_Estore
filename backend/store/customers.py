from django.db import transaction
from rest_framework.exceptions import PermissionDenied
from .models import Customer
from .phones import normalize_phone

BLOCKED_PHONE_MESSAGE = "La boutique ne peut pas accepter de nouvelle commande avec ce numéro. Contactez-la pour assistance."


@transaction.atomic
def customer_for_order(phone, first_name, last_name, *, enforce_block=False):
    # Serializes checkout and staff blocking for the same normalized phone.
    phone = normalize_phone(phone)
    customer, _ = Customer.objects.get_or_create(
        phone=phone, defaults={"first_name": first_name, "last_name": last_name},
    )
    customer = Customer.objects.select_for_update().get(pk=customer.pk)
    if enforce_block and customer.review_status == "blocked":
        raise PermissionDenied({"detail": BLOCKED_PHONE_MESSAGE, "code": "phone_blocked"})
    if (customer.first_name, customer.last_name) != (first_name, last_name):
        customer.first_name, customer.last_name = first_name, last_name
        customer.save(update_fields=["first_name", "last_name", "updated_at"])
    return customer
