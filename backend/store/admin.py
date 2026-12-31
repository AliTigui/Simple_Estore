from django.contrib import admin
from .models import Category, Product, Order, OrderItem
from django import forms
from django.db import transaction

admin.site.site_header = "MT_LUXE — Administration"
admin.site.site_title = "MT_LUXE"
admin.site.index_title = "Gestion de la boutique"


admin.site.register(Category)


class ProductForm(forms.ModelForm):
    class Meta:
        model = Product
        fields = "__all__"

    def clean(self):
        data = super().clean()
        if self.instance.stock < self.instance.reserved:
            raise forms.ValidationError("Le stock doit couvrir les réservations. Utilisez la gestion de la boutique.")
        return data

@admin.register(Product)
class ProductAdmin(admin.ModelAdmin):
    form = ProductForm
    readonly_fields = ("stock", "reserved", "stock_by_color", "stock_by_size", "colors", "sizes", "size_type")
    list_display = ("name_fr", "category", "price", "stock")
    list_filter = ("category", "gender")
    search_fields = ("name_fr", "name_ar")

    def has_add_permission(self, request):
        return False

    @transaction.atomic
    def save_model(self, request, obj, form, change):
        if change:
            current = Product.objects.select_for_update().get(pk=obj.pk)
            obj.stock, obj.reserved = current.stock, current.reserved
        super().save_model(request, obj, form, change)

    def has_delete_permission(self, request, obj=None):
        return False

class OrderItemInline(admin.TabularInline):
    model = OrderItem
    extra = 0
    can_delete = False
    readonly_fields = ("product", "name_fr", "name_ar", "image", "size", "color", "quantity", "price")

@admin.register(Order)
class OrderAdmin(admin.ModelAdmin):
    list_display = ("reference", "first_name", "total", "status", "created_at")
    list_filter = ("status",)
    search_fields = ("reference", "phone")
    inlines = [OrderItemInline]
    readonly_fields = [f.name for f in Order._meta.fields]

    def has_add_permission(self, request):
        return False

    def has_delete_permission(self, request, obj=None):
        return False
