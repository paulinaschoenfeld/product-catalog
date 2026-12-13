package com.example.productcatalog.product;
import com.example.productcatalog.category.CategoryPathElement;
import java.time.Instant;
import java.util.List;

public record ProductListItem(String ean, String name, Long categoryId, List<CategoryPathElement> categoryPath,
        ProductStatus status, Instant updatedAt, long requiredAttributes, long populatedRequiredAttributes) {}
