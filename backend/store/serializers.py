import re
import unicodedata
from django.conf import settings
from django.core.validators import URLValidator
from django.core.exceptions import ValidationError as DjangoValidationError
from django.core.files.storage import default_storage
from rest_framework import serializers
from .models import Category, Order, OrderItem, Product
from urllib.parse import urlsplit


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
    image = serializers.ImageField()
    purpose = serializers.ChoiceField(choices=["products", "landing"], default="products")

    def validate_image(self, value):
        if value.size > 5 * 1024 * 1024:
            raise serializers.ValidationError("La photo doit faire moins de 5 Mo.")
        if value.image.format not in {"JPEG", "PNG", "WEBP"}:
            raise serializers.ValidationError("Formats acceptés : JPEG, PNG, WebP.")
        if value.image.width * value.image.height > 25_000_000:
            raise serializers.ValidationError("La photo est trop grande (25 mégapixels maximum).")
        return value


def normalize_phone(value):
    value = "".join(str(unicodedata.digit(c)) if c.isdecimal() else c for c in value)
    digits = re.sub(r"[\s().-]", "", value)
    if not re.fullmatch(r"\+?\d{9,15}", digits):
        raise serializers.ValidationError("Saisissez un numéro de téléphone valide (9 à 15 chiffres).")
    # Algerian local and international numbers share a single tracking identity.
    if digits.startswith("+213"):
        digits = "0" + digits[4:]
    elif digits.startswith("00213"):
        digits = "0" + digits[5:]
    return digits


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
        allowed = {"XS", "S", "M", "L", "XL", "XXL"}
        if not isinstance(value, list) or not value or any(not isinstance(s, str) or s not in allowed for s in value):
            raise serializers.ValidationError("Choisissez au moins une taille valide.")
        return list(dict.fromkeys(value))

    def validate_colors(self, value):
        if not isinstance(value, list) or not value or len(value) > 12:
            raise serializers.ValidationError("Ajoutez de 1 à 12 couleurs.")
        for color in value:
            if not isinstance(color, dict) or not all(isinstance(color.get(key), str) and color[key].strip() for key in ("name_fr", "name_ar", "hex")) or not re.fullmatch(r"#[0-9a-fA-F]{6}", color["hex"]):
                raise serializers.ValidationError("Chaque couleur nécessite deux noms et un code hexadécimal.")
        return value

    def validate(self, attrs):
        if attrs.get("stock", getattr(self.instance, "stock", 0)) < getattr(self.instance, "reserved", 0):
            raise serializers.ValidationError({"stock": "Le stock doit couvrir les quantités réservées."})
        price = attrs.get("price", getattr(self.instance, "price", 0))
        old = attrs.get("old_price", getattr(self.instance, "old_price", None))
        if old is not None and old <= price:
            raise serializers.ValidationError({"old_price": "L'ancien prix doit dépasser le prix actuel."})
        return attrs


class CheckoutItemSerializer(serializers.Serializer):
    product_id = serializers.IntegerField(min_value=1)
    size = serializers.CharField(max_length=10)
    color_hex = serializers.RegexField(r"^#[a-fA-F0-9]{6}$")
    quantity = serializers.IntegerField(min_value=1, max_value=20)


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
        fields = "__all__"
        read_only_fields = ["reference", "subtotal", "shipping", "total", "first_name", "last_name", "phone", "address"]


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
        fields = ["first_name", "last_name", "phone", "address", "status", "tracking_number", "shipping"]

    def validate_phone(self, value):
        return normalize_phone(value)
