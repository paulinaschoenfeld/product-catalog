package com.example.productcatalog.product;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/** Parameterized WHERE clause for queries using the product alias p. */
public record ProductPredicate(String sql, Map<String, Object> parameters) {
    public ProductPredicate {
        parameters = Map.copyOf(parameters);
    }

    public static ProductPredicate from(ProductFilter filter, List<Long> categoryIds) {
        List<String> conditions = new ArrayList<>();
        Map<String, Object> parameters = new HashMap<>();
        if (filter.search() != null && !filter.search().isEmpty()) {
            String literal = filter.search().replace("!", "!!").replace("%", "!%").replace("_", "!_");
            conditions.add("(lower(p.name) like lower(:search) escape '!' or lower(p.ean) like lower(:search) escape '!')");
            parameters.put("search", "%" + literal + "%");
        }
        if (filter.categoryId() != null) {
            conditions.add("p.category_id in (:categoryIds)");
            parameters.put("categoryIds", List.copyOf(categoryIds));
        }
        if (filter.status() != null) {
            conditions.add("p.status = :status");
            parameters.put("status", filter.status().name());
        }
        if (filter.attributeCode() != null) {
            conditions.add("""
                    exists (select 1 from product_attribute v
                            where v.product_ean = p.ean and v.attribute_code = :code
                              and v.dictionary_value_id = :valueId)
                    """);
            parameters.put("code", filter.attributeCode());
            parameters.put("valueId", filter.dictionaryValueId());
        }
        return new ProductPredicate(conditions.isEmpty() ? "true" : String.join(" and ", conditions), parameters);
    }
}
