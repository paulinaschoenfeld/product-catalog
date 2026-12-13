package com.example.productcatalog.product;
import jakarta.validation.constraints.NotBlank;
import java.math.BigDecimal;
public record ProductValueInput(@NotBlank String attributeCode, String textValue,
        BigDecimal numberValue, Boolean booleanValue, Long dictionaryValueId) {}
