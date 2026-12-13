package com.example.productcatalog.product;
public record UpdateProductRequest(@jakarta.validation.constraints.NotNull @jakarta.validation.constraints.PositiveOrZero Long version,
        @jakarta.validation.constraints.NotBlank @jakarta.validation.constraints.Size(max = 255) String name,
        @jakarta.validation.constraints.NotNull Long categoryId,
        @jakarta.validation.constraints.NotNull ProductStatus status,
        @jakarta.validation.constraints.NotNull java.util.List<@jakarta.validation.Valid @jakarta.validation.constraints.NotNull ProductValueInput> attributes) {}
