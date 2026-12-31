from django.urls import include, path
from rest_framework.routers import DefaultRouter
from .views import ProductViewSet, SessionView, LoginView, LogoutView, CheckoutView, TrackingView, AdminOrderViewSet, CategoryViewSet, DeliveryView, ImageUploadView, LandingView
from .views import StoreProfileView, AdminCustomerViewSet

router = DefaultRouter()
router.register("products", ProductViewSet)
router.register("categories", CategoryViewSet)
router.register("admin/orders", AdminOrderViewSet, basename="admin-orders")
router.register("admin/customers", AdminCustomerViewSet, basename="admin-customers")
urlpatterns = [
    path("settings/profile/", StoreProfileView.as_view()),
    path("settings/landing/", LandingView.as_view()),
    path("settings/delivery/", DeliveryView.as_view()),
    path("admin/images/", ImageUploadView.as_view()),
    path("", include(router.urls)),
    path("auth/session/", SessionView.as_view()),
    path("auth/login/", LoginView.as_view()),
    path("auth/logout/", LogoutView.as_view()),
    path("orders/", CheckoutView.as_view()),
    path("orders/track/", TrackingView.as_view()),
]
