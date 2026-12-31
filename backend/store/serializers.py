import re
from copy import deepcopy
from django.conf import settings
from django.core.validators import URLValidator
from django.core.exceptions import ValidationError as DjangoValidationError
from django.core.files.storage import default_storage
from rest_framework import serializers
from .models import Category, Order, OrderItem, Product, Customer, CustomerActivity
from urllib.parse import urlsplit
from PIL import Image, UnidentifiedImageError
from .inventory import ACTIVE, reserved_by_color, reserved_by_size
from .phones import normalize_phone


def validate_image_reference(value):
    if value.startswith(("/media/products/", "/media/landing/")) and ".." not in value:
        if default_storage.exists(value.removeprefix("/media/")):
            return value
    try:
        URLValidator(schemes=["https", "http"])(value)
    except DjangoValidationError:
        raise serializers.ValidationError("Téléversez une photo ou saisissez une URL http(s) valide.")
    return value


class LocalLinkField(serializers.CharField):
    def to_internal_value(self, data):
        value = super().to_internal_value(data)
        try:
            parts = urlsplit(value)
        except ValueError:
            raise serializers.ValidationError("Lien invalide.")
        if (
            parts.scheme or parts.netloc or not value.startswith("/") or value.startswith("//")
            or "\\" in value or any(ord(c) < 33 for c in value)
            or not (parts.path in ("/", "/boutique") or re.fullmatch(r"/produit/\d+(?:/[^/]+)?/?", parts.path))
        ):
            raise serializers.ValidationError("Utilisez un lien de la boutique : /boutique, /boutique?categorie=… ou /produit/…")
        return value


class BilingualTextSerializer(serializers.Serializer):
    fr = serializers.CharField(max_length=1500, allow_blank=True)
    ar = serializers.CharField(max_length=1500, allow_blank=True)


class ShortBilingualTextSerializer(serializers.Serializer):
    fr = serializers.CharField(max_length=120, allow_blank=True)
    ar = serializers.CharField(max_length=120, allow_blank=True)


class LandingSectionSerializer(serializers.Serializer):
    image = serializers.CharField(max_length=1000, validators=[validate_image_reference])
    mobile_image = serializers.CharField(max_length=1000, allow_blank=True, validators=[validate_image_reference])
    image_x = serializers.IntegerField(min_value=0, max_value=100)
    image_y = serializers.IntegerField(min_value=0, max_value=100)
    mobile_image_x = serializers.IntegerField(min_value=0, max_value=100)
    mobile_image_y = serializers.IntegerField(min_value=0, max_value=100)
    image_alt = ShortBilingualTextSerializer()
    eyebrow = ShortBilingualTextSerializer()
    title = ShortBilingualTextSerializer()
    highlight = ShortBilingualTextSerializer()
    description = BilingualTextSerializer()
    button_label = ShortBilingualTextSerializer()
    button_link = LocalLinkField(max_length=500)

    def validate_title(self, value):
        if not value["fr"] or not value["ar"]:
            raise serializers.ValidationError("Ajoutez un titre dans les deux langues.")
        return value


class HeroSerializer(LandingSectionSerializer):
    note = ShortBilingualTextSerializer()
    image_top = ShortBilingualTextSerializer()
    image_eyebrow = ShortBilingualTextSerializer()
    image_title = ShortBilingualTextSerializer()
    image_side = ShortBilingualTextSerializer()


class EditorialSerializer(LandingSectionSerializer):
    visible = serializers.BooleanField()
    image_caption = ShortBilingualTextSerializer()
    secondary_text = BilingualTextSerializer()


class LandingSerializer(serializers.Serializer):
    hero = HeroSerializer()
    editorial = EditorialSerializer()


class StoreProfileSerializer(serializers.Serializer):
    legal_name = serializers.CharField(max_length=160, allow_blank=True)
    address = serializers.CharField(max_length=500, allow_blank=True)
    email = serializers.EmailField(max_length=254, allow_blank=True)
    phone = serializers.CharField(max_length=25, allow_blank=True)
    delivery = BilingualTextSerializer()
    returns = BilingualTextSerializer()

    def validate_phone(self, value):
        return normalize_phone(value) if value else value


