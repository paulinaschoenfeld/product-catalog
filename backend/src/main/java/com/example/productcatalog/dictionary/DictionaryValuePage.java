package com.example.productcatalog.dictionary;
import java.util.List;
public record DictionaryValuePage(List<DictionaryValueResponse> content, int page, int size, long totalElements, long totalPages) {}
