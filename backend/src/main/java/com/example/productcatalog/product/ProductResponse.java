package com.example.productcatalog.product;
import com.example.productcatalog.category.CategoryPathElement;
import java.time.Instant;
import java.util.List;
public record ProductResponse(String ean, String name, Long categoryId, ProductStatus status,
        Instant updatedAt, Long version, List<CategoryPathElement> categoryPath,
        List<ProductValueResponse> attributes, long requiredAttributes, long populatedRequiredAttributes) {}