class CategorySerializer(serializers.ModelSerializer):
    class Meta:
        model = Category
        fields = ["id", "fr", "ar"]

    def validate_id(self, value):
        if value == "all":
            raise serializers.ValidationError("Cet identifiant est réservé.")
        if self.instance and value != self.instance.pk:
            raise serializers.ValidationError("L'identifiant ne peut pas être modifié.")
        return value


class DeliverySerializer(serializers.Serializer):
    shipping_fee = serializers.DecimalField(max_digits=6, decimal_places=2, min_value=0)


class ImageUploadSerializer(serializers.Serializer):
    image = serializers.FileField()
    purpose = serializers.ChoiceField(choices=["products", "landing"], default="products")

    def validate_image(self, value):
        if value.size > 5 * 1024 * 1024:
            raise serializers.ValidationError("La photo doit faire moins de 5 Mo.")
        try:
            # Reject unsupported formats before invoking their decoders.
            with Image.open(value, formats=["JPEG", "PNG", "WEBP"]) as image:
                if image.width * image.height > 25_000_000:
                    raise serializers.ValidationError("La photo est trop grande (25 mégapixels maximum).")
                value.image_format = image.format
                image.verify()
            value.seek(0)
        except (UnidentifiedImageError, OSError, ValueError, Image.DecompressionBombError):
            raise serializers.ValidationError("Téléversez une image JPEG, PNG ou WebP valide.")
        return value


