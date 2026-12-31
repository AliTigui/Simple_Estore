from collections import Counter
from decimal import Decimal
from uuid import UUID, uuid4
from django.conf import settings
from django.contrib.auth import authenticate, login, logout
from django.db import transaction
from django.db.models import F, Q, Prefetch, Count, Max, Exists, OuterRef
from django.core.files.storage import default_storage
from django.utils.dateparse import parse_date
from django.middleware.csrf import get_token
from django.utils.decorators import method_decorator
from django.views.decorators.csrf import csrf_protect
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import IsAdminUser
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView
from rest_framework.pagination import PageNumberPagination
from .models import Category, Product, Order, OrderItem, StoreSetting, CheckoutAttempt
from .serializers import ProductSerializer, CheckoutSerializer, OrderSerializer, TrackingSerializer, CategorySerializer, DeliverySerializer, ImageUploadSerializer, AdminOrderSerializer, LandingSerializer
from .inventory import ACTIVE, update_order, reserved_by_color, reserved_by_size
from .landing import landing_content
from .serializers import StoreProfileSerializer
import json
from io import BytesIO
from django.core.files.base import ContentFile
from PIL import Image, ImageOps
from .models import Customer, CustomerActivity
from .customers import customer_for_order
from .serializers import AdminOrderReadSerializer, CustomerSerializer, CustomerActivitySerializer, normalize_phone


class ProductViewSet(viewsets.ModelViewSet):
    queryset = Product.objects.all()
    serializer_class = ProductSerializer

    def get_queryset(self):
        queryset = super().get_queryset()
        if self.action in ("list", "retrieve"):
            queryset = queryset.prefetch_related(Prefetch(
                "orderitem_set",
                queryset=OrderItem.objects.filter(order__status__in=ACTIVE).only("product_id", "quantity", "color", "size"),
                to_attr="active_color_items",
            ))
        return queryset

    def get_permissions(self):
        return [] if self.action in ("list", "retrieve") else [IsAdminUser()]

    @transaction.atomic
    def update(self, request, *args, **kwargs):
        self.queryset = self.queryset.select_for_update()
        return super().update(request, *args, **kwargs)

    @transaction.atomic
    def perform_destroy(self, instance):
        instance = Product.objects.select_for_update().get(pk=instance.pk)
        if instance.orderitem_set.filter(order__status__in=["pending", "preparing", "shipped", "delivered"]).exists():
            raise ValidationError({"detail": "Ce produit appartient à une commande active ou livrée. Conservez-le pour gérer le stock et les retours."})
        instance.delete()


class CategoryViewSet(viewsets.ModelViewSet):
    queryset = Category.objects.all()
    serializer_class = CategorySerializer

    def get_permissions(self):
        return [] if self.action in ("list", "retrieve") else [IsAdminUser()]

    def perform_destroy(self, instance):
        from django.db.models.deletion import ProtectedError
        try:
            instance.delete()
        except ProtectedError:
            raise ValidationError({"detail": "Déplacez les produits de cette catégorie avant de la supprimer."})


class DeliveryView(APIView):
    def get_permissions(self):
        return [] if self.request.method == "GET" else [IsAdminUser()]

    def get(self, request):
        stored = StoreSetting.objects.filter(key="delivery").first()
        return Response(stored.value if stored else {"shipping_fee": "0.00"})

    def patch(self, request):
        serializer = DeliverySerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        value = {"shipping_fee": str(serializer.validated_data["shipping_fee"])}
        StoreSetting.objects.update_or_create(key="delivery", defaults={"value": value})
        return Response(value)


class LandingView(APIView):
    def get_permissions(self):
        return [] if self.request.method == "GET" else [IsAdminUser()]

    def get(self, request):
        return Response(landing_content())

    def put(self, request):
        serializer = LandingSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        StoreSetting.objects.update_or_create(key="landing", defaults={"value": serializer.validated_data})
        return Response(serializer.validated_data)


