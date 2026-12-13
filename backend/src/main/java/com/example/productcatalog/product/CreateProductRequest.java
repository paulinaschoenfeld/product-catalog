package com.example.productcatalog.product;
public record CreateProductRequest(
        @jakarta.validation.constraints.NotBlank @jakarta.validation.constraints.Pattern(regexp = "[0-9]{1,13}") String ean,
        @jakarta.validation.constraints.NotBlank @jakarta.validation.constraints.Size(max = 255) String name,
        @jakarta.validation.constraints.NotNull Long categoryId,
        @jakarta.validation.constraints.NotNull ProductStatus status,
        @jakarta.validation.constraints.NotNull java.util.List<@jakarta.validation.Valid @jakarta.validation.constraints.NotNull ProductValueInput> attributes) {}
