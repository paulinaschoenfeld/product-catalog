package com.example.productcatalog.product;

/** Selection criteria independent of sorting and pagination, also usable by future bulk selection. */
public record ProductFilter(String search, Long categoryId, ProductStatus status,
                            String attributeCode, Long dictionaryValueId) {}