class StoreProfileView(APIView):
    def get_permissions(self):
        return [] if self.request.method == "GET" else [IsAdminUser()]

    def get(self, request):
        defaults = json.loads((settings.BASE_DIR.parent / "shared" / "profile.json").read_text())
        stored = StoreSetting.objects.filter(key="profile").first()
        return Response({**defaults, **(stored.value if stored else {})})

    def put(self, request):
        serializer = StoreProfileSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        StoreSetting.objects.update_or_create(key="profile", defaults={"value": serializer.validated_data})
        return Response(serializer.validated_data)


class ImageUploadView(APIView):
    permission_classes = [IsAdminUser]

    def post(self, request):
        serializer = ImageUploadSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        image = serializer.validated_data["image"]
        image_format = image.image_format
        extension = {"JPEG": "jpg", "PNG": "png", "WEBP": "webp"}[image_format]
        purpose = serializer.validated_data["purpose"]
        try:
            with Image.open(image, formats=["JPEG", "PNG", "WEBP"]) as source:
                clean = ImageOps.exif_transpose(source)
                clean.thumbnail((2400, 2400))
                if image_format == "JPEG":
                    clean = clean.convert("RGB")
                clean.info.clear()
                output = BytesIO()
                clean.save(output, format=image_format, quality=90)
        except (OSError, ValueError):
            raise ValidationError({"image": "Impossible de lire cette photo. Choisissez un autre fichier."})
        path = default_storage.save(f"{purpose}/{uuid4().hex}.{extension}", ContentFile(output.getvalue()))
        return Response({"image": default_storage.url(path)}, status=201)


class SessionView(APIView):
    def get(self, request):
        return Response({"authenticated": request.user.is_authenticated and request.user.is_staff, "csrfToken": get_token(request)})


@method_decorator(csrf_protect, name="dispatch")
class LoginView(APIView):
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "login"

    def post(self, request):
        user = authenticate(request, username=request.data.get("username", ""), password=request.data.get("password", ""))
        if user is None or not user.is_staff:
            return Response({"detail": "Identifiants incorrects."}, status=400)
        login(request, user)
        return Response({"authenticated": True, "csrfToken": get_token(request)})


class LogoutView(APIView):
    permission_classes = [IsAdminUser]

    def post(self, request):
        logout(request)
        return Response({"authenticated": False, "csrfToken": get_token(request)})


