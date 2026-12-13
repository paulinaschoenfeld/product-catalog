package com.example.productcatalog.category;
import java.util.List;
public record CategoryNode(Long id, String name, List<CategoryNode> children) {}
