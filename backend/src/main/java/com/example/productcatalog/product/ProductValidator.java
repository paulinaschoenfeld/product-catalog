package com.example.productcatalog.product;

import com.example.productcatalog.category.CategoryService;
import com.example.productcatalog.category.EffectiveAttribute;
import com.example.productcatalog.dictionary.DictionaryValueRepository;
import com.example.productcatalog.shared.ProductValidationException;
import org.springframework.stereotype.Component;
import java.util.*;
import java.util.stream.Collectors;

@Component
public class ProductValidator {
    private final CategoryService categories;
    private final DictionaryValueRepository dictionaryValues;
    public ProductValidator(CategoryService categories, DictionaryValueRepository dictionaryValues) {
        this.categories = categories;
        this.dictionaryValues = dictionaryValues;
    }

    /** Validates the complete target state, independently of persistence mutations. */
    public List<EffectiveAttribute> validate(String name, Long categoryId, ProductStatus status, List<ProductValueInput> values) {
        Map<String, String> errors = new LinkedHashMap<>();
        if (blank(name) || name.length() > 255) errors.put("name", "Name must be nonblank and at most 255 characters");
        if (categoryId == null) errors.put("categoryId", "Category is required");
        if (status == null) errors.put("status", "Status is required");
        if (values == null) errors.put("attributes", "Full target attribute list is required");
        if (!errors.isEmpty()) throw new ProductValidationException(errors);
        List<EffectiveAttribute> definitions = categories.getEffectiveAttributes(categoryId);
        validatePrepared(name, status, definitions, values, dictionaryMembership(values));
        return definitions;
    }

    public Map<Long, Long> dictionaryMembership(List<ProductValueInput> values) {
        Set<Long> dictionaryIds = values.stream().filter(Objects::nonNull).map(ProductValueInput::dictionaryValueId)
                .filter(Objects::nonNull).collect(Collectors.toSet());
        Map<Long, Long> selected = new HashMap<>();
        dictionaryValues.findAllById(dictionaryIds).forEach(v -> selected.put(v.getId(), v.getDictionary().getId()));
        return Map.copyOf(selected);
    }

    /** Pure validation over bounded, preloaded data; shared by individual and bulk writes. */
    public void validatePrepared(String name, ProductStatus status, List<EffectiveAttribute> definitions,
                                 List<ProductValueInput> values, Map<Long, Long> selected) {
        Map<String, String> errors = new LinkedHashMap<>();
        if (blank(name) || name.length() > 255) errors.put("name", "Name must be nonblank and at most 255 characters");
        if (status == null) errors.put("status", "Status is required");
        if (values == null) throw new ProductValidationException(Map.of("attributes", "Full target attribute list is required"));
        Map<String, EffectiveAttribute> byCode = definitions.stream().collect(Collectors.toMap(EffectiveAttribute::code, a -> a));
        Map<String, Integer> counts = new HashMap<>();
        Set<String> populated = new HashSet<>();
        for (int i = 0; i < values.size(); i++) {
            ProductValueInput value = values.get(i);
            String field = "attributes[" + i + "]";
            if (value == null) { errors.put(field, "Value must not be null"); continue; }
            EffectiveAttribute definition = byCode.get(value.attributeCode());
            if (definition == null) { errors.put(field + ".attributeCode", "Attribute is not applicable"); continue; }
            int count = counts.merge(value.attributeCode(), 1, Integer::sum);
            if (!definition.multiValued() && count > 1) errors.put(field, "Attribute is single-valued");
            int supplied = (value.textValue() != null ? 1 : 0) + (value.numberValue() != null ? 1 : 0)
                    + (value.booleanValue() != null ? 1 : 0) + (value.dictionaryValueId() != null ? 1 : 0);
            boolean valid = supplied == 1 && switch (definition.type()) {
                case TEXT -> !blank(value.textValue());
                case NUMBER -> value.numberValue() != null;
                case BOOLEAN -> value.booleanValue() != null;
                case DICTIONARY -> value.dictionaryValueId() != null && selected.containsKey(value.dictionaryValueId())
                        && selected.get(value.dictionaryValueId()).equals(definition.dictionaryId());
            };
            if (!valid) errors.put(field, "Exactly one nonblank value of the declared type and allowed dictionary is required");
            else populated.add(value.attributeCode());
        }
        if (status == ProductStatus.ACTIVE) {
            definitions.stream().filter(EffectiveAttribute::required).filter(a -> !populated.contains(a.code()))
                    .forEach(a -> errors.put("attributes." + a.code(), "Required attribute is missing"));
        }
        if (!errors.isEmpty()) throw new ProductValidationException(errors);
    }

    private boolean blank(String value) {
        return value == null || value.codePoints().allMatch(c -> Character.isWhitespace(c) || Character.isSpaceChar(c));
    }
}
