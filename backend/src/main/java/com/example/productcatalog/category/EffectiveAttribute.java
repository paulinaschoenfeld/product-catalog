package com.example.productcatalog.category;
import com.example.productcatalog.attribute.AttributeType;
public record EffectiveAttribute(String code, String name, AttributeType type,
                                 boolean required, boolean multiValued, Long dictionaryId) {}