class CheckoutView(APIView):
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "orders"

    @transaction.atomic
    def post(self, request):
        serializer = CheckoutSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        attempt = None
        if request.headers.get("Idempotency-Key"):
            try:
                key = UUID(request.headers["Idempotency-Key"])
            except (ValueError, TypeError):
                raise ValidationError({"detail": "Clé de commande invalide."})
            CheckoutAttempt.objects.get_or_create(key=key, defaults={"payload": data})
            attempt = CheckoutAttempt.objects.select_for_update().get(key=key)
            if attempt.payload != data:
                return Response({"detail": "Cette tentative correspond à une autre commande. Actualisez votre panier."}, status=409)
            if attempt.order_id:
                return Response(OrderSerializer(attempt.order).data, status=200)
        customer = customer_for_order(data["phone"], data["first_name"], data["last_name"], enforce_block=True)
        lines = data.pop("items")
        quantities = Counter()
        color_quantities = Counter()
        size_quantities = Counter()
        for line in lines:
            quantities[line["product_id"]] += line["quantity"]
            color_quantities[(line["product_id"], line["color_hex"])] += line["quantity"]
            size_quantities[(line["product_id"], line["color_hex"], line["size"])] += line["quantity"]
        products = {p.id: p for p in Product.objects.select_for_update().filter(id__in=quantities).order_by("id")}
        for pid, quantity in quantities.items():
            product = products.get(pid)
            if not product or product.available_stock < quantity:
                raise ValidationError({"detail": "Un article est indisponible ou son stock est insuffisant. Actualisez votre panier."})
            if product.stock_by_color:
                reservations = reserved_by_color(product)
                for color in product.colors:
                    hex_code = color["hex"].lower()
                    if color_quantities[(pid, hex_code)] > color.get("stock", 0) - reservations[hex_code]:
                        raise ValidationError({"detail": "Stock insuffisant pour la couleur sélectionnée. Actualisez votre panier."})
            if product.stock_by_size:
                reservations = reserved_by_size(product)
                for color in product.colors:
                    for size in product.sizes:
                        key = (color["hex"].lower(), size)
                        if size_quantities[(pid, *key)] > color["size_stock"].get(size, 0) - reservations[key]:
                            raise ValidationError({"detail": "Stock insuffisant pour la taille et la couleur sélectionnées. Actualisez votre panier."})
        subtotal = Decimal("0")
        order_items = []
        for line in lines:
            product = products[line["product_id"]]
            color = next((c for c in product.colors if c["hex"].lower() == line["color_hex"]), None)
            if line["size"] not in product.sizes or not color:
                raise ValidationError({"detail": "La taille ou la couleur sélectionnée n'est plus disponible."})
            subtotal += product.price * line["quantity"]
            order_items.append(OrderItem(product=product, name_fr=product.name_fr, name_ar=product.name_ar, image=product.image, size=line["size"], color={key: color[key] for key in ("hex", "name_fr", "name_ar")}, quantity=line["quantity"], price=product.price))
        shipping = Decimal("0")
        if subtotal > Decimal("99990000.00"):
            raise ValidationError({"detail": "Le montant de la commande dépasse la limite autorisée."})
        order = Order.objects.create(**data, customer=customer, subtotal=subtotal, shipping=shipping, total=subtotal + shipping)
        for item in order_items:
            item.order = order
        OrderItem.objects.bulk_create(order_items)
        for pid, quantity in quantities.items():
            updated = Product.objects.filter(id=pid, stock__gte=F("reserved") + quantity).update(reserved=F("reserved") + quantity)
            if not updated:
                raise ValidationError({"detail": "Stock insuffisant. Veuillez réessayer."})
        if attempt:
            attempt.order = order
            attempt.save(update_fields=["order"])
        return Response(OrderSerializer(order).data, status=status.HTTP_201_CREATED)


class TrackingView(APIView):
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "tracking"

    def post(self, request):
        serializer = TrackingSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        order = Order.objects.filter(reference=serializer.validated_data["reference"].strip().upper()).filter(
            Q(phone=serializer.validated_data["phone"]) | Q(customer__phone=serializer.validated_data["phone"]),
        ).first()
        if not order:
            return Response({"detail": "Aucune commande trouvée. Vérifiez votre référence et votre téléphone."}, status=404)
        data = OrderSerializer(order).data
        for key in ("address", "phone", "last_name", "id"):
            data.pop(key, None)
        return Response(data)


