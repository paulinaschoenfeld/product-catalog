package com.example.productcatalog.attribute;

public record AttributeDefinition(String code, String name, AttributeType type, boolean multiValued, Long dictionaryId) {}
