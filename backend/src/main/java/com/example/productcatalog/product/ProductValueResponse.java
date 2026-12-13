package com.example.productcatalog.product;
import java.math.BigDecimal;
public record ProductValueResponse(String attributeCode, String textValue, BigDecimal numberValue,
        Boolean booleanValue, Long dictionaryValueId, String dictionaryValueLabel) {}