class ProductSerializer(serializers.ModelSerializer):
    available_stock = serializers.IntegerField(read_only=True)

    class Meta:
        model = Product
        exclude = ["created_at"]
        read_only_fields = ["reserved"]

    def validate_image(self, value):
        return validate_image_reference(value)

    def validate_price(self, value):
        if value <= 0:
            raise serializers.ValidationError("Le prix doit être positif.")
        return value

    def validate_sizes(self, value):
        if not isinstance(value, list) or not 1 <= len(value) <= 20 or any(
            not isinstance(s, str) or not s.strip() or len(s.strip()) > 80 or not s.strip().isprintable()
            for s in value
        ):
            raise serializers.ValidationError("Ajoutez de 1 à 20 tailles ou dimensions, de 80 caractères maximum.")
        return list(dict.fromkeys(s.strip() for s in value))

    def validate_colors(self, value):
        if not isinstance(value, list) or not value or len(value) > 12:
            raise serializers.ValidationError("Ajoutez de 1 à 12 couleurs.")
        result = []
        seen = set()
        for color in value:
            if not isinstance(color, dict) or not all(isinstance(color.get(key), str) and color[key].strip() for key in ("name_fr", "name_ar", "hex")) or not re.fullmatch(r"#[0-9a-fA-F]{6}", color["hex"]):
                raise serializers.ValidationError("Chaque couleur nécessite deux noms et un code hexadécimal.")
            hex_code = color["hex"].lower()
            if hex_code in seen:
                raise serializers.ValidationError("Chaque couleur doit avoir un code hexadécimal différent.")
            seen.add(hex_code)
            clean = {"hex": hex_code, "name_fr": color["name_fr"].strip(), "name_ar": color["name_ar"].strip()}
            if any(len(clean[key]) > 100 for key in ("name_fr", "name_ar")):
                raise serializers.ValidationError("Les noms des couleurs sont limités à 100 caractères.")
            if "stock" in color:
                if type(color["stock"]) is not int or not 0 <= color["stock"] <= 999999:
                    raise serializers.ValidationError("Le stock de chaque couleur doit être un entier entre 0 et 999999.")
                clean["stock"] = color["stock"]
            if "size_stock" in color:
                size_stock = color["size_stock"]
                if not isinstance(size_stock, dict) or len(size_stock) > 20 or any(
                    not isinstance(size, str) or not size or len(size) > 80
                    or type(quantity) is not int or not 0 <= quantity <= 999999
                    for size, quantity in size_stock.items()
                ):
                    raise serializers.ValidationError("Le stock de chaque taille doit être un entier entre 0 et 999999.")
                clean["size_stock"] = size_stock
            result.append(clean)
        return result

    def validate(self, attrs):
        size_type = attrs.get("size_type", getattr(self.instance, "size_type", "standard"))
        sizes = attrs.get("sizes", getattr(self.instance, "sizes", []))
        if not sizes:
            raise serializers.ValidationError({"sizes": "Ajoutez au moins une taille ou des dimensions."})
        if size_type == "standard" and any(size not in {"XS", "S", "M", "L", "XL", "XXL", "TU"} for size in sizes):
            raise serializers.ValidationError({"sizes": "Choisissez les tailles standard ou le mode Dimensions / texte."})
        by_color = attrs.get("stock_by_color", getattr(self.instance, "stock_by_color", False))
        by_size = attrs.get("stock_by_size", getattr(self.instance, "stock_by_size", False))
        colors = deepcopy(attrs.get("colors", getattr(self.instance, "colors", [])))
        if not colors:
            raise serializers.ValidationError({"colors": "Ajoutez au moins une couleur."})
        if by_size:
            by_color = True
            attrs["stock_by_color"] = True
            if self.instance:
                protected_sizes = set(self.instance.orderitem_set.filter(
                    order__status__in=ACTIVE | {"delivered"},
                ).values_list("size", flat=True))
                if not protected_sizes.issubset(set(sizes)):
                    raise serializers.ValidationError({"sizes": "Conservez les tailles liées aux commandes actives ou livrées pour gérer les réservations et les retours."})
            reservations = reserved_by_size(self.instance) if self.instance else {}
            for color in colors:
                if set(color.get("size_stock", {})) != set(sizes):
                    raise serializers.ValidationError({"colors": "Renseignez le stock de chaque taille pour chaque couleur."})
                for size, quantity in color["size_stock"].items():
                    if quantity < reservations.get((color["hex"].lower(), size), 0):
                        raise serializers.ValidationError({"colors": f"{color['name_fr']} / {size} : le stock doit couvrir les quantités réservées."})
                color["stock"] = sum(color["size_stock"].values())
                if color["stock"] > 999999:
                    raise serializers.ValidationError({"colors": "Le stock total d’une couleur ne peut pas dépasser 999999."})
            attrs["colors"] = colors
        elif "colors" in attrs or "stock_by_size" in attrs:
            # Discard obsolete allocations when returning to shared color quantities.
            for color in colors:
                color.pop("size_stock", None)
            attrs["colors"] = colors
        if self.instance and ("colors" in attrs or by_color):
            protected = {
                item.color.get("hex", "").lower()
                for item in self.instance.orderitem_set.filter(order__status__in=ACTIVE | {"delivered"}).only("color")
            }
            if not protected.issubset({c["hex"].lower() for c in colors}):
                raise serializers.ValidationError({"colors": "Une couleur liée à une commande active ou livrée ne peut pas être retirée. Mettez son stock disponible à zéro."})
        if by_color:
            reservations = reserved_by_color(self.instance) if self.instance else {}
            for color in colors:
                if "stock" not in color:
                    raise serializers.ValidationError({"colors": "Renseignez le stock physique de chaque couleur."})
                if color["stock"] < reservations.get(color["hex"].lower(), 0):
                    raise serializers.ValidationError({"colors": f"{color['name_fr']} : le stock doit couvrir les quantités réservées."})
            attrs["stock"] = sum(c["stock"] for c in colors)
        if attrs.get("stock", getattr(self.instance, "stock", 0)) < getattr(self.instance, "reserved", 0):
            raise serializers.ValidationError({"stock": "Le stock doit couvrir les quantités réservées."})
        price = attrs.get("price", getattr(self.instance, "price", 0))
        old = attrs.get("old_price", getattr(self.instance, "old_price", None))
        if old is not None and old <= price:
            raise serializers.ValidationError({"old_price": "L'ancien prix doit dépasser le prix actuel."})
        return attrs

    def to_representation(self, instance):
        data = super().to_representation(instance)
        reservations = reserved_by_color(instance)
        size_reservations = reserved_by_size(instance)
        data["colors"] = [
            {
                **color,
                "reserved": reservations.get(color["hex"].lower(), 0),
                "available_stock": max(0, color.get("stock", 0) - reservations.get(color["hex"].lower(), 0)) if instance.stock_by_color else instance.available_stock,
                "size_reserved": {size: size_reservations.get((color["hex"].lower(), size), 0) for size in instance.sizes},
                **({"size_available_stock": {
                    size: max(0, color["size_stock"].get(size, 0) - size_reservations.get((color["hex"].lower(), size), 0))
                    for size in instance.sizes
                }} if instance.stock_by_size else {}),
            }
            for color in instance.colors
        ]
        return data