class AdminOrderViewSet(viewsets.GenericViewSet):
    permission_classes = [IsAdminUser]
    queryset = Order.objects.prefetch_related("items").all()
    serializer_class = AdminOrderReadSerializer

    def get_queryset(self):
        queryset = super().get_queryset()
        params = self.request.query_params
        if params.get("status"):
            if params["status"] not in dict(Order.STATUSES):
                raise ValidationError({"status": "Statut invalide."})
            queryset = queryset.filter(status=params["status"])
        if params.get("search"):
            query = params["search"]
            queryset = queryset.filter(Q(reference__icontains=query) | Q(first_name__icontains=query) | Q(last_name__icontains=query) | Q(phone__icontains=query))
        for param, lookup in [("from", "created_at__date__gte"), ("to", "created_at__date__lte")]:
            if params.get(param):
                try:
                    date = parse_date(params[param])
                except ValueError:
                    date = None
                if date is None:
                    raise ValidationError({param: "Date invalide."})
                queryset = queryset.filter(**{lookup: date})
        return queryset

    def list(self, request):
        return Response(AdminOrderReadSerializer(self.get_queryset(), many=True).data)

    def retrieve(self, request, pk=None):
        return Response(AdminOrderReadSerializer(self.get_object()).data)

    @transaction.atomic
    def partial_update(self, request, pk=None):
        order = Order.objects.select_for_update().get(pk=self.get_object().pk)
        serializer = AdminOrderSerializer(order, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        update_order(order, serializer.validated_data)
        return Response(AdminOrderReadSerializer(order).data)

    @action(detail=True, methods=["patch"], url_path="status")
    def update_status(self, request, pk=None):
        return self.partial_update(request, pk)


class CustomerPagination(PageNumberPagination):
    page_size = 20


class AdminCustomerViewSet(viewsets.GenericViewSet):
    permission_classes = [IsAdminUser]
    serializer_class = CustomerSerializer
    pagination_class = CustomerPagination
    queryset = Customer.objects.all()

    def get_queryset(self):
        queryset = super().get_queryset()
        # Search aliases from historical orders without changing aggregate counts.
        search = self.request.query_params.get("search", "").strip()[:200] if self.action == "list" else ""
        if search:
            try:
                phone = normalize_phone(search)
            except ValidationError:
                phone = search
            matched = Q(phone__icontains=phone)
            names = Q()
            historical_names = Q()
            for word in search.split():
                names &= Q(first_name__icontains=word) | Q(last_name__icontains=word)
                historical_names &= Q(first_name__icontains=word) | Q(last_name__icontains=word)
            historical = Order.objects.filter(customer_id=OuterRef("pk")).filter(historical_names)
            queryset = queryset.annotate(name_match=Exists(historical)).filter(matched | names | Q(name_match=True))
        review_status = self.request.query_params.get("review_status") if self.action == "list" else None
        if review_status:
            if review_status not in dict(Customer.REVIEW_STATUSES):
                raise ValidationError({"review_status": "État client invalide."})
            queryset = queryset.filter(review_status=review_status)
        return queryset.annotate(
            total_orders=Count("orders"),
            delivered_orders=Count("orders", filter=Q(orders__status="delivered")),
            returned_orders=Count("orders", filter=Q(orders__status="returned")),
            cancelled_orders=Count("orders", filter=Q(orders__status="cancelled")),
            active_orders=Count("orders", filter=Q(orders__status__in=ACTIVE)),
            refused_orders=Count("orders", filter=Q(orders__incident_reason="refused")),
            last_order_at=Max("orders__created_at"),
        ).order_by(F("last_order_at").desc(nulls_last=True), "-pk")

    def list(self, request):
        page = self.paginate_queryset(self.get_queryset())
        return self.get_paginated_response(self.get_serializer(page, many=True).data)

    def retrieve(self, request, pk=None):
        customer = self.get_object()
        data = self.get_serializer(customer).data
        data["activities"] = CustomerActivitySerializer(customer.activities.select_related("actor")[:50], many=True).data
        return Response(data)

    @transaction.atomic
    def partial_update(self, request, pk=None):
        customer = Customer.objects.select_for_update().get(pk=self.get_object().pk)
        serializer = self.get_serializer(customer, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        previous_status, previous_notes = customer.review_status, customer.notes
        serializer.save()
        if (previous_status, previous_notes) != (customer.review_status, customer.notes):
            CustomerActivity.objects.create(
                customer=customer, actor=request.user, previous_status=previous_status,
                review_status=customer.review_status, notes=customer.notes,
            )
        return self.retrieve(request, pk)

    @action(detail=True, methods=["get"])
    def orders(self, request, pk=None):
        customer = self.get_object()
        page = self.paginate_queryset(customer.orders.prefetch_related("items").order_by("-created_at", "-pk"))
        return self.get_paginated_response(AdminOrderReadSerializer(page, many=True).data)
