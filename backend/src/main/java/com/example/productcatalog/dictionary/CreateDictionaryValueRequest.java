package com.example.productcatalog.dictionary;
import jakarta.validation.constraints.NotBlank;
public record CreateDictionaryValueRequest(@NotBlank String value) {}
