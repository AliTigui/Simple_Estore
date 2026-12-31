import secrets
from django.conf import settings
from django.db import models


def order_reference():
    return f"EP-{secrets.token_hex(5).upper()}"


class StoreSetting(models.Model):
    key = models.CharField(max_length=80, primary_key=True)
    value = models.JSONField(default=dict)


class Category(models.Model):
    id = models.SlugField(max_length=60, primary_key=True)
    fr = models.CharField(max_length=100)
    ar = models.CharField(max_length=100)

    class Meta:
        ordering = ["fr"]

    def __str__(self):
        return self.fr


class Product(models.Model):
    name_fr = models.CharField(max_length=160)
    name_ar = models.CharField(max_length=160)
    description_fr = models.TextField()
    description_ar = models.TextField()
    category = models.ForeignKey(Category, db_column="category", on_delete=models.PROTECT, related_name="products")
    gender = models.CharField(max_length=10, choices=[("femme", "Femme"), ("homme", "Homme"), ("unisex", "Unisexe")])
    price = models.DecimalField(max_digits=9, decimal_places=2)
    old_price = models.DecimalField(max_digits=9, decimal_places=2, null=True, blank=True)
    image = models.CharField(max_length=1000)
    colors = models.JSONField(default=list)
    sizes = models.JSONField(default=list)
    size_type = models.CharField(max_length=12, choices=[("standard", "Tailles standard"), ("dimensions", "Dimensions / texte")], default="standard")
    stock_by_color = models.BooleanField(default=False)
    stock_by_size = models.BooleanField(default=False)
    stock = models.PositiveIntegerField(default=0)
    reserved = models.PositiveIntegerField(default=0, editable=False)

    @property
    def available_stock(self):
        return self.stock - self.reserved
    badge = models.CharField(max_length=20, blank=True, choices=[("", "Aucun"), ("new", "Nouveau"), ("bestseller", "Best-seller")])
    material_fr = models.CharField(max_length=160, blank=True)
    material_ar = models.CharField(max_length=160, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["id"]
        constraints = [
            models.CheckConstraint(condition=models.Q(price__gt=0), name="product_price_positive"),
            models.CheckConstraint(condition=models.Q(stock__gte=models.F("reserved")), name="stock_covers_reservations"),
        ]

    def __str__(self):
        return self.name_fr


class Customer(models.Model):
    REVIEW_STATUSES = [("normal", "À évaluer"), ("good", "Bon historique"), ("watch", "À surveiller"), ("blocked", "Bloqué")]
    phone = models.CharField(max_length=25, unique=True)
    first_name = models.CharField(max_length=80)
    last_name = models.CharField(max_length=80)
    review_status = models.CharField(max_length=12, choices=REVIEW_STATUSES, default="normal")
    notes = models.TextField(max_length=2000, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f"{self.first_name} {self.last_name} — {self.phone}"


class CustomerActivity(models.Model):
    customer = models.ForeignKey(Customer, related_name="activities", on_delete=models.CASCADE)
    actor = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, on_delete=models.SET_NULL)
    previous_status = models.CharField(max_length=12)
    review_status = models.CharField(max_length=12)
    notes = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at", "-pk"]


class Order(models.Model):
    STATUSES = [("pending", "Confirmée"), ("preparing", "En préparation"), ("shipped", "Expédiée"), ("delivered", "Livrée"), ("cancelled", "Annulée"), ("returned", "Retournée")]
    reference = models.CharField(max_length=20, default=order_reference, unique=True, editable=False)
    first_name = models.CharField(max_length=80)
    last_name = models.CharField(max_length=80)
    phone = models.CharField(max_length=25)
    customer = models.ForeignKey(Customer, null=True, blank=True, related_name="orders", on_delete=models.SET_NULL)
    address = models.TextField(max_length=500)
    status = models.CharField(max_length=20, choices=STATUSES, default="pending")
    subtotal = models.DecimalField(max_digits=10, decimal_places=2)
    shipping = models.DecimalField(max_digits=6, decimal_places=2)
    shipping_confirmed = models.BooleanField(default=False)
    total = models.DecimalField(max_digits=10, decimal_places=2)
    tracking_number = models.CharField(max_length=100, blank=True)
    INCIDENT_REASONS = [
        ("", "Aucun motif renseigné"), ("refused", "Colis refusé"),
        ("unreachable", "Client injoignable"), ("customer_cancelled", "Annulation demandée"),
        ("damaged", "Article endommagé"), ("wrong_item", "Article incorrect"), ("other", "Autre"),
    ]
    incident_reason = models.CharField(max_length=24, choices=INCIDENT_REASONS, blank=True)
    staff_note = models.TextField(max_length=2000, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return self.reference


class OrderItem(models.Model):
    order = models.ForeignKey(Order, related_name="items", on_delete=models.CASCADE)
    product = models.ForeignKey(Product, null=True, on_delete=models.SET_NULL)
    name_fr = models.CharField(max_length=160)
    name_ar = models.CharField(max_length=160)
    image = models.CharField(max_length=1000)
    size = models.CharField(max_length=80)
    color = models.JSONField()
    quantity = models.PositiveIntegerField()
    price = models.DecimalField(max_digits=9, decimal_places=2)


class CheckoutAttempt(models.Model):
    key = models.UUIDField(primary_key=True)
    payload = models.JSONField()
    order = models.OneToOneField(Order, null=True, on_delete=models.CASCADE)
    created_at = models.DateTimeField(auto_now_add=True)
