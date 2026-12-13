package com.example.productcatalog.product;
import java.util.List;
public record ProductPage(List<ProductListItem> content, int page, int size, long totalElements, long totalPages) {}