class CheckoutItemSerializer(serializers.Serializer):
    product_id = serializers.IntegerField(min_value=1)
    size = serializers.CharField(max_length=80)
    color_hex = serializers.RegexField(r"^#[a-fA-F0-9]{6}$")
    quantity = serializers.IntegerField(min_value=1, max_value=20)

    def validate_color_hex(self, value):
        return value.lower()


class CheckoutSerializer(serializers.Serializer):
    first_name = serializers.CharField(max_length=80)
    last_name = serializers.CharField(max_length=80)
    phone = serializers.CharField(max_length=25)
    address = serializers.CharField(min_length=10, max_length=500)
    items = CheckoutItemSerializer(many=True, allow_empty=False, max_length=50)

    def validate_phone(self, value):
        return normalize_phone(value)


class OrderItemSerializer(serializers.ModelSerializer):
    class Meta:
        model = OrderItem
        exclude = ["order"]


class OrderSerializer(serializers.ModelSerializer):
    items = OrderItemSerializer(many=True, read_only=True)
    currency = serializers.SerializerMethodField()

    def get_currency(self, obj):
        return settings.MARKET["currency"]

    class Meta:
        model = Order
        fields = [
            "id", "reference", "first_name", "last_name", "phone", "address", "status",
            "subtotal", "shipping", "shipping_confirmed", "total", "tracking_number",
            "created_at", "updated_at", "items", "currency",
        ]
        read_only_fields = ["reference", "subtotal", "shipping", "total", "first_name", "last_name", "phone", "address"]


class AdminOrderReadSerializer(OrderSerializer):
    class Meta(OrderSerializer.Meta):
        fields = OrderSerializer.Meta.fields + ["incident_reason", "staff_note"]


class CustomerSerializer(serializers.ModelSerializer):
    total_orders = serializers.IntegerField(read_only=True)
    delivered_orders = serializers.IntegerField(read_only=True)
    returned_orders = serializers.IntegerField(read_only=True)
    cancelled_orders = serializers.IntegerField(read_only=True)
    active_orders = serializers.IntegerField(read_only=True)
    refused_orders = serializers.IntegerField(read_only=True)
    last_order_at = serializers.DateTimeField(read_only=True, allow_null=True)

    class Meta:
        model = Customer
        fields = [
            "id", "phone", "first_name", "last_name", "review_status", "notes", "created_at", "updated_at",
            "total_orders", "delivered_orders", "returned_orders", "cancelled_orders", "active_orders", "refused_orders", "last_order_at",
        ]
        read_only_fields = ["id", "phone", "first_name", "last_name", "created_at", "updated_at"]


class CustomerActivitySerializer(serializers.ModelSerializer):
    actor_name = serializers.CharField(source="actor.username", read_only=True, default="")

    class Meta:
        model = CustomerActivity
        fields = ["id", "previous_status", "review_status", "notes", "actor_name", "created_at"]


class TrackingSerializer(serializers.Serializer):
    reference = serializers.CharField(max_length=20)
    phone = serializers.CharField(max_length=25)

    def validate_phone(self, value):
        return normalize_phone(value)


class AdminOrderSerializer(serializers.ModelSerializer):
    shipping = serializers.DecimalField(max_digits=6, decimal_places=2, min_value=0)
    address = serializers.CharField(min_length=10, max_length=500)

    class Meta:
        model = Order
        fields = ["first_name", "last_name", "phone", "address", "status", "tracking_number", "shipping", "incident_reason", "staff_note"]

    def validate_phone(self, value):
        return normalize_phone(value)
